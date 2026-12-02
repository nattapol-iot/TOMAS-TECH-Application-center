import type { FastifyInstance } from "fastify";
import sql from "mssql";
import type { Database } from "../db.js";
import { ApiError } from "../errors.js";
import { bodyObject, dateOnly } from "../http.js";
import { MENU_ACCESS_COLUMNS, menuAccessRule, type MenuAccessRow } from "./menu-access.js";
import { isConfigurableMenu, menuAudienceMatches } from "../menu-access-model.js";
import type { MasterData } from "../master-data/services.js";
import { teamOfSql } from "../team-scope.js";
import type { TmtIdTokenVault } from "../tmt-id/token-vault.js";
import type { CurrentUserService } from "../users.js";
import { primaryCustomerContactApply } from "./sales-customers.js";

type CountRow = {
  inquiry_count: number;
  estimate_count: number;
  active_project_count: number;
  approval_count: number;
  approves_purchases: boolean;
  approves_estimates: boolean;
  employee_id: number | null;
  employee_no: number | null;
  employee_nickname: string | null;
  employee_level: string | null;
  employee_active: boolean;
  menu_team: string | null;
  employee_start_work_date: Date | string | null;
};
type CustomerRow = {
  id: number;
  code: string;
  name: string;
  name_th: string;
  name_en: string;
  name_ja: string;
  short_name?: string;
  industry: string;
  contact: string;
  contact_title_th: string;
  contact_title_en: string;
  contact_title_ja: string;
  contact_name_th: string;
  contact_name_en: string;
  contact_name_ja: string;
  email: string;
  phone: string;
  site: string;
  department: string;
  position: string;
  inquiry_count: number;
  open_estimate_count: number;
  erp_customer_code: string | null;
  row_version: Buffer;
};
type SupplierRow = { id: number; code: string; name: string; category: string; erp_supplier_id: string | null };
type TeamRow = {
  id: number;
  name: string;
  email: string;
  role: string;
  department: string;
  level: string;
  employee_id: number;
  employee_no: number;
  nickname: string;
  can_sign_in: boolean;
  effective_roles: string | null;
  row_version: Buffer;
};
type PermissionRow = { code: string };
type FavoriteRow = { view_key: string };

/*
 * Menu favourites: the entries of the left menu a person starred, shown first in the sidebar
 * (dbo.user_menu_favorites, migration 104). The names are the frontend's menu views, NAV in
 * app/system/ProductionApp.tsx; tests/menu-favorites.test.mjs keeps the two lists the same.
 * Which entries a person may open is decided by the frontend's menu rule, so a stored name the
 * person can no longer open is simply not drawn there and leaves the list on their next save.
 */
export const MENU_FAVORITE_LIMIT = 8;
export const MENU_VIEWS: readonly string[] = [
  "dashboard",
  "approval-inbox",
  "my-work",
  "resources",
  "crm-dashboard",
  "crm-customers",
  "crm-opportunities",
  "crm-activities",
  "inquiries",
  "site-visits",
  "my-assignments",
  "visit-master",
  "customers",
  "estimates",
  "price",
  "quotations",
  "missing",
  "module-templates",
  "labor-packages",
  "rates",
  "projects",
  "reports",
  "signing",
  "documents",
  "stamps",
  "schedule-templates",
  "installed-base",
  "monitor",
  "purchase",
  "approvals",
  "activity",
  "performance",
  "summary-reports",
  "knowledge",
  "downloads",
  "user-accounts",
  "employees",
  "suppliers",
  "audit",
  "settings",
  "design-system",
];

/** The list a person saves: at most eight menu views, each once, in the order they were starred. */
export function menuFavoritesInput(value: unknown): string[] {
  const invalid = (message: string) => new ApiError(400, "menu_favorites_validation", message);
  const views = bodyObject(value).views;
  if (!Array.isArray(views)) throw invalid("views is the list of starred menu entries.");
  if (views.length > MENU_FAVORITE_LIMIT) throw invalid(`At most ${MENU_FAVORITE_LIMIT} menu entries can be starred.`);
  for (const view of views) if (typeof view !== "string" || !MENU_VIEWS.includes(view)) throw invalid("views names menu entries, such as estimates.");
  if (new Set(views).size !== views.length) throw invalid("A menu entry can be starred once.");
  return views as string[];
}

