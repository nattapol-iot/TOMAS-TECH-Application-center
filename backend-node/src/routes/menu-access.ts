import type { FastifyInstance } from "fastify";
import sql from "mssql";
import { insertAudit } from "../audit.js";
import type { Database } from "../db.js";
import { ApiError } from "../errors.js";
import { bodyObject, parseRowVersion, requiredText } from "../http.js";
import { isConfigurableMenu, type MenuAccessRule, type MenuAccessSettings, type MenuAudience } from "../menu-access-model.js";
import { normalizedTeam, teamOfSql } from "../team-scope.js";
import type { CurrentUserService } from "../users.js";

export type MenuAccessRow = { id: number; view_key: string; teams_json: string; levels_json: string; row_version: Buffer };
export const MENU_ACCESS_COLUMNS = "id, view_key, teams_json, levels_json, row_version";

export function menuAccessRule(row: MenuAccessRow): MenuAccessRule {
  return { view: row.view_key, teams: JSON.parse(row.teams_json), levels: JSON.parse(row.levels_json), rowVersion: row.row_version.toString("base64") };
}

export function menuAudienceInput(value: unknown, options: MenuAudience): MenuAudience & { rowVersion: Buffer | null } {
  const body = bodyObject(value);
  const read = (field: keyof MenuAudience): string[] => {
    const values = body[field];
    if (!Array.isArray(values) || values.length > 250) throw new ApiError(400, "validation_failed", `Invalid menu access ${field}.`);
    const choices = new Map(options[field].map((item) => [normalizedTeam(item), item]));
    return [
      ...new Set(
        values.map((item) => {
          const choice = choices.get(normalizedTeam(requiredText(item, 256, field)));
          if (!choice) throw new ApiError(400, "validation_failed", `Unknown menu access ${field} value.`);
          return choice;
        }),
      ),
    ].sort();
  };
  return { teams: read("teams"), levels: read("levels"), rowVersion: body.rowVersion === null ? null : parseRowVersion(body.rowVersion) };
}

async function audienceOptions(database: Database): Promise<MenuAudience> {
  const { recordset } = await database.query<{ team: string | null; level: string | null }>(`
    SELECT DISTINCT ${teamOfSql("app_user.department")} AS team, employee.position AS level
    FROM dbo.users app_user
    OUTER APPLY (
      SELECT TOP (1) position FROM dbo.employees
      WHERE user_id = app_user.id AND is_active = 1 AND deleted_at IS NULL
      ORDER BY id DESC
    ) employee
    WHERE app_user.is_active = 1 AND app_user.deleted_at IS NULL;
  `);
  const unique = (field: "team" | "level") => {
    const entries = new Map<string, string>();
    for (const row of recordset) {
      const option = row[field]?.trim();
      if (option) entries.set(normalizedTeam(option), option);
    }
    return [...entries.values()].sort((a, b) => a.localeCompare(b));
  };
  return { teams: unique("team"), levels: unique("level") };
}

export function registerMenuAccessRoutes(app: FastifyInstance, database: Database, users: CurrentUserService, menuViews: readonly string[]): void {
  app.get("/api/v1/admin/menu-access", async (request): Promise<MenuAccessSettings> => {
    await users.demandPermission(request, "admin.manage_roles");
    const [options, { recordset }] = await Promise.all([audienceOptions(database), database.query<MenuAccessRow>(`SELECT ${MENU_ACCESS_COLUMNS} FROM dbo.menu_access_rules ORDER BY view_key;`)]);
    return { ...options, rules: recordset.filter((row) => menuViews.includes(row.view_key) && isConfigurableMenu(row.view_key)).map(menuAccessRule) };
  });

  app.put("/api/v1/admin/menu-access/:view", async (request): Promise<MenuAccessRule> => {
    await users.demandPermission(request, "admin.manage_roles");
    const actor = await users.required(request);
    const { view } = request.params as { view: string };
    if (!menuViews.includes(view) || !isConfigurableMenu(view)) throw new ApiError(400, "validation_failed", "This menu cannot be configured.");
    const options = await audienceOptions(database);

    return database.transaction(async (transaction) => {
      const read = new sql.Request(transaction).input("view", sql.NVarChar(64), view);
      const before = (await read.query<MenuAccessRow>(`SELECT ${MENU_ACCESS_COLUMNS} FROM dbo.menu_access_rules WITH (UPDLOCK, HOLDLOCK) WHERE view_key = @view;`)).recordset[0];
      const previous = before ? menuAccessRule(before) : null;
      const input = menuAudienceInput(request.body, {
        teams: [...(previous?.teams ?? []), ...options.teams],
        levels: [...(previous?.levels ?? []), ...options.levels],
      });
      if ((input.rowVersion?.toString("base64") ?? null) !== (previous?.rowVersion ?? null)) {
        throw new ApiError(409, "menu_access_conflict", "This menu was changed by another administrator. Reload the settings and try again.");
      }
      const write = new sql.Request(transaction)
        .input("view", sql.NVarChar(64), view)
        .input("teams", sql.NVarChar(sql.MAX), JSON.stringify(input.teams))
        .input("levels", sql.NVarChar(sql.MAX), JSON.stringify(input.levels));
      const result = await write.query<MenuAccessRow>(`
        ${
          before
            ? "UPDATE dbo.menu_access_rules SET teams_json = @teams, levels_json = @levels WHERE view_key = @view;"
            : "INSERT INTO dbo.menu_access_rules (view_key, teams_json, levels_json) VALUES (@view, @teams, @levels);"
        }
        SELECT ${MENU_ACCESS_COLUMNS} FROM dbo.menu_access_rules WHERE view_key = @view;
      `);
      const row = result.recordset[0]!;
      const saved = menuAccessRule(row);
      await insertAudit(transaction, actor.id, "MenuAccess", Number(row.id), view, "Menu access changed", previous && { teams: previous.teams, levels: previous.levels }, {
        teams: saved.teams,
        levels: saved.levels,
      });
      return saved;
    });
  });
}