/* The whole list is replaced under a range lock, so two tabs saving at once cannot both insert a row. */
export const MENU_FAVORITES_REPLACE = `
  DELETE FROM dbo.user_menu_favorites WITH (UPDLOCK, SERIALIZABLE) WHERE user_id=@user;
  INSERT INTO dbo.user_menu_favorites(user_id, view_key, position)
  SELECT @user, item.[value], CONVERT(int, item.[key]) FROM OPENJSON(@views) item;
  SELECT view_key FROM dbo.user_menu_favorites WHERE user_id=@user ORDER BY position;`;

export function registerBootstrapRoutes(
  app: FastifyInstance,
  database: Database,
  users: CurrentUserService,
  masterData: MasterData | null,
  tokenVault: Pick<TmtIdTokenVault, "needsSignIn"> | null = null,
): void {
  app.get("/api/v1/me", async (request) => users.required(request));

  app.get("/api/v1/me/avatar", async (request, reply) => {
    const actor = await users.required(request);
    if (!masterData) return reply.code(404).send();
    const row = (
      await database.query<{ master_lineworks_id: string | null }>(
        "SELECT TOP (1) master_lineworks_id FROM dbo.employees WHERE user_id = @user_id AND deleted_at IS NULL ORDER BY is_active DESC, id DESC;",
        (sqlRequest) => sqlRequest.input("user_id", sql.BigInt, actor.id),
      )
    ).recordset[0];
    const lineworksUserId = row?.master_lineworks_id?.trim() || actor.entraObjectId?.trim();
    if (!lineworksUserId) return reply.code(404).send();
    try {
      const photo = await masterData.employeePhoto(lineworksUserId);
      if (!photo) return reply.code(404).send();
      return reply.header("Content-Type", photo.contentType).header("Cache-Control", "private, max-age=300").send(photo.bytes);
    } catch {
      return reply.code(404).send();
    }
  });

  app.put("/api/v1/me/menu-favorites", async (request) => {
    const actor = await users.required(request);
    const views = menuFavoritesInput(request.body);
    const rows = await database.transaction(async (transaction) => {
      const query = new sql.Request(transaction);
      query.input("user", sql.BigInt, actor.id).input("views", sql.NVarChar(sql.MAX), JSON.stringify(views));
      return (await query.query<FavoriteRow>(MENU_FAVORITES_REPLACE)).recordset;
    });
    return { views: rows.map((row) => row.view_key) };
  });

  app.get("/api/v1/bootstrap", async (request) => {
    const user = await users.required(request);
    masterData?.holidays.refresh();
    // Once master is connected it alone holds start dates, and it hands out only the signed-in person's own.
    const ownStartDate = masterData?.ownRecord?.entryDate(user.entraObjectId);
    // Asked up front so the person can sign in again before a scan or an ERP send fails on them. It shares the token the start
    // date above already asks for, so it costs no extra call to TMT ID.
    const needsTmtIdSignIn = tokenVault ? tokenVault.needsSignIn(user.entraObjectId).catch(() => false) : false;
    const result = await database.query<CountRow | CustomerRow | SupplierRow | TeamRow | PermissionRow | FavoriteRow | MenuAccessRow>(
      `
      ;WITH granted AS (
        SELECT code FROM dbo.user_effective_permissions WHERE user_id = @user_id
      )
      SELECT
        CASE WHEN EXISTS (SELECT 1 FROM granted WHERE code = N'inquiry.read')
             THEN (SELECT COUNT_BIG(*) FROM dbo.inquiries WHERE deleted_at IS NULL AND archived_at IS NULL) ELSE CONVERT(bigint, 0) END AS inquiry_count,
        CASE WHEN EXISTS (SELECT 1 FROM granted WHERE code = N'estimate.read')
             THEN (SELECT COUNT_BIG(*) FROM dbo.estimates WHERE deleted_at IS NULL AND archived_at IS NULL) ELSE CONVERT(bigint, 0) END AS estimate_count,
        CASE WHEN EXISTS (SELECT 1 FROM granted WHERE code = N'project.read')
             THEN (SELECT COUNT_BIG(*) FROM dbo.projects WHERE deleted_at IS NULL AND status <> N'Closed') ELSE CONVERT(bigint, 0) END AS active_project_count,
        CASE WHEN EXISTS (SELECT 1 FROM granted WHERE code = N'estimate.approve')
               OR EXISTS (SELECT 1 FROM dbo.estimate_approvers WHERE user_id = @user_id)
             THEN (SELECT COUNT_BIG(*) FROM dbo.estimates WHERE deleted_at IS NULL AND status = N'Engineering Review') ELSE CONVERT(bigint, 0) END AS approval_count,
        -- Approvers are named people, not a role: the PR route's final approver and heads (migrations 097, 116) and anyone a
        -- PR step waits for, and the estimate approvers (migration 101). They decide without the approve permission.
        CONVERT(bit, CASE WHEN EXISTS (SELECT 1 FROM dbo.pr_approval_settings WHERE final_approver_id = @user_id)
               OR EXISTS (SELECT 1 FROM dbo.pr_department_approvers WHERE approver_id = @user_id)
               OR EXISTS (SELECT 1 FROM dbo.pr_discipline_approvers WHERE approver_id = @user_id)
               OR EXISTS (SELECT 1 FROM dbo.mat_pr_approval_steps WHERE approver_id = @user_id AND status = N'Current')
             THEN 1 ELSE 0 END) AS approves_purchases,
        CONVERT(bit, CASE WHEN EXISTS (SELECT 1 FROM dbo.estimate_approvers WHERE user_id = @user_id) THEN 1 ELSE 0 END) AS approves_estimates,
        employee.id AS employee_id,
        employee.employee_no,
        employee.nickname AS employee_nickname,
        employee.position AS employee_level,
        employee.is_active AS employee_active,
        ${teamOfSql("@department")} AS menu_team,
        employee.start_work_date AS employee_start_work_date
      FROM (VALUES (1)) singleton(value)
      OUTER APPLY (
        SELECT TOP (1) id, employee_no, nickname, position, is_active, start_work_date
        FROM dbo.employees
        WHERE user_id = @user_id AND deleted_at IS NULL
        ORDER BY is_active DESC, id DESC
      ) employee;

      SELECT c.id, c.code, c.name, c.name_th, c.name_en, c.name_ja, c.short_name, c.industry, c.contact, c.email, c.phone, c.site,
        COALESCE(primary_contact.title_th,N'') contact_title_th,COALESCE(primary_contact.title_en,N'') contact_title_en,COALESCE(primary_contact.title_ja,N'') contact_title_ja,COALESCE(primary_contact.name_th,N'') contact_name_th,COALESCE(primary_contact.name_en,N'') contact_name_en,COALESCE(primary_contact.name_ja,N'') contact_name_ja,
        COALESCE(primary_contact.department,N'') department,COALESCE(primary_contact.position,N'') position,
        (SELECT COUNT_BIG(*) FROM dbo.inquiries i WHERE i.customer_id = c.id AND i.deleted_at IS NULL) AS inquiry_count,
        (SELECT COUNT_BIG(*) FROM dbo.estimates e WHERE e.customer_id = c.id AND e.deleted_at IS NULL AND e.archived_at IS NULL AND e.status NOT IN (N'Approved', N'Locked', N'Cancelled')) AS open_estimate_count,
        c.erp_customer_code, c.row_version
      FROM dbo.customers c ${primaryCustomerContactApply} WHERE c.is_active = 1 AND c.deleted_at IS NULL ORDER BY c.name;

      SELECT id, code, name, category, erp_supplier_id FROM dbo.suppliers WHERE is_active = 1 AND deleted_at IS NULL ORDER BY name;

      SELECT app_user.id, employee.name_en AS name, employee.email, role.code AS role,
        employee.department, employee.position AS level, employee.id AS employee_id,
        employee.employee_no, employee.nickname,
        CONVERT(bit, CASE WHEN app_user.entra_object_id IS NULL THEN 0 ELSE 1 END) AS can_sign_in,
        (SELECT STRING_AGG(effective.code, N'|') FROM dbo.user_effective_roles effective WHERE effective.user_id = app_user.id) AS effective_roles,
        app_user.row_version
      FROM dbo.employees employee
      INNER JOIN dbo.users app_user ON app_user.id = employee.user_id
      INNER JOIN dbo.roles role ON role.id = app_user.role_id
      WHERE employee.is_active = 1 AND employee.deleted_at IS NULL
        AND app_user.is_active = 1 AND app_user.deleted_at IS NULL
      ORDER BY employee.employee_no;

      SELECT code FROM dbo.user_effective_permissions WHERE user_id = @user_id ORDER BY code;

      SELECT view_key FROM dbo.user_menu_favorites WHERE user_id = @user_id ORDER BY position;

      SELECT ${MENU_ACCESS_COLUMNS} FROM dbo.menu_access_rules;
    `,
      (sqlRequest) => sqlRequest.input("user_id", sql.BigInt, user.id).input("department", sql.NVarChar(100), user.department),
    );

    const counts = result.recordsets[0] as unknown as CountRow[];
    const customers = result.recordsets[1] as unknown as CustomerRow[];
    const suppliers = result.recordsets[2] as unknown as SupplierRow[];
    const team = result.recordsets[3] as unknown as TeamRow[];
    const permissions = result.recordsets[4] as unknown as PermissionRow[];
    const favorites = result.recordsets[5] as unknown as FavoriteRow[];
    const count = counts[0];
    const menuAccess = (result.recordsets[6] ?? []) as unknown as MenuAccessRow[];
    const restrictedMenuViews = menuAccess
      .filter((row) => MENU_VIEWS.includes(row.view_key) && isConfigurableMenu(row.view_key))
      .map(menuAccessRule)
      .filter((rule) => !menuAudienceMatches(rule, count?.menu_team ?? null, count?.employee_active ? count.employee_level : null))
      .map((rule) => rule.view);
    // Not tied to employment: master knows people who have no row in this app's dbo.employees.
    const startWorkDate = masterData ? ((await ownStartDate) ?? null) : dateOnly(count?.employee_start_work_date ?? null);
    const employment =
      count?.employee_id == null
        ? null
        : {
            employeeId: Number(count.employee_id),
            employeeNo: Number(count.employee_no),
            nickname: count.employee_nickname ?? "",
            level: count.employee_level ?? "",
          };
    return {
      user,
      employment,
      startWorkDate,
      counts: {
        inquiries: Number(count?.inquiry_count ?? 0),
        estimates: Number(count?.estimate_count ?? 0),
        activeProjects: Number(count?.active_project_count ?? 0),
        approvals: Number(count?.approval_count ?? 0),
      },
      approverOf: { purchases: Boolean(count?.approves_purchases), estimates: Boolean(count?.approves_estimates) },
      customers: customers.map((row) => ({
        id: Number(row.id),
        code: row.code,
        name: row.name,
        nameTh: row.name_th,
        nameEn: row.name_en,
        nameJa: row.name_ja,
        shortName: row.short_name ?? "",
        industry: row.industry,
        contact: row.contact,
        contactTitleTh: row.contact_title_th,
        contactTitleEn: row.contact_title_en,
        contactTitleJa: row.contact_title_ja,
        contactNameTh: row.contact_name_th,
        contactNameEn: row.contact_name_en,
        contactNameJa: row.contact_name_ja,
        email: row.email,
        phone: row.phone,
        site: row.site,
        department: row.department,
        position: row.position,
        inquiries: Number(row.inquiry_count),
        openEstimates: Number(row.open_estimate_count),
        erpCode: row.erp_customer_code ?? null,
        rowVersion: row.row_version.toString("base64"),
      })),
      suppliers: suppliers.map((row) => ({ id: Number(row.id), code: row.code, name: row.name, category: row.category, erpCode: row.erp_supplier_id ?? null })),
      team: team.map((row) => ({
        id: Number(row.id),
        name: row.name,
        email: row.email,
        role: row.role,
        department: row.department,
        level: row.level,
        employeeId: Number(row.employee_id),
        employeeNo: Number(row.employee_no),
        nickname: row.nickname,
        canSignIn: Boolean(row.can_sign_in),
        roles: row.effective_roles ? row.effective_roles.split("|") : [row.role],
        rowVersion: row.row_version.toString("base64"),
      })),
      permissions: permissions.map((row) => row.code),
      restrictedMenuViews,
      // A stored name that is no longer a menu entry (the help screens left the sidebar on 2026-11-12) is dropped here.
      menuFavorites: favorites.map((row) => row.view_key).filter((view) => MENU_VIEWS.includes(view)),
      needsTmtIdSignIn: await needsTmtIdSignIn,
    };
  });
}
