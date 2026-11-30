"use client";

import { confirmDialog } from "./dialogs";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExecutiveDashboard } from "./production/ExecutiveDashboard";
import { DASHBOARD_ROLES } from "../../backend-node/src/executive-dashboard-model";
import { canViewEngineeringRates } from "../../backend-node/src/engineering-rate-access";
import { isConfigurableMenu, menuAccessAllows } from "../../backend-node/src/menu-access-model";
import { canViewProjectCost } from "../../backend-node/src/project-cost-model";
import { mayCreateProject, mayCreateWithoutEstimate } from "../../backend-node/src/project-create-access";
import { useActivityPresence } from "./use-activity-presence";
import {
  baseHash,
  documentRoute,
  hashView,
  isPlainClick,
  parseScreenHash,
  RECORD_LINK,
  restoredView,
  screenHash,
  screenPlace,
  screenTail,
  viewFromHash,
  viewHash,
  viewStorageKey,
} from "../../lib/remembered-view";
import { ScreenLinkIsolation, ScreenLinkProvider, type ScreenLinkState } from "./screen-link";
import { estimateBusinessDate } from "../../lib/estimate-ux";
import { myWorkNeedsAttention as needsAttention } from "../../lib/my-work";
import { noticeRows, supportRowText, type NoticeRow, type SupportNotice } from "../../lib/notification-rows";
import { BrandLockup, BrandMark } from "./Brand";
import { IS_ENTRA_CONFIGURED, restoreAccount, signInWithMicrosoft, signOutMicrosoft } from "./auth-client";
import { ApiClientError, apiRequest, IS_API_CONFIGURED, loadBootstrap, saveMenuFavorites, type BootstrapData } from "./api-client";
import { approvesPurchases, seesApprovalInbox } from "./approvers";
import { loadApprovalInbox, summarizeApprovals, type ApprovalSummary } from "./approval-inbox-client";
import { clearTeamTestSession, getTeamTestSession, IS_TEAM_TEST_MODE, saveTeamTestSession } from "./team-test-client";
import { IS_TMT_ID_MODE } from "./tmt-id.constants";
import { currentAppPath, loadTmtIdSession, redirectToTmtIdLogin, redirectToTmtIdLogout } from "./tmt-id-client";
import { SIGN_IN_MODE } from "./sign-in-mode.constants";
import { PRODUCTION_LOGIN_COPY } from "./production/production-login-copy";
import type { ProductionLoginProps } from "./production/ProductionLogin.types";
import type { TmtIdUser } from "./tmt-id.types";
import { PRODUCT } from "./product";
import { CopyLinkButton, Icon, Tabs, Toast, type IconName } from "./ui";
import { LANGUAGES, LanguageContext, translate, applyDocumentLanguage, type Lang } from "./i18n";
import {
  CreateProjectModal,
  PROJECT_PAGE_TABS,
  ProductionDashboard,
  ProductionInventory,
  ProductionMasterData,
  ProductionProjects,
  ProjectPage,
  projectPageKey,
  type ProjectPageTab,
} from "./production/CoreScreens";
import { ProductionMyWork, ProductionPriceLibrary, ProductionProjectSchedule, ProductionSupplierQuotations, ProductionWaitingSupplierPrice } from "./production/PlanningPricingScreens";
import { ProductionCompanyStamps, ProductionMySignature, ProductionSignedDocuments, ProductionSignInbox } from "./production/SigningScreens";
import { ProductionAuditLog, ProductionEngineeringRates, ProductionReports, ProductionSettings } from "./production/AdminAnalyticsScreens";
import { ProductionProfile } from "./production/ProfileScreen";
import { SupportCenter, SupportCreateDialog } from "./production/SupportScreens";
import { EmployeeManualScreen, employeeManualLabel } from "./production/EmployeeManualScreen";
import { supportLabel } from "./support-copy";
import { EstimateLookScope } from "./production/EstimateLook";
import { SalesLookScope } from "./production/SalesLook";
import { ProjectScope } from "./production/ProjectScope";
import type { GuideDuty } from "./production/guide-catalog";
// Screens off the landing path load on first visit; LazyScreens.tsx says which stay eager and why.
import {
  ApprovalInbox,
  LaborPackageMaster,
  Performance,
  ProductionApprovals,
  ProductionBoms,
  ProductionEstimates,
  ProductionGoodsReceiving,
  ProductionInquiries,
  ProductionInventoryOperations,
  ProductionKnowledgeHub,
  DownloadCenterScreen,
  GuideLayer,
  CommandCenterScreen,
  MonitorScreen,
  DesignSystemScreen,
  InstalledBaseScreen,
  ProductionMaterialIssues,
  ProductionModuleTemplates,
  ProductionMyAssignments,
  ProductionProcurementDashboard,
  ProductionPurchaseOrders,
  ProductionPurchaseRequisitions,
  ProductionResourcePlan,
  ProductionSalesIntake,
  ProductionSiteVisits,
  IssueBatchScreen,
  ProjectCostScreen,
  ProjectWorkspaceTabs,
  CeoSummaryScreen,
  ProductionVisitMasterData,
  ReportScreens,
  ScheduleTemplateMaster,
  TeamActivityScreen,
} from "./production/LazyScreens";

import { CrmScreen, type CrmView } from "./production/CrmScreens";

type View =
  | CrmView
  | "dashboard"
  | "approval-inbox"
  | "my-work"
  | "inquiries"
  | "estimates"
  | "projects"
  | "knowledge"
  | "sales-intake"
  | "site-visits"
  | "my-assignments"
  | "visit-master"
  | "price"
  | "quotations"
  | "missing"
  | "project-timeline"
  | "resources"
  | "procurement"
  | "boms"
  | "purchase"
  | "pos"
  | "inventory"
  | "receiving"
  | "issues"
  | "approvals"
  | "signing"
  | "documents"
  | "signature"
  | "stamps"
  | "suppliers"
  | "employees"
  | "material-master"
  | "user-accounts"
  | "summary-reports"
  | "activity"
  | "customers"
  | "reports"
  | "performance"
  | "master"
  | "module-templates"
  | "labor-packages"
  | "schedule-templates"
  | "rates"
  | "audit"
  | "settings"
  | "profile"
  | "manual"
  | "support"
  | "downloads"
  | "monitor"
  | "site-monitor"
  | "fleet"
  | "command-center"
  | "installed-base"
  | "design-system";

/**
 * unlessPermission hides an item from people who hold that permission, because they have a fuller screen for the same records.
 * orPurchaseApprover also shows it to someone named on the PR approval route, who decides without procurement.approve.
 * approvalInbox shows it to someone who decides something the unified Approvals inbox lists (approvers.ts seesApprovalInbox).
 */
type NavItem = {
  view: View;
  label: string;
  icon: IconName;
  permission?: string;
  permissions?: string[];
  anyPermissions?: string[];
  unlessPermission?: string;
  rateAccess?: boolean;
  orPurchaseApprover?: boolean;
  approvalInbox?: boolean;
};
/** What the menu rule reads from the session: permissions, every held role, and the approver duties. */
type NavAccess = Pick<BootstrapData, "permissions" | "approverOf" | "restrictedMenuViews"> & { user: Pick<BootstrapData["user"], "role" | "roles"> };
const NO_NAV_ACCESS: NavAccess = { permissions: [], user: { role: "", roles: [] } };
type MyWorkUrgencyItem = {
  status: string;
  canUpdate: boolean;
  planFinish: string | null;
  actualFinish: string | null;
  forecastFinish: string | null;
  updatedAt: string;
};
type AppNotification = {
  id: number;
  kind: string;
  title: string;
  detail: string;
  entityType: string | null;
  entityId: number | null;
  isRead: boolean;
  createdAt: string;
  /** Ticket number, event and actor of a support notification (null for every other kind). */
  support?: SupportNotice | null;
};
/*
 * The left menu, in the order the work flows: sales, estimating, projects, procurement, team, system (lean menu
 * phase 1, owner request 2026-11-12). Only the grouping changed: every view keeps its screen and its permission rule.
 * A group name is a dictionary key (NavGroup.*). Folding screens into tabbed screens is phase 2.
 */
const NAV: { group?: string; items: NavItem[] }[] = [
  {
    items: [
      { view: "dashboard", label: "Dashboard", icon: "grid" },
      // Every decision waiting on the person in one queue, beside the Dashboard (owner design 2026-11-28, "เมนูรออนุมัติ").
      { view: "approval-inbox", label: "Nav.approvals", icon: "checkCircle", approvalInbox: true },
      { view: "my-work", label: "My Work", icon: "user", anyPermissions: ["schedule.progress", "crm.read"] },
      // Everyone's work on one page, with the weekly workload inside it (owner decision 2026-10-21).
      { view: "resources", label: "Team overview", icon: "users", anyPermissions: ["team.board", "schedule.read"] },
    ],
  },
  {
    group: "NavGroup.sales",
    items: [
      { view: "crm-dashboard", label: "CRM Dashboard", icon: "grid", permission: "crm.read" },
      // Customers and contacts are one directory (owner 2026-11-27); "#/crm-contacts" still opens it, on its contacts.
      { view: "crm-customers", label: "CRM Customers & Contacts", icon: "users", permission: "crm.read" },
      { view: "crm-opportunities", label: "CRM Opportunities", icon: "folder", permission: "crm.read" },
      { view: "crm-activities", label: "CRM Activities", icon: "calendar", permission: "crm.read" },
      { view: "inquiries", label: "RFQ intake & estimating", icon: "inbox", permission: "inquiry.read" },
      { view: "site-visits", label: "Site Visit", icon: "truck", permission: "visit.read" },
      { view: "my-assignments", label: "My Assignments", icon: "play", permission: "visit.read" },
      { view: "visit-master", label: "Site Visit Reference Data", icon: "layers", permission: "visit.read" },
      { view: "customers", label: "Customers", icon: "users", permission: "master.read", unlessPermission: "crm.read" },
    ],
  },
  {
    group: "NavGroup.estimating",
    items: [
      { view: "estimates", label: "Estimate Cost", icon: "file", permission: "estimate.read" },
      { view: "price", label: "Price Library", icon: "book", permission: "estimate.read" },
      { view: "quotations", label: "Supplier Quotation", icon: "quote", permission: "estimate.read" },
      { view: "missing", label: "Waiting Supplier Price", icon: "clock", permission: "estimate.read" },
      { view: "module-templates", label: "Module Templates", icon: "package", permission: "estimate.read" },
      { view: "labor-packages", label: "Labor Packages", icon: "layers", permission: "estimate.read" },
      { view: "rates", label: "Engineering rates", icon: "chart", permission: "master.read", rateAccess: true },
    ],
  },
  {
    group: "NavGroup.projects",
    items: [
      { view: "projects", label: "Projects", icon: "folder", permission: "project.read" },
      { view: "reports", label: "Operational Reports", icon: "file", permission: "report.read" },
      { view: "signing", label: "Sign Inbox", icon: "edit", permission: "signing.read" },
      { view: "documents", label: "Signed Documents", icon: "shield", permission: "signing.read" },
      { view: "stamps", label: "Company Stamps", icon: "lock", permission: "signing.read" },
      { view: "schedule-templates", label: "Master Schedule", icon: "calendar" },
      { view: "installed-base", label: "Installed Base", icon: "layers", permission: "asset.read" },
      { view: "monitor", label: "Site Monitor", icon: "cpu", permission: "monitor.read" },
    ],
  },
  // Lean procurement (owner 2026-11-19): one entry for everyone, Approvals for approvers. BOM is a tab of the PR screen. The
  // dashboard, purchase orders, inventory, receiving, material issues and inventory items left the menu because that work is
  // done in Pegasus ERP; their screens and data are kept, and an entry put back here opens its screen again.
  {
    group: "NavGroup.procurement",
    items: [
      { view: "purchase", label: "Purchase Requisition", icon: "package", permission: "procurement.read" },
      // Named "Purchase approvals" since the unified Approvals inbox joined the menu (2026-11-28); "#/approvals" still opens it,
      // and its material issue and stock adjustment panels still show while one waits.
      { view: "approvals", label: "Purchase approvals", icon: "checkCircle", permission: "procurement.approve", orPurchaseApprover: true },
    ],
  },
  {
    group: "NavGroup.team",
    items: [
      { view: "activity", label: "Team Activity & Workload", icon: "chart", permission: "activity.read" },
      { view: "performance", label: "KPI & Growth", icon: "trendingUp", permission: "performance.read" },
      { view: "summary-reports", label: "Summary Reports", icon: "chart", permission: "report.read" },
      { view: "knowledge", label: "Knowledge Hub", icon: "book", permission: "knowledge.view" },
      { view: "downloads", label: "Download Center", icon: "download" },
    ],
  },
  {
    group: "NavGroup.system",
    items: [
      // Only whoever changes roles opens it: the Access Admin role, which the owner holds (migration 139).
      { view: "user-accounts", label: "User Accounts & Permissions", icon: "users", permission: "admin.manage_roles" },
      { view: "employees", label: "Employees", icon: "user", permission: "master.read" },
      { view: "suppliers", label: "Suppliers", icon: "truck", permission: "master.read" },
      { view: "audit", label: "Audit Log", icon: "shield", permission: "audit.read" },
      { view: "settings", label: "System Settings", icon: "settings", permission: "master.read" },
      { view: "design-system", label: "Design System", icon: "layers", permission: "master.read" },
    ],
  },
];

const CONFIGURABLE_MENUS = NAV.flatMap(({ group, items }) => items.filter(({ view }) => isConfigurableMenu(view)).map(({ view, label }) => ({ view, label, group })));

/** The one rule for which menu entries a person sees, and so which views a remembered session may restore. */
function navItemAllowed(item: NavItem, access: NavAccess): boolean {
  const { permissions } = access;
  // Every held role counts, an additional one included (migration 051), as in the API's own checks.
  const roles = access.user.roles?.length ? access.user.roles : [access.user.role];
  return (
    menuAccessAllows(item.view, access.restrictedMenuViews) &&
    (!item.permission || permissions.includes(item.permission) || (item.orPurchaseApprover === true && approvesPurchases(access))) &&
    (!item.permissions || item.permissions.every((permission) => permissions.includes(permission))) &&
    (!item.anyPermissions || item.anyPermissions.some((permission) => permissions.includes(permission))) &&
    (!item.unlessPermission || !permissions.includes(item.unlessPermission)) &&
    (!item.rateAccess || roles.some(canViewEngineeringRates)) &&
    (!item.approvalInbox || seesApprovalInbox(access))
  );
}

/** CRM users keep customers in CRM; the old Master destination still resolves. */
function landingView(next: View, permissions: readonly string[]): View {
  // BOM became a tab of the PR screen (2026-11-19); an old BOM link opens that screen.
  const target = next === "master" ? "customers" : next === "boms" ? "purchase" : next;
  return target === "customers" && permissions.includes("crm.read") ? "crm-customers" : target;
}
/** Board and Timeline modes, and an old Contacts link, highlight the menu of their parent workspace. */
const navView = (view: View): View => (view === "crm-pipeline" ? "crm-opportunities" : view === "crm-contacts" ? "crm-customers" : view === "project-timeline" ? "projects" : view);

/** Help screens: open to everyone from the "?" menu in the top bar, not from the sidebar, and so not starrable. */
const HELP_NAV: NavItem[] = [
  { view: "manual", label: "Employee Manual", icon: "book" },
  { view: "support", label: "Report & Track Issues", icon: "inbox" },
];

/** The views a refresh, a link or Back may open: the person's menu entries plus the screens reached from inside them. */
function allowedViews(data: BootstrapData): View[] {
  const allowed: View[] = NAV.flatMap((section) => section.items)
    .filter((item) => navItemAllowed(item, data))
    .map((item) => item.view);
  allowed.push("profile", "signature", ...HELP_NAV.map((item) => item.view));
  if (data.permissions.includes("inquiry.read")) allowed.push("sales-intake");
  if (data.permissions.includes("crm.read")) allowed.push("crm-pipeline");
  // Contacts left the menu for Customers & Contacts (2026-11-27); bookmarks and remembered tabs of it still open there.
  if (data.permissions.includes("crm.read")) allowed.push("crm-contacts");
  // Older bookmarks still open Timeline mode, with the permissions its former menu required.
  if (data.permissions.includes("project.read") && data.permissions.includes("schedule.read")) allowed.push("project-timeline");
  // Site Monitor opens these by link (#/command-center from its header) rather than from the menu, so they are not in
  // NAV; without this the hash guard refused the link and Command Center could not be opened.
  if (data.permissions.includes("monitor.read")) allowed.push("command-center", "fleet", "site-monitor");
  return allowed.filter((view) => menuAccessAllows(view, data.restrictedMenuViews));
}

const IS_AUTH_CONFIGURED = (IS_TMT_ID_MODE || IS_TEAM_TEST_MODE || IS_ENTRA_CONFIGURED) && IS_API_CONFIGURED;
const IS_LOCAL_READ_ONLY = process.env.NEXT_PUBLIC_LOCAL_READ_ONLY === "true";
const CONNECTED_SCHEMA_VERSION = process.env.NEXT_PUBLIC_CONNECTED_SCHEMA_VERSION ?? "unknown";
const WORKSPACE_LABEL = IS_LOCAL_READ_ONLY ? "LOCAL READ ONLY" : IS_TEAM_TEST_MODE ? "TEAM TEST" : "PRODUCTION";
const LANGUAGE_STORAGE_KEY = "tomas-tech-language";
// v3: the groups were renamed on 2026-11-12, so names stored under the older keys no longer exist and are not read.
const NAV_GROUP_STORAGE_KEY = "tomas-tech-collapsed-nav-groups-v3";
const NAV_GROUPS = NAV.flatMap((section) => (section.group ? [section.group] : []));
/**
 * Every group starts closed and opens or closes only when its heading is pressed. A closed group holding the open screen
 * marks its heading instead of opening (owner 2026-11-22): groups that opened and closed by themselves on every menu click
 * moved the whole menu under the pointer.
 */
const DEFAULT_COLLAPSED_GROUPS = NAV_GROUPS;
type ProjectTab = "portfolio" | "schedule" | "punchlist" | "cost" | "page" | "create" | "ceo";
/**
 * The Projects tabs as their addresses name them: "#/projects" (overview), "#/projects/plan/<project>…", "#/projects/punchlist",
 * "#/projects/cost/<project>"; any other first segment is a project number, its own page (task doc 5.2): "#/projects/<number>/<tab>".
 */
const PROJECT_TAB_SEGMENT: Record<ProjectTab, string> = { portfolio: "", schedule: "plan", punchlist: "punchlist", cost: "cost", page: "", create: "new", ceo: "ceo" };
const projectTabOf = (hash: string): ProjectTab => {
  const address = parseScreenHash(hash);
  const segment = address?.view === "projects" ? address.path[0] : undefined;
  // "#/projects/new" is Create project as a page (task doc 5.4).
  return segment === "plan"
    ? "schedule"
    : segment === "punchlist"
      ? "punchlist"
      : segment === "cost"
        ? "cost"
        : segment === "new"
          ? "create"
          : segment === "ceo"
            ? "ceo"
            : segment
              ? "page"
              : "portfolio";
};
type ProjectPagePlace = { no: string; tab: ProjectPageTab };
/** The plan inside a project page names its project itself; nothing to clear afterwards. */
const KEEP_PREFERRED = () => undefined;
const projectPageOf = (hash: string): ProjectPagePlace | null => {
  const address = parseScreenHash(hash);
  if (address?.view !== "projects" || projectTabOf(hash) !== "page") return null;
  const tab = PROJECT_PAGE_TABS.find((value) => value === address.path[1]) ?? "overview";
  return { no: address.path[0]!, tab };
};
const projectPagePath = (page: ProjectPagePlace) => (page.tab === "overview" ? [page.no] : [page.no, page.tab]);
/** "#/projects/ceo/<project>": the CEO summary of one project (task doc 6.3); none is every project. */
const ceoFocusOf = (hash: string): string | null => {
  const address = parseScreenHash(hash);
  return address?.view === "projects" && address.path[0] === "ceo" ? (address.path[1] ?? null) : null;
};
const SIDEBAR_STORAGE_KEY = "tomas-tech-sidebar-collapsed";
/** The most menu entries a person may star; the API enforces the same number (backend-node/src/routes/bootstrap.ts). */
const MENU_FAVORITE_LIMIT = 8;

export default function ProductionApp({ initialVerifyCode }: { initialVerifyCode?: string } = {}) {
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  // Arriving from a certificate's verification link lands on the signed
  // documents screen with the code already filled in, once the visitor has
  // signed in.
  const [view, setViewState] = useState<View>(initialVerifyCode ? "documents" : "my-work");
  const [busy, setBusy] = useState(IS_AUTH_CONFIGURED);
  const [restoringSession, setRestoringSession] = useState(IS_AUTH_CONFIGURED);
  const [authError, setAuthError] = useState("");
  const [unregistered, setUnregistered] = useState<TmtIdUser | null>(null);
  const [toast, setToast] = useState("");
  const [userOpen, setUserOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  // One row per support ticket (lib/notification-rows.ts); the badge counts the rows the bell shows.
  const notificationRows = useMemo(() => noticeRows(notifications), [notifications]);
  const unreadNotificationRows = notificationRows.filter((row) => !row.isRead).length;
  const [projectTab, setProjectTab] = useState<ProjectTab>(() => (typeof window === "undefined" ? "portfolio" : projectTabOf(window.location.hash)));
  const [projectPage, setProjectPage] = useState<ProjectPagePlace | null>(() => (typeof window === "undefined" ? null : projectPageOf(window.location.hash)));
  const [ceoFocus, setCeoFocus] = useState<string | null>(() => (typeof window === "undefined" ? null : ceoFocusOf(window.location.hash)));
  /** Follows the address to the Projects tab, or the project page, it names. */
  const followProjectHash = (hash: string) => {
    setProjectTab(projectTabOf(hash));
    setProjectPage(projectPageOf(hash));
    setCeoFocus(ceoFocusOf(hash));
  };
  const [inventoryTab, setInventoryTab] = useState<"balances" | "operations">("balances");
  const [preferredScheduleProjectId, setPreferredScheduleProjectId] = useState<number | null>(null);
  const [preferredScheduleTaskId, setPreferredScheduleTaskId] = useState<number | null>(null);
  // Bumped by every deep link: the Plan remounts for a link, not when the link is cleared after use.
  const [scheduleLinkCount, setScheduleLinkCount] = useState(0);
  // An issue batch opened from My Work, the Plan or Team overview; the Punchlist remounts on it.
  const [preferredIssueBatch, setPreferredIssueBatch] = useState<{ id: number; count: number } | null>(null);
  const [preferredEstimateId, setPreferredEstimateId] = useState<number | null>(null);
  const [preferredInquiryId, setPreferredInquiryId] = useState<number | null>(null);
  const [preferredSiteVisitId, setPreferredSiteVisitId] = useState<number | null>(null);
  const [myWorkUrgentCount, setMyWorkUrgentCount] = useState(0);
  const [crmOpportunityId, setCrmOpportunityId] = useState<number | null>(null);
  const [crmActionableCount, setCrmActionableCount] = useState(0);
  // Projects badge: open projects in scope that are Delayed or At Risk, by the portfolio's own health rule
  // (GET /api/v1/projects/attention). Read again on each screen change, so it follows a status change.
  const [projectAttentionCount, setProjectAttentionCount] = useState(0);
  useEffect(() => {
    if (!bootstrap?.permissions.includes("project.read")) return;
    let cancelled = false;
    void apiRequest<{ attention: number }>("/api/v1/projects/attention")
      .then((result) => {
        if (!cancelled) setProjectAttentionCount(Number(result.attention) || 0);
      })
      .catch(() => {
        if (!cancelled) setProjectAttentionCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [bootstrap, view]);
  // Approvals badge: what the Approvals screen lists for this user (GET /api/v1/procurement/approvals/attention), not estimates in review.
  const [procurementApprovalCount, setProcurementApprovalCount] = useState(0);
  useEffect(() => {
    if (!bootstrap || !(approvesPurchases(bootstrap) || bootstrap.permissions.includes("inventory.adjust"))) return;
    let cancelled = false;
    void apiRequest<{ waiting: number }>("/api/v1/procurement/approvals/attention")
      .then((result) => {
        if (!cancelled) setProcurementApprovalCount(Number(result.waiting) || 0);
      })
      .catch(() => {
        if (!cancelled) setProcurementApprovalCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [bootstrap, view]);
  // Approvals badge and the Dashboard's Approvals entry: what the unified inbox lists for this person (GET /api/v1/approvals/inbox),
  // read again on each screen change. On the inbox itself the list reports its own answer, so the count and the rows agree.
  const [approvalSummary, setApprovalSummary] = useState<ApprovalSummary | null>(null);
  useEffect(() => {
    if (!bootstrap || !seesApprovalInbox(bootstrap) || view === "approval-inbox") return;
    if (!menuAccessAllows("approval-inbox", bootstrap.restrictedMenuViews)) return;
    let cancelled = false;
    void loadApprovalInbox()
      .then((inbox) => {
        if (!cancelled) setApprovalSummary(summarizeApprovals(inbox));
      })
      .catch(() => {
        if (!cancelled) setApprovalSummary(null);
      });
    return () => {
      cancelled = true;
    };
  }, [bootstrap, view]);
  useEffect(() => {
    if (!bootstrap?.permissions.includes("crm.read")) return;
    let cancelled = false;
    void apiRequest<{ actionable: number }>("/api/v1/crm/dashboard")
      .then((result) => {
        if (!cancelled) setCrmActionableCount(Number(result.actionable));
      })
      .catch(() => {
        if (!cancelled) setCrmActionableCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [bootstrap, view]);
  const openCrmOpportunity = useCallback(
    (id: number) => {
      if (!bootstrap?.permissions.includes("crm.read") || !menuAccessAllows("crm-opportunities", bootstrap.restrictedMenuViews)) return;
      setCrmOpportunityId(id);
      setViewState("crm-opportunities");
    },
    [bootstrap],
  );
  useEffect(() => {
    // Cleared once followed, like the estimate and inquiry links, so the address effect can name the screen again.
    const followCrm = () => {
      const match = window.location.hash.match(/^#crm\/(\d+)$/);
      if (!match || !bootstrap) return;
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      if (bootstrap.permissions.includes("crm.read")) openCrmOpportunity(Number(match[1]));
    };
    followCrm();
    window.addEventListener("hashchange", followCrm);
    return () => window.removeEventListener("hashchange", followCrm);
  }, [bootstrap, openCrmOpportunity]);
  const [taskAcknowledgmentCount, setTaskAcknowledgmentCount] = useState(0);
  const [taskInboxRevision, setTaskInboxRevision] = useState(0);
  const [language, setLanguageState] = useState<Lang>("EN");
  const setLanguage = useCallback((next: Lang) => {
    applyDocumentLanguage(next);
    setLanguageState(next);
  }, []);
  const reportDirty = useRef(false);
  const supportDirty = useRef(false);
  const onSupportDirtyChange = useCallback((dirty: boolean) => {
    supportDirty.current = dirty;
  }, []);
  const [supportTicketId, setSupportTicketId] = useState<number | null>(null);
  const [supportCreate, setSupportCreate] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [supportRevision, setSupportRevision] = useState(0);
  const onReportDirtyChange = useCallback((dirty: boolean) => {
    reportDirty.current = dirty;
  }, []);
  const [languageReady, setLanguageReady] = useState(false);
  const [collapsedNavGroups, setCollapsedNavGroups] = useState<string[]>(DEFAULT_COLLAPSED_GROUPS);
  const [navGroupsReady, setNavGroupsReady] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarReady, setSidebarReady] = useState(false);
  // The starred menu entries as the person last clicked them; until then the list is the one bootstrap brought.
  const [favoriteEdit, setFavoriteEdit] = useState<{ userId: number; views: string[] } | null>(null);
  const favoriteSaved = useRef<{ userId: number; views: string[] } | null>(null);
  const favoriteQueue = useRef<Promise<void>>(Promise.resolve());
  const favoriteTurn = useRef(0);
  const canLoadMyWork = Boolean(bootstrap?.permissions.includes("schedule.read") && bootstrap.permissions.includes("schedule.progress"));
  const languageValue = useMemo(
    () => ({
      lang: language,
      setLang: setLanguage,
      t: (text: string) => (text === "Support Center" ? supportLabel(text, language) : translate(text, language)),
    }),
    [language, setLanguage],
  );
  const t = languageValue.t;
  useActivityPresence(bootstrap?.user.id, view, Boolean(bootstrap?.permissions.includes("activity.read")));
  const confirmReportNavigation = useCallback(
    async () =>
      (!reportDirty.current && !supportDirty.current) ||
      (await confirmDialog(supportDirty.current ? supportLabel("Discard changes?", language) : t("Discard unsaved report changes?"), { danger: true })),
    [t, language],
  );
  /** The address identifies the open document as well as its workspace. */
  const recordId = view === "estimates" ? preferredEstimateId : view === "inquiries" ? preferredInquiryId : null;
  const address = view === "support" ? (supportTicketId ? `#support/${supportTicketId}` : "#support") : viewHash(view, recordId);
  // What the open screen has put after its address (its tab, record and filters; screen-link.tsx), and a counter that
  // remounts the screen when Back, Forward or a pasted link changes that place under it.
  const screenLink = useRef<ScreenLinkState>({ view: "", path: [], params: {}, opened: {}, fromLink: false });
  const [linkRevision, setLinkRevision] = useState(0);
  const screenLinkValue = useMemo(() => ({ view, base: address, userId: bootstrap?.user.id ?? 0, state: screenLink }), [view, address, bootstrap?.user.id]);
  const linkStateFor = useCallback((open: string, base: string) => {
    if (screenLink.current.view !== open) screenLink.current = screenPlace(window.location.hash, open, base);
    return screenLink.current;
  }, []);
  /** Puts a place on the open screen's address, e.g. the Projects tab; Back returns to the last one. */
  const placeScreen = useCallback(
    (path: (string | number)[], how: "push" | "replace" = "push") => {
      const state = linkStateFor(view, address);
      state.path = path.map(String);
      const next = address + screenTail(state.path, state.params);
      if (baseHash(window.location.hash) === address && window.location.hash !== next)
        window.history[how === "push" ? "pushState" : "replaceState"](null, "", window.location.pathname + window.location.search + next);
    },
    [view, address, linkStateFor],
  );
  const changeProjectTab = (tab: ProjectTab) => {
    setProjectTab(tab);
    setProjectPage(null);
    placeScreen(tab === "portfolio" ? [] : [PROJECT_TAB_SEGMENT[tab]]);
  };
  // QA 2026-11-26: back from a project's page opened from the list, the list comes back as it was left: its search,
  // filters and page (read again as from a link, screen-link.ts useLinkedState) and the place it was scrolled to.
  const projectListReturn = useRef<{ opened: Record<string, string>; scrollY: number } | null>(null);
  const backToProjectList = () => {
    const saved = projectListReturn.current;
    projectListReturn.current = null;
    if (saved) screenLink.current = { view: "projects", path: [], params: {}, opened: saved.opened, fromLink: true };
    changeProjectTab("portfolio");
    if (!saved?.scrollY) return;
    // The list draws its rows once they load: scroll back when the page is tall enough, or after two seconds.
    let tries = 0;
    const scrollBack = () => {
      if (document.documentElement.scrollHeight >= saved.scrollY + window.innerHeight / 2 || tries >= 20) window.scrollTo({ top: saved.scrollY });
      else {
        tries += 1;
        window.setTimeout(scrollBack, 100);
      }
    };
    window.setTimeout(scrollBack, 0);
  };
  // Task doc 6.3: the CEO summary, every project or one.
  const openCeoSummary = useCallback(
    (focus: string | null = null) => {
      setCeoFocus(focus);
      setProjectTab("ceo");
      setProjectPage(null);
      placeScreen(focus ? ["ceo", focus] : ["ceo"]);
    },
    [placeScreen],
  );
  // Task doc 5.2: a project's own page, and its tabs as history entries.
  const changeProjectPageTab = (tab: ProjectPageTab) => {
    if (!projectPage) return;
    const next = { ...projectPage, tab };
    setProjectPage(next);
    placeScreen(projectPagePath(next));
  };
  // Returns false when the person keeps unsaved changes. A #support/<id> fragment is left for the address
  // effect to replace with the next screen's, so Back reopens that ticket. `record` is the Estimate or Inquiry an address
  // names ("#/estimates/42"): set with the screen, so the first render already has it and the address effect neither adds
  // a second history entry nor reads the id as the screen's own place (found with the Approvals inbox's links, 2026-11-28).
  const setView = useCallback(
    async (next: View, record: number | null = null) => {
      const target = landingView(next, bootstrap?.permissions ?? []);
      if (!menuAccessAllows(target, bootstrap?.restrictedMenuViews)) {
        setToast(t("MenuAccess.denied"));
        return false;
      }
      if (next !== view && !(await confirmReportNavigation())) return false;
      if (next !== "activity" && window.location.hash === "#activity") window.history.replaceState(null, "", window.location.pathname + window.location.search);
      if (window.matchMedia?.("(max-width: 980px)").matches) setSidebarCollapsed(true);
      setCrmOpportunityId(null);
      if (target === "estimates") setPreferredEstimateId(record);
      if (target === "inquiries") setPreferredInquiryId(record);
      // The menu groups stay as the person left them: opening a screen never opens or closes one (DEFAULT_COLLAPSED_GROUPS).
      setViewState(target);
      return true;
    },
    [view, confirmReportNavigation, bootstrap, t],
  );

  useEffect(() => {
    const follow = async () => {
      if (window.location.hash === "#activity" && bootstrap?.permissions.includes("activity.read")) await setView("activity");
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [bootstrap, setView]);

  const openSupport = async (id: number | null) => {
    if (!(await confirmReportNavigation())) return;
    setSupportTicketId(id);
    setSupportCreate(false);
    setViewState("support");
    window.history.replaceState(null, "", window.location.pathname + window.location.search + (id ? `#support/${id}` : "#support"));
  };
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const match = window.location.hash.match(/^#support(?:\/(\d+))?$/);
      if (match) {
        const id = Number(match[1]);
        setSupportTicketId(Number.isSafeInteger(id) && id > 0 ? id : null);
        setViewState("support");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  useEffect(() => {
    const followSupportLink = async () => {
      const match = window.location.hash.match(/^#support(?:\/(\d+))?$/);
      if (!match) return;
      if (!(await confirmReportNavigation())) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search + address);
        return;
      }
      const id = Number(match[1]);
      setSupportTicketId(Number.isSafeInteger(id) && id > 0 ? id : null);
      setViewState("support");
    };
    window.addEventListener("hashchange", followSupportLink);
    return () => window.removeEventListener("hashchange", followSupportLink);
  }, [confirmReportNavigation, address]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (LANGUAGES.includes(saved as Lang)) setLanguage(saved as Lang);
      setLanguageReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [setLanguage]);

  useEffect(() => {
    if (!languageReady) return;
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    document.documentElement.lang = language === "TH" ? "th" : language === "JP" ? "ja" : "en";
  }, [language, languageReady]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(NAV_GROUP_STORAGE_KEY);
        const saved = stored === null ? DEFAULT_COLLAPSED_GROUPS : JSON.parse(stored);
        if (Array.isArray(saved)) setCollapsedNavGroups(saved.filter((group): group is string => NAV_GROUPS.includes(group)));
        for (const older of ["tomas-tech-collapsed-nav-groups", "tomas-tech-collapsed-nav-groups-v2"]) window.localStorage.removeItem(older);
      } catch {
        window.localStorage.removeItem(NAV_GROUP_STORAGE_KEY);
      }
      setNavGroupsReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!navGroupsReady) return;
    window.localStorage.setItem(NAV_GROUP_STORAGE_KEY, JSON.stringify(collapsedNavGroups));
  }, [collapsedNavGroups, navGroupsReady]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      setSidebarCollapsed(saved === null ? Boolean(window.matchMedia?.("(max-width: 980px)").matches) : saved === "true");
      setSidebarReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!sidebarReady) return;
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(sidebarCollapsed));
  }, [sidebarCollapsed, sidebarReady]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && window.matchMedia?.("(max-width: 980px)").matches) setSidebarCollapsed(true);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  // The "?" menu closes on Escape and on a press anywhere outside it.
  useEffect(() => {
    if (!helpOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setHelpOpen(false);
    };
    const onPress = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-menu="help"]')) setHelpOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPress);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPress);
    };
  }, [helpOpen]);

  const refreshBootstrap = async () => {
    const data = await loadBootstrap();
    setBootstrap(data);
    if (!menuAccessAllows(view, data.restrictedMenuViews)) setViewState("dashboard");
  };

  const restoreWorkspace = useCallback(
    (data: BootstrapData) => {
      const allowed = allowedViews(data);
      let saved: string | null = null;
      try {
        saved = window.sessionStorage.getItem(viewStorageKey(data.user.id));
      } catch {
        /* Storage may be disabled; normal navigation still works. */
      }
      const dailyLanding: View = allowed.includes("my-work") ? "my-work" : "dashboard";
      const target = restoredView(saved, allowed, window.location.hash, initialVerifyCode, dailyLanding, (requested) => landingView(requested as View, data.permissions));
      const document = documentRoute(window.location.hash);
      setPreferredEstimateId(target === "estimates" ? (document?.id ?? null) : null);
      setPreferredInquiryId(target === "inquiries" ? (document?.id ?? null) : null);
      if (target === "projects") setProjectTab(projectTabOf(window.location.hash));
      setViewState(target);
      setBootstrap(data);
    },
    [initialVerifyCode],
  );

  useEffect(() => {
    if (!bootstrap) return;
    try {
      window.sessionStorage.setItem(viewStorageKey(bootstrap.user.id), view);
    } catch {
      /* Remembering the page is optional when browser storage is blocked. */
    }
  }, [bootstrap, view]);

  // The address bar names the open screen: a refresh, a copied link or a menu entry opened in a new tab
  // lands there, and every screen change is a history entry for Back. The first write replaces the
  // entry it arrived on, and so does rewriting an older link to the same screen (#activity -> #/activity).
  const addressed = useRef(false);
  useEffect(() => {
    if (!bootstrap) return;
    const hash = window.location.hash;
    if (RECORD_LINK.test(hash)) return;
    // The screen's place (its tab, record and filters) follows the shell's part; a screen just opened may already have set it.
    const place = view === "support" ? null : linkStateFor(view, address);
    if (place && view === "projects" && !place.path.length && projectTab === "page" && projectPage) place.path = projectPagePath(projectPage);
    else if (place && view === "projects" && !place.path.length && projectTab === "ceo") place.path = ceoFocus ? ["ceo", ceoFocus] : ["ceo"];
    else if (place && view === "projects" && !place.path.length && projectTab !== "portfolio") place.path = [PROJECT_TAB_SEGMENT[projectTab]];
    const target = address + (place ? screenTail(place.path, place.params) : "");
    if (baseHash(hash) !== address && hash !== address) {
      const document = documentRoute(hash);
      const replace = !addressed.current || (hashView(hash) === view && (!document || document.id === recordId));
      window.history[replace ? "replaceState" : "pushState"](null, "", window.location.pathname + window.location.search + target);
    } else if (hash !== target) window.history.replaceState(null, "", window.location.pathname + window.location.search + target);
    addressed.current = true;
  }, [bootstrap, view, address, recordId, projectTab, projectPage, ceoFocus, linkStateFor]);

  // Back, Forward and an edited address. A screen this person cannot open, or a change they decline
  // to discard, puts the open screen's address back.
  useEffect(() => {
    if (!bootstrap) return;
    const follow = async () => {
      const requested = viewFromHash(window.location.hash);
      if (!requested) return;
      const target = landingView(requested as View, bootstrap.permissions);
      const document = documentRoute(window.location.hash);
      if (target === view && (!document || document.id === recordId)) {
        const place = linkStateFor(view, address);
        if (window.location.hash !== address + screenTail(place.path, place.params)) {
          screenLink.current = screenPlace(window.location.hash, view, address);
          if (view === "projects") followProjectHash(window.location.hash);
          setLinkRevision((value) => value + 1);
        }
        return;
      }
      if (!allowedViews(bootstrap).includes(target) || !(await setView(target, document?.id ?? null))) {
        if (!menuAccessAllows(target, bootstrap.restrictedMenuViews)) setToast(t("MenuAccess.denied"));
        window.history.replaceState(null, "", window.location.pathname + window.location.search + address);
        return;
      }
      if (target === "projects") followProjectHash(window.location.hash);
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [bootstrap, view, address, recordId, setView, linkStateFor, t]);

  useEffect(() => {
    if (!IS_AUTH_CONFIGURED) {
      return;
    }
    let cancelled = false;
    const restore = async () => {
      setBusy(true);
      try {
        if (IS_TMT_ID_MODE) {
          const session = await loadTmtIdSession();
          if (session.status === "signed-out") {
            // The spinner stays up through the navigation so the sign-in screen
            // never flashes on the way to the identity provider.
            redirectToTmtIdLogin(currentAppPath());
            return;
          }
          let data: BootstrapData;
          try {
            data = await loadBootstrap();
          } catch (error) {
            // Signed in to TMT ID but not registered here: the sign-in screen says who they are and which
            // email Employee Master needs; the attempt already waits there for an administrator.
            if (!cancelled && session.status === "signed-in" && error instanceof ApiClientError && error.code === "user_not_registered") setUnregistered(session.user);
            throw error;
          }
          if (!cancelled) {
            restoreWorkspace(data);
            setBusy(false);
            setRestoringSession(false);
          }
          return;
        }
        const hasSession = IS_TEAM_TEST_MODE ? Boolean(getTeamTestSession()) : Boolean(await restoreAccount());
        if (hasSession && !cancelled) {
          const data = await loadBootstrap();
          if (!cancelled) restoreWorkspace(data);
        }
        if (!cancelled) {
          setBusy(false);
          setRestoringSession(false);
        }
      } catch (error) {
        if (!cancelled) {
          setAuthError(error instanceof Error ? error.message : "Unable to restore the sign-in session.");
          setBusy(false);
          setRestoringSession(false);
        }
      }
    };
    void restore();
    return () => {
      cancelled = true;
    };
  }, [restoreWorkspace]);

  useEffect(() => {
    let cancelled = false;
    if (!bootstrap || !canLoadMyWork)
      return () => {
        cancelled = true;
      };
    void apiRequest<MyWorkUrgencyItem[]>("/api/v1/me/work")
      .then((items) => {
        if (!cancelled) setMyWorkUrgentCount(items.filter(myWorkNeedsAttention).length);
      })
      .catch(() => {
        if (!cancelled) setMyWorkUrgentCount(0);
      });
    return () => {
      cancelled = true;
    };
  }, [bootstrap, canLoadMyWork]);

  useEffect(() => {
    let cancelled = false;
    if (!bootstrap || !canLoadMyWork) return;
    const update = async () => {
      try {
        const result = await apiRequest<{ total: number }>("/api/v1/resource-tasks?mine=true&filter=Acknowledgment&pageSize=1");
        if (!cancelled) setTaskAcknowledgmentCount(result.total);
      } catch {
        /* Keep the last known inbox count during a temporary outage. */
      }
    };
    void update();
    const timer = setInterval(() => {
      void update();
    }, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [bootstrap, canLoadMyWork, taskInboxRevision]);

  const refreshNotifications = useCallback(async () => {
    if (!bootstrap) return;
    try {
      setNotifications(await apiRequest<AppNotification[]>("/api/v1/me/notifications/?limit=50"));
    } catch {
      /* Notifications must never block the operational workspace. */
    }
  }, [bootstrap]);

  useEffect(() => {
    if (!bootstrap) return;
    const initialTimer = window.setTimeout(() => {
      void refreshNotifications();
    }, 0);
    const timer = window.setInterval(() => {
      void refreshNotifications();
    }, 30_000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [bootstrap, refreshNotifications]);

  const markNotificationsRead = async () => {
    const unreadIds = notifications.filter((item) => !item.isRead).map((item) => item.id);
    if (!unreadIds.length) return;
    setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
    try {
      await apiRequest("/api/v1/me/notifications/read", { method: "POST", body: JSON.stringify({ ids: unreadIds, all: false }) });
    } catch {
      void refreshNotifications();
    }
  };

  const openNotification = async (row: NoticeRow<AppNotification>) => {
    const { item } = row;
    setNotificationOpen(false);
    if (!row.isRead) {
      setNotifications((current) => current.map((entry) => (row.ids.includes(entry.id) ? { ...entry, isRead: true } : entry)));
      void apiRequest("/api/v1/me/notifications/read", { method: "POST", body: JSON.stringify({ ids: row.ids, all: false }) }).catch(() => {
        void refreshNotifications();
      });
    }
    if (item.entityType === "GoodsReceipt") await setView("receiving");
    // An approved PR that could not go to the ERP by itself waits for its requester on the PR list.
    if (item.entityType === "PurchaseRequisition") await setView("purchase");
    if (item.entityType === "SupportTicket" && item.entityId) openSupport(item.entityId);
    // A new project, or a task given to you on one, opens that project's plan.
    if (item.entityType === "Project" && item.entityId) openProjectSchedule(item.entityId);
    // A team task given to you opens the team board.
    if (item.entityType === "TeamTask") await setView("resources");
    // An estimate waiting for you to approve, or the decision on yours, opens that estimate.
    if (item.entityType === "Estimate" && item.entityId) openEstimate(item.entityId);
  };

  const signIn = async (teamTestEmail?: string, teamTestAccessCode?: string) => {
    setBusy(true);
    setAuthError("");
    setMyWorkUrgentCount(0);
    try {
      if (IS_TMT_ID_MODE) {
        // Navigates away to TMT ID; the callback lands back on the app origin
        // with the session cookie already set, and restore() picks it up.
        redirectToTmtIdLogin(currentAppPath());
        return;
      }
      if (IS_TEAM_TEST_MODE) {
        saveTeamTestSession(teamTestEmail ?? "", teamTestAccessCode ?? "");
        restoreWorkspace(await loadBootstrap());
      } else {
        // Navigates away to Microsoft's login page -- restoreAccount() picks the
        // session back up (and loads bootstrap data) once the redirect returns.
        await signInWithMicrosoft();
      }
    } catch (error) {
      if (IS_TEAM_TEST_MODE) clearTeamTestSession();
      setAuthError(error instanceof Error ? error.message : "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (!(await confirmReportNavigation())) return;
    try {
      if (bootstrap) window.sessionStorage.removeItem(viewStorageKey(bootstrap.user.id));
    } catch {
      /* Sign-out must also work when browser storage is blocked. */
    }
    setBusy(true);
    setAuthError("");
    try {
      if (IS_TMT_ID_MODE) {
        // Clearing local state is not a sign-out while the provider still holds
        // an SSO session, so the API drives the end-session redirect.
        reportDirty.current = false;
        redirectToTmtIdLogout();
        return;
      }
      if (IS_TEAM_TEST_MODE) clearTeamTestSession();
      else await signOutMicrosoft();
      reportDirty.current = false;
      setBootstrap(null);
      setMyWorkUrgentCount(0);
      setViewState("my-work");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Unable to sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const allowedNav = useMemo(
    () =>
      NAV.map((section) => ({
        ...section,
        items: section.items.filter((item) => navItemAllowed(item, bootstrap ?? NO_NAV_ACCESS)),
      })).filter((section) => section.items.length > 0),
    [bootstrap],
  );

  /*
   * Menu favourites (owner request 2026-11-10): the entries the person starred, shown first in the sidebar. The list is
   * kept on the server (GET /bootstrap menuFavorites, PUT /me/menu-favorites) so it follows the person to every
   * device. A click shows at once and is saved behind it; when the save fails the last saved list comes back with a
   * toast. An entry the person may no longer open is neither drawn nor counted, and leaves the list on the next save.
   */
  const storedFavorites = bootstrap && favoriteEdit?.userId === bootstrap.user.id ? favoriteEdit.views : (bootstrap?.menuFavorites ?? []);
  const favoriteEntries = storedFavorites.flatMap((favorite) => {
    const favoriteSection = allowedNav.find((candidate) => candidate.items.some((item) => item.view === favorite));
    const favoriteItem = favoriteSection?.items.find((candidate) => candidate.view === favorite);
    return favoriteItem ? [{ item: favoriteItem, group: favoriteSection?.group }] : [];
  });
  const favoriteViews = favoriteEntries.map((entry) => entry.item.view);
  const favoritesFull = favoriteViews.length >= MENU_FAVORITE_LIMIT;
  const toggleFavorite = (target: View) => {
    if (!bootstrap) return;
    const userId = bootstrap.user.id;
    const starred = favoriteViews.includes(target);
    if (!starred && favoritesFull) return;
    const nextFavorites = starred ? favoriteViews.filter((favorite) => favorite !== target) : [...favoriteViews, target];
    const loadedFavorites = bootstrap.menuFavorites ?? [];
    const saveTurn = ++favoriteTurn.current;
    setFavoriteEdit({ userId, views: nextFavorites });
    // Saves go one after another, so the server always ends on the list of the last click.
    favoriteQueue.current = favoriteQueue.current.then(async () => {
      try {
        favoriteSaved.current = { userId, views: (await saveMenuFavorites(nextFavorites)).views };
      } catch {
        // A later click is still on its way: its result decides what is shown.
        if (saveTurn !== favoriteTurn.current) return;
        setFavoriteEdit({ userId, views: favoriteSaved.current?.userId === userId ? favoriteSaved.current.views : loadedFavorites });
        setToast("Nav.favSaveFailed");
      }
    });
  };

  const clearPreferredSchedule = useCallback(() => {
    setPreferredScheduleProjectId(null);
    setPreferredScheduleTaskId(null);
  }, []);
  // Opens a project's plan, optionally on one task (a bar clicked in the portfolio timeline).
  const openProjectSchedule = useCallback(
    async (projectId: number, taskId?: number) => {
      setPreferredScheduleProjectId(projectId);
      setPreferredScheduleTaskId(taskId ?? null);
      setScheduleLinkCount((count) => count + 1);
      setProjectTab("schedule");
      if (!(await setView("projects"))) return;
      // The plan writes its own place once it opens; until then the address already names the project.
      screenLink.current = { view: "projects", path: ["plan", String(projectId), ...(taskId ? ["task", String(taskId)] : [])], params: {}, opened: {}, fromLink: true };
      if (view === "projects") window.history.pushState(null, "", window.location.pathname + window.location.search + screenHash("projects", screenLink.current.path));
      window.scrollTo({ top: 0 });
    },
    [setView, view],
  );
  // Opens a project's own page (task doc 5.2) on one of its tabs.
  const openProjectPage = useCallback(
    async (projectNo: string, tab: ProjectPageTab = "overview", how: "push" | "replace" = "push") => {
      const next = { no: projectNo, tab };
      // Opened from the list: remember how the list was, for the page's way back (backToProjectList).
      if (view === "projects" && projectTab === "portfolio") projectListReturn.current = { opened: { ...screenLink.current.params }, scrollY: window.scrollY };
      else if (projectTab !== "page") projectListReturn.current = null;
      // On Projects already: the page is a new history entry, written before the address effect can rewrite the list's.
      if (view === "projects") {
        placeScreen(projectPagePath(next), how);
        setProjectTab("page");
        setProjectPage(next);
        window.scrollTo({ top: 0 });
        return;
      }
      setProjectTab("page");
      setProjectPage(next);
      if (!(await setView("projects"))) return;
      screenLink.current = { view: "projects", path: projectPagePath(next), params: {}, opened: {}, fromLink: true };
      window.scrollTo({ top: 0 });
    },
    [setView, view, placeScreen, projectTab],
  );
  // Opens a customer issue batch on Projects > Punchlist.
  const openIssueBatch = useCallback(
    async (batchId: number) => {
      setPreferredIssueBatch((current) => ({ id: batchId, count: (current?.count ?? 0) + 1 }));
      setProjectTab("punchlist");
      if (!(await setView("projects"))) return;
      screenLink.current = { view: "projects", path: ["punchlist", String(batchId)], params: {}, opened: {}, fromLink: true };
      if (view === "projects") window.history.pushState(null, "", window.location.pathname + window.location.search + screenHash("projects", screenLink.current.path));
      window.scrollTo({ top: 0 });
    },
    [setView, view],
  );
  const openSiteVisit = useCallback(
    async (visitId: number) => {
      setPreferredSiteVisitId(visitId);
      await setView("site-visits");
      window.scrollTo({ top: 0 });
    },
    [setView],
  );
  const openEstimate = useCallback(
    async (estimateId: number) => {
      if (!bootstrap?.permissions.includes("estimate.read") || !(await setView("estimates"))) return;
      setPreferredEstimateId(estimateId);
      window.scrollTo({ top: 0 });
    },
    [bootstrap, setView],
  );
  const [startInquiryCreate, setStartInquiryCreate] = useState(false);
  const openInquiry = useCallback(
    async (id: number) => {
      if (!bootstrap?.permissions.includes("inquiry.read") || !(await setView("inquiries"))) return;
      setStartInquiryCreate(false);
      setPreferredInquiryId(id);
      window.scrollTo({ top: 0 });
    },
    [bootstrap, setView, setStartInquiryCreate],
  );
  /*
   * Project deep links carried by notification email still open the plan once.
   * Inquiry/Estimate links are persistent document addresses handled above.
   *
   * Nothing is read until the session is up. Someone opening the link from their mailbox
   * is usually signed out, and signing in leaves through loginRedirect: MSAL brings them
   * back to the URL they left from, so the fragment has to still be on it.
   */
  useEffect(() => {
    if (!bootstrap) return;
    const follow = () => {
      // "#project/<id>" and "#project/<id>/task/<taskId>" come from the project and assignment mails.
      const project = window.location.hash.match(/^#project\/(\d+)(?:\/task\/(\d+))?$/);
      if (project) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
        openProjectSchedule(Number(project[1]), project[2] ? Number(project[2]) : undefined);
        return;
      }
    };
    const timer = window.setTimeout(follow, 0);
    window.addEventListener("hashchange", follow);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", follow);
    };
  }, [bootstrap, openProjectSchedule]);

  const startInquiry = async () => {
    setStartInquiryCreate(true);
    setPreferredInquiryId(null);
    await setView("inquiries");
  };
  const toggleNavGroup = (group: string) => {
    setCollapsedNavGroups((current) => (current.includes(group) ? current.filter((value) => value !== group) : [...current, group]));
  };

  // A missing bootstrap is not a signed-out session until restoration settles.
  // TMT ID deliberately keeps this screen mounted while leaving for its provider.
  if (restoringSession) {
    return (
      <main className="session-loading" role="status" aria-live="polite" aria-busy="true">
        <BrandMark size={40} />
        <p>{t("Restoring your session…")}</p>
      </main>
    );
  }

  if (!bootstrap) {
    return (
      <LanguageContext.Provider value={languageValue}>
        <ProductionLogin
          busy={busy}
          error={authError}
          mode={SIGN_IN_MODE}
          entraConfigured={IS_ENTRA_CONFIGURED}
          apiConfigured={IS_API_CONFIGURED}
          language={language}
          onLanguageChange={setLanguage}
          onSignIn={signIn}
          unregistered={unregistered}
        />
      </LanguageContext.Provider>
    );
  }

  // The Dashboard's Approvals entry: the menu entry's name and count, for whoever sees that entry.
  const approvalEntry =
    seesApprovalInbox(bootstrap) && menuAccessAllows("approval-inbox", bootstrap.restrictedMenuViews) ? { count: approvalSummary?.total ?? null, overdue: approvalSummary?.overdue ?? 0 } : null;
  const personalDashboard = (
    <ProductionDashboard
      bootstrap={bootstrap}
      refreshBootstrap={refreshBootstrap}
      approvals={approvalEntry}
      teamTestMode={IS_TEAM_TEST_MODE}
      onNavigate={async (destination) => {
        await setView(destination);
        window.scrollTo({ top: 0 });
      }}
    />
  );
  const common = { bootstrap, notify: setToast, refreshBootstrap };
  const seesProjectCost = canViewProjectCost(bootstrap.user.roles ?? [bootstrap.user.role]);
  // "#/projects/new" for someone who may not create shows the list instead (task doc 5.4); the API refuses a create anyway.
  // The same rule as the Projects screen's Create project button and the API (project-create-access.ts).
  const heldRoles = bootstrap.user.roles ?? [bootstrap.user.role];
  const canCreateProject = mayCreateProject(bootstrap.permissions, heldRoles, bootstrap.user.department);
  // Tasks done without their permission, so their guides are offered too (guide-catalog.ts GuideDuty).
  const guideDuties: GuideDuty[] = [
    ...(bootstrap.approverOf?.purchases ? (["purchase-approver"] as const) : []),
    ...(bootstrap.approverOf?.estimates ? (["estimate-approver"] as const) : []),
    ...(mayCreateWithoutEstimate(heldRoles, bootstrap.user.department) ? (["project-without-estimate"] as const) : []),
    // Whoever sees the Approvals inbox entry is offered its guide.
    ...(seesApprovalInbox(bootstrap) ? (["approval-inbox"] as const) : []),
  ];
  const moduleProps = {
    bootstrap,
    notify: setToast,
    openProjectSchedule,
    preferredProjectId: preferredScheduleProjectId,
    preferredTaskId: preferredScheduleTaskId,
    onPreferredConsumed: clearPreferredSchedule,
    openEstimate,
    onMyWorkUrgentCountChange: setMyWorkUrgentCount,
    openIssueBatch,
  };
  /*
   * One menu entry: the link, and beside it (never inside it, so a click on the star does not navigate) the star that
   * adds it to the favourites or takes it out. The copy drawn under Favourites names its group (an entry of the
   * ungrouped top of the menu has none) and is marked
   * nav.fav.<view>, so a guide step aimed at nav.<view> still finds exactly one element.
   */
  const navRow = (item: NavItem, favorite?: { group?: string }) => {
    const label = item.view === "manual" ? employeeManualLabel(language) : t(item.label);
    const isCurrent = navView(view) === item.view;
    const menuBadge =
      item.view === "crm-opportunities"
        ? crmActionableCount
        : item.view === "approval-inbox"
          ? (approvalSummary?.total ?? 0)
          : badgeFor(item.view, bootstrap, myWorkUrgentCount + taskAcknowledgmentCount, projectAttentionCount, procurementApprovalCount);
    const starred = favoriteViews.includes(item.view);
    const starLabel = starred ? t("Nav.favRemove").replace("{menu}", label) : favoritesFull ? t("Nav.favFull") : t("Nav.favAdd").replace("{menu}", label);
    return (
      <div key={item.view} className={starred ? "nav-row starred" : "nav-row"} data-guide={!favorite && item.view === "dashboard" ? "nav.star" : undefined}>
        <a
          href={viewHash(item.view)}
          data-guide={favorite ? `nav.fav.${item.view}` : `nav.${item.view}`}
          className={isCurrent ? "nav-item active" : "nav-item"}
          aria-current={isCurrent ? "page" : undefined}
          title={item.view === "crm-opportunities" ? `${label} · ${t("CRM.Actionable")}: ${crmActionableCount}` : label}
          aria-label={label}
          onClick={async (event) => {
            if (!isPlainClick(event)) return;
            event.preventDefault();
            if (item.view === "inquiries") {
              setPreferredInquiryId(null);
              setStartInquiryCreate(false);
            }
            if (item.view === "estimates") setPreferredEstimateId(null);
            if (item.view === "site-visits") setPreferredSiteVisitId(null);
            await setView(item.view);
            window.scrollTo({ top: 0 });
          }}
        >
          <Icon name={item.icon} />
          <span>{label}</span>
          {favorite?.group ? <small className="nav-fav-group">{t(favorite.group)}</small> : null}
          {menuBadge ? <em className={ACTION_COUNT_VIEWS.has(item.view) ? "hot" : undefined}>{menuBadge}</em> : null}
        </a>
        <button type="button" className="nav-star" aria-pressed={starred} disabled={!starred && favoritesFull} aria-label={starLabel} title={starLabel} onClick={() => toggleFavorite(item.view)}>
          <Icon name="star" />
        </button>
      </div>
    );
  };
  return (
    <LanguageContext.Provider value={languageValue}>
      <div className={sidebarCollapsed ? "app sidebar-collapsed" : "app"}>
        {!sidebarCollapsed ? <button type="button" className="sidebar-mobile-backdrop" aria-label={t("Close navigation")} onClick={() => setSidebarCollapsed(true)} /> : null}
        <aside className="sidebar">
          <div className="brand">
            <BrandMark size={34} tone="dark" />
            <div>
              <strong>{PRODUCT.company}</strong>
              <span>{PRODUCT.name}</span>
            </div>
          </div>
          <nav className="nav" aria-label={t("Main navigation")}>
            <p className="nav-label">{t(WORKSPACE_LABEL)}</p>
            <div className={favoriteEntries.length ? "nav-favorites" : "nav-favorites no-favorites"} role="group" aria-label={t("Nav.favorites")} data-guide="nav.favorites">
              <p className="nav-favorites-head">
                <Icon name="star" />
                <span>{t("Nav.favorites")}</span>
                <small>
                  {favoriteEntries.length}/{MENU_FAVORITE_LIMIT}
                </small>
              </p>
              {favoriteEntries.length ? (
                favoriteEntries.map((entry) => navRow(entry.item, { group: entry.group }))
              ) : (
                <p className="nav-favorites-empty">
                  <strong>{t("Nav.favEmptyTitle")}</strong>
                  {t("Nav.favEmptyHint")}
                </p>
              )}
            </div>
            {allowedNav.map((section, sectionIndex) => {
              const activeGroup = section.items.some((item) => item.view === navView(view));
              const collapsed = Boolean(section.group && collapsedNavGroups.includes(section.group));
              return (
                <div className={activeGroup ? "nav-group active-group" : "nav-group"} key={section.group ?? `primary-${sectionIndex}`}>
                  {section.group ? (
                    <button
                      className="nav-label nav-group-toggle"
                      type="button"
                      aria-expanded={!collapsed}
                      aria-controls={`nav-group-${sectionIndex}`}
                      title={t(section.group)}
                      aria-label={t(section.group)}
                      onClick={() => toggleNavGroup(section.group!)}
                    >
                      <span>{t(section.group)}</span>
                      <small>{section.items.length}</small>
                      <Icon name="chevronDown" />
                    </button>
                  ) : null}
                  <div id={`nav-group-${sectionIndex}`} className={section.group ? "nav-group-items nav-subitems" : "nav-group-items"} hidden={collapsed}>
                    {section.items.map((item) => navRow(item))}
                  </div>
                </div>
              );
            })}
          </nav>
          <div className="sidebar-user">
            <span className="avatar sm">{initials(bootstrap.user.name)}</span>
            <div>
              <strong>{bootstrap.user.name}</strong>
              <span>
                {bootstrap.user.department} · {bootstrap.user.role}
              </span>
            </div>
            <button
              type="button"
              aria-label={t("Sign out")}
              onClick={() => {
                void signOut();
              }}
            >
              <Icon name="logout" />
            </button>
          </div>
        </aside>
        <div className="main">
          <header className="topbar">
            <button
              className="sidebar-toggle"
              type="button"
              aria-label={t(sidebarCollapsed ? "Expand navigation" : "Collapse navigation")}
              aria-expanded={!sidebarCollapsed}
              title={t(sidebarCollapsed ? "Expand navigation" : "Collapse navigation")}
              onClick={() => setSidebarCollapsed((value) => !value)}
            >
              <Icon name={sidebarCollapsed ? "chevronRight" : "chevronLeft"} />
            </button>
            <div className="production-indicator" title={`${t(IS_TEAM_TEST_MODE ? "Team Test" : "Production")} · ${t("SQL Server API")}`}>
              <span className="status-dot online" />
              <strong>{t(IS_TEAM_TEST_MODE ? "Team Test" : "Production")}</strong>
              <small>{t("SQL Server API")}</small>
            </div>
            <div className="topbar-right">
              <button
                className="btn default sm topbar-guide topbar-wide"
                type="button"
                aria-haspopup="dialog"
                title={t("Guide.openHint")}
                aria-label={t("Guide.open")}
                onClick={() => setGuideOpen(true)}
              >
                <Icon name="play" />
                <span className="label">{t("Guide.open")}</span>
              </button>
              <CopyLinkButton notify={setToast} className="btn default sm topbar-wide" />
              <button className="btn default sm topbar-wide" type="button" data-guide="topbar.report" onClick={() => setSupportCreate(true)}>
                <Icon name="inbox" />
                {supportLabel("Report a problem", language)}
              </button>
              <div className="lang-switch" role="group" aria-label={t("Language")}>
                {LANGUAGES.map((code) => (
                  <button key={code} type="button" className={language === code ? "active" : ""} aria-pressed={language === code} onClick={() => setLanguage(code)}>
                    {code}
                  </button>
                ))}
              </div>
              <div className="menu-wrap" data-menu="help">
                <button
                  className="icon-btn"
                  type="button"
                  data-guide="nav.help"
                  aria-haspopup="menu"
                  aria-expanded={helpOpen}
                  aria-label={t("Nav.help")}
                  title={t("Nav.help")}
                  onClick={() => {
                    setHelpOpen((value) => !value);
                    setUserOpen(false);
                    setNotificationOpen(false);
                  }}
                >
                  <Icon name="help" />
                </button>
                {helpOpen ? (
                  <div className="menu" role="menu" aria-label={t("Nav.help")}>
                    <button
                      type="button"
                      role="menuitem"
                      data-guide="nav.manual"
                      onClick={async () => {
                        setHelpOpen(false);
                        await setView("manual");
                      }}
                    >
                      <Icon name="book" />
                      {employeeManualLabel(language)}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setHelpOpen(false);
                        setGuideOpen(true);
                      }}
                    >
                      <Icon name="play" />
                      {t("Guide.open")}
                    </button>
                    {/* On a phone the top bar's Copy link and Report a problem buttons live here (they stay in the bar on wider screens). */}
                    <CopyLinkButton notify={setToast} className="topbar-compact-only" role="menuitem" onDone={() => setHelpOpen(false)} />
                    <button
                      type="button"
                      role="menuitem"
                      className="topbar-compact-only"
                      data-guide="topbar.report"
                      onClick={() => {
                        setHelpOpen(false);
                        setSupportCreate(true);
                      }}
                    >
                      <Icon name="inbox" />
                      {supportLabel("Report a problem", language)}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      data-guide="nav.support"
                      onClick={() => {
                        setHelpOpen(false);
                        void openSupport(null);
                      }}
                    >
                      <Icon name="inbox" />
                      {t("Report & Track Issues")}
                    </button>
                    {menuAccessAllows("downloads", bootstrap.restrictedMenuViews) ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={async () => {
                          setHelpOpen(false);
                          await setView("downloads");
                        }}
                      >
                        <Icon name="download" />
                        {t("Download Center")}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="menu-wrap notification-wrap">
                <button
                  className="icon-btn"
                  type="button"
                  aria-label={t("Notifications")}
                  aria-expanded={notificationOpen}
                  onClick={() => {
                    setNotificationOpen((value) => !value);
                    setUserOpen(false);
                    setHelpOpen(false);
                    void refreshNotifications();
                  }}
                >
                  <Icon name="bell" />
                  {unreadNotificationRows ? <b>{Math.min(99, unreadNotificationRows)}</b> : null}
                </button>
                {notificationOpen ? (
                  <div className="notification-menu" role="dialog" aria-label={t("Notifications")}>
                    <div className="notification-head">
                      <span>
                        <strong>{t("Notifications")}</strong>
                        <small>
                          {unreadNotificationRows} {t("unread notifications")}
                        </small>
                      </span>
                      <button
                        type="button"
                        disabled={!unreadNotificationRows}
                        onClick={() => {
                          void markNotificationsRead();
                        }}
                      >
                        {t("Mark all as read")}
                      </button>
                    </div>
                    <div className="notification-list">
                      {notificationRows.length ? (
                        notificationRows.map((row) => {
                          const { item } = row;
                          const text = item.entityType === "SupportTicket" ? supportRowText(row, (key) => supportLabel(key, language)) : { title: item.title, detail: item.detail };
                          return (
                            <button key={row.key} type="button" className={row.isRead ? "notification-item" : "notification-item unread"} onClick={() => openNotification(row)}>
                              <span className={`notification-icon ${item.kind === "MATERIAL_RECEIVED" ? "material" : ""}`}>
                                <Icon name={item.kind === "MATERIAL_RECEIVED" ? "package" : "bell"} />
                              </span>
                              <span>
                                <strong>{text.title}</strong>
                                <small>{text.detail}</small>
                                <time>
                                  {new Intl.DateTimeFormat(language === "TH" ? "th-TH" : language === "JP" ? "ja-JP" : "en-GB", { dateStyle: "medium", timeStyle: "short" }).format(
                                    new Date(item.createdAt),
                                  )}
                                </time>
                              </span>
                            </button>
                          );
                        })
                      ) : (
                        <div className="notification-empty">
                          <Icon name="checkCircle" />
                          <span>{t("No new notifications")}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="menu-wrap">
                <button
                  className="topbar-user"
                  type="button"
                  aria-label={`${bootstrap.user.name} · ${bootstrap.user.role} · ${bootstrap.user.department}`}
                  aria-haspopup="menu"
                  aria-expanded={userOpen}
                  onClick={() => {
                    setUserOpen((value) => !value);
                    setNotificationOpen(false);
                    setHelpOpen(false);
                  }}
                >
                  <span className="avatar sm">{initials(bootstrap.user.name)}</span>
                  <span className="topbar-user-text">
                    {bootstrap.user.name}
                    <small>
                      {bootstrap.user.role} · {bootstrap.user.department}
                    </small>
                  </span>
                  <Icon name="chevronDown" />
                </button>
                {userOpen ? (
                  <div className="menu" role="menu">
                    <button
                      type="button"
                      onClick={async () => {
                        setUserOpen(false);
                        await setView("profile");
                      }}
                    >
                      <Icon name="user" />
                      {t("My Profile")}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setUserOpen(false);
                        await setView("signature");
                      }}
                    >
                      <Icon name="edit" />
                      {t("My signature")}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setUserOpen(false);
                        await setView("manual");
                      }}
                    >
                      <Icon name="book" />
                      {employeeManualLabel(language)}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setUserOpen(false);
                        void signOut();
                      }}
                    >
                      <Icon name="logout" />
                      {t("Logout")}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </header>
          {IS_LOCAL_READ_ONLY ? (
            <div className="local-read-only-banner" role="status">
              <strong>Local read-only</strong>
              <span>Remote Team Test database · schema {CONNECTED_SCHEMA_VERSION} · changes disabled</span>
            </div>
          ) : null}
          {IS_TMT_ID_MODE && bootstrap.needsTmtIdSignIn ? (
            <div className="callout warning tmt-id-relink" role="status">
              <Icon name="alertTriangle" />
              <span>
                <strong>{t("TmtId.relinkTitle")}</strong>
                {t("TmtId.relinkBody")}
              </span>
              <button className="btn sm" type="button" onClick={() => redirectToTmtIdLogin(currentAppPath())}>
                <Icon name="user" />
                {t("TmtId.relinkAction")}
              </button>
            </div>
          ) : null}
          <ScreenLinkProvider value={screenLinkValue}>
            <main className="page" key={linkRevision}>
              {view === "dashboard" ? (
                heldRoles.some((role) => DASHBOARD_ROLES.includes(role)) ? (
                  <ExecutiveDashboard
                    bootstrap={bootstrap}
                    personal={personalDashboard}
                    approvals={approvalEntry}
                    onOpen={async (destination, id) => {
                      if (id && destination === "inquiries") openInquiry(id);
                      else if (id && destination === "estimates") openEstimate(id);
                      else if (id && destination === "projects") openProjectSchedule(id);
                      else {
                        await setView(destination);
                        window.scrollTo({ top: 0 });
                      }
                    }}
                  />
                ) : (
                  personalDashboard
                )
              ) : null}
              {view === "my-work" ? (
                // The links to Team Activity and site visit work sit in My Work's own header (2026-11-23), not a row above it.
                <ProductionMyWork
                  {...moduleProps}
                  openCrmOpportunity={openCrmOpportunity}
                  newAssignmentCount={taskAcknowledgmentCount}
                  onNewAssignmentChanged={() => setTaskInboxRevision((value) => value + 1)}
                  relatedLinks={
                    <>
                      <button className="btn ghost" type="button" onClick={async () => await setView("activity")}>
                        <Icon name="chart" />
                        {t("Team Activity")}
                      </button>
                      {bootstrap.permissions.includes("visit.read") ? (
                        <button className="btn ghost" type="button" onClick={async () => await setView("my-assignments")}>
                          <Icon name="truck" />
                          {t("งานเข้าหน้างานของฉัน")}
                        </button>
                      ) : null}
                    </>
                  }
                />
              ) : null}
              {/* CRM is built on @tomas-tc/ui for everyone (owner 2026-11-26): no V1 / V2 switch around it. */}
              {view.startsWith("crm-") && bootstrap.permissions.includes("crm.read") ? (
                <CrmScreen
                  refreshBootstrap={refreshBootstrap}
                  notify={setToast}
                  key={view}
                  bootstrap={bootstrap}
                  view={view as CrmView}
                  onViewChange={setView}
                  preferredOpportunityId={crmOpportunityId}
                  openInquiry={openInquiry}
                  openEstimate={openEstimate}
                  openProject={openProjectSchedule}
                />
              ) : null}
              {view === "inquiries" ? (
                <SalesLookScope userId={bootstrap.user.id}>
                  <ProductionInquiries
                    key={preferredInquiryId ?? (startInquiryCreate ? "create" : "list")}
                    {...common}
                    openProject={openProjectSchedule}
                    openOpportunity={openCrmOpportunity}
                    openEstimate={openEstimate}
                    openVisit={openSiteVisit}
                    startWithCreate={startInquiryCreate}
                    preferredInquiryId={preferredInquiryId}
                    onSelectInquiry={(id) => {
                      setStartInquiryCreate(false);
                      setPreferredInquiryId(id);
                    }}
                  />
                </SalesLookScope>
              ) : null}
              {view === "estimates" ? (
                <EstimateLookScope>
                  <ProductionEstimates key={preferredEstimateId ?? "estimate-list"} {...common} initialEstimateId={preferredEstimateId} onSelectEstimate={setPreferredEstimateId} />
                </EstimateLookScope>
              ) : null}
              {view === "projects" ? (
                <ProjectScope>
                  {/* Plan and Punchlist read the schedule; without schedule.read only the Overview is offered. */}
                  {/* Cost is for Leaders and above (project-cost-model.ts); the API refuses everyone else. */}
                  {projectTab === "page" && projectPage ? (
                    <ProjectPage
                      key={projectPage.no}
                      {...common}
                      projectNo={projectPage.no}
                      tab={projectPage.tab}
                      onTab={changeProjectPageTab}
                      onBack={backToProjectList}
                      seesCost={seesProjectCost && bootstrap.permissions.includes("schedule.read")}
                      onCeoSummary={(key) => openCeoSummary(key)}
                      seesPlan={bootstrap.permissions.includes("schedule.read")}
                      renderIssues={
                        bootstrap.permissions.includes("schedule.read")
                          ? (project) => (
                              <ScreenLinkIsolation>
                                <IssueBatchScreen
                                  key={project.id}
                                  {...common}
                                  project={{ id: project.id, label: `${project.number} · ${project.name}`, customer: project.customerName, closed: project.status === "Closed" }}
                                  openProjectSchedule={openProjectSchedule}
                                />
                              </ScreenLinkIsolation>
                            )
                          : undefined
                      }
                      renderPlan={(projectId) =>
                        bootstrap.permissions.includes("schedule.read") ? (
                          <ScreenLinkIsolation>
                            <ProductionProjectSchedule
                              key={`page-plan:${projectId}`}
                              {...moduleProps}
                              preferredProjectId={projectId}
                              preferredTaskId={null}
                              onPreferredConsumed={KEEP_PREFERRED}
                              lockedProject
                            />
                          </ScreenLinkIsolation>
                        ) : null
                      }
                    />
                  ) : null}
                  {projectTab === "ceo" && seesProjectCost ? (
                    <CeoSummaryScreen
                      bootstrap={bootstrap}
                      notify={setToast}
                      focus={ceoFocus}
                      onFocus={(focus) => {
                        setCeoFocus(focus);
                        placeScreen(focus ? ["ceo", focus] : ["ceo"], "replace");
                      }}
                      onOpenProject={(key) => void openProjectPage(key)}
                      onBack={() => changeProjectTab("portfolio")}
                    />
                  ) : null}
                  {projectTab === "create" && canCreateProject ? (
                    <CreateProjectModal
                      page
                      bootstrap={bootstrap}
                      refreshBootstrap={refreshBootstrap}
                      notify={setToast}
                      onClose={() => changeProjectTab("portfolio")}
                      onCreated={async (number, deliveryNote, id) => {
                        setToast(`${number} · ${t("Portfolio.created")}${deliveryNote}`);
                        await refreshBootstrap();
                        // The new project opens on its plan, to add or bring in the rows (task doc 5.4).
                        // In place of "#/projects/new", so Back does not reopen an empty form.
                        if (id) await openProjectPage(projectPageKey({ id, number }), bootstrap.permissions.includes("schedule.read") ? "plan" : "overview", "replace");
                        else changeProjectTab("portfolio");
                      }}
                    />
                  ) : null}
                  {projectTab !== "page" && !(projectTab === "create" && canCreateProject) && !(projectTab === "ceo" && seesProjectCost) && bootstrap.permissions.includes("schedule.read") ? (
                    <ProjectWorkspaceTabs
                      label={t("ProjectWorkspace.title")}
                      tabs={[
                        { id: "portfolio", label: t("ProjectWorkspace.portfolio") },
                        { id: "schedule", label: t("Projects.tabPlan") },
                        { id: "punchlist", label: t("Projects.tabPunchlist") },
                        ...(seesProjectCost ? [{ id: "cost", label: t("Projects.tabCost") }] : []),
                      ]}
                      active={projectTab === "cost" && !seesProjectCost ? "portfolio" : projectTab}
                      onChange={(value) => changeProjectTab(value as ProjectTab)}
                    />
                  ) : null}
                  {/* project-v2.css: a 12px column, as the Pegasus skin spaces its own children. */}
                  <div className="project-body">
                    {projectTab === "page" || (projectTab === "create" && canCreateProject) || (projectTab === "ceo" && seesProjectCost) ? null : projectTab === "cost" &&
                      seesProjectCost &&
                      bootstrap.permissions.includes("schedule.read") ? (
                      <ProjectCostScreen bootstrap={bootstrap} openProjectSchedule={openProjectSchedule} />
                    ) : projectTab === "portfolio" || projectTab === "cost" || projectTab === "ceo" || !bootstrap.permissions.includes("schedule.read") ? (
                      <ProductionProjects
                        {...common}
                        teamTestMode={IS_TEAM_TEST_MODE}
                        initialMode="overview"
                        onOpenTeam={allowedViews(bootstrap).includes("resources") ? () => void setView("resources") : undefined}
                        onOpenActivity={allowedViews(bootstrap).includes("activity") ? () => void setView("activity") : undefined}
                        onOpenPunchlist={bootstrap.permissions.includes("schedule.read") ? () => changeProjectTab("punchlist") : undefined}
                        onOpenIssue={bootstrap.permissions.includes("schedule.read") ? openIssueBatch : undefined}
                        openProjectSchedule={bootstrap.permissions.includes("schedule.read") ? openProjectSchedule : undefined}
                        openProjectPage={openProjectPage}
                        openCreatePage={() => changeProjectTab("create")}
                        {...(seesProjectCost ? { openCeoSummary: () => openCeoSummary() } : {})}
                      />
                    ) : projectTab === "punchlist" ? (
                      <IssueBatchScreen
                        key={`issues:${preferredIssueBatch?.count ?? 0}`}
                        {...common}
                        initialBatchId={preferredIssueBatch?.id ?? null}
                        openProjectSchedule={openProjectSchedule}
                        openProjectIssues={(id, number) => void openProjectPage(projectPageKey({ id, number }), "issues")}
                      />
                    ) : (
                      <ProductionProjectSchedule key={`plan:${scheduleLinkCount}`} {...moduleProps} />
                    )}
                  </div>
                </ProjectScope>
              ) : null}
              {view === "knowledge" ? <ProductionKnowledgeHub bootstrap={bootstrap} notify={setToast} /> : null}
              {view === "downloads" ? (
                <DownloadCenterScreen canManage={bootstrap.permissions.includes("master.read")} canManageRepositories={bootstrap.permissions.includes("repository.write")} notify={setToast} />
              ) : null}
              {view === "monitor" || view === "site-monitor" || view === "fleet" ? <MonitorScreen bootstrap={bootstrap} notify={setToast} /> : null}
              {view === "command-center" ? <CommandCenterScreen notify={setToast} /> : null}
              {view === "design-system" ? <DesignSystemScreen notify={setToast} /> : null}
              {view === "installed-base" ? (
                <InstalledBaseScreen canManage={bootstrap.permissions.includes("asset.manage")} canSeeCredentials={bootstrap.permissions.includes("credential.read")} notify={setToast} />
              ) : null}
              {view === "sales-intake" ? <ProductionSalesIntake {...common} openVisit={openSiteVisit} openInquiry={openInquiry} startInquiry={startInquiry} /> : null}
              {view === "site-visits" ? (
                <SalesLookScope userId={bootstrap.user.id}>
                  <ProductionSiteVisits key={preferredSiteVisitId ?? "site-visit-list"} {...common} initialVisitId={preferredSiteVisitId} openInquiry={openInquiry} startInquiry={startInquiry} />
                </SalesLookScope>
              ) : null}
              {view === "my-assignments" ? (
                <SalesLookScope userId={bootstrap.user.id}>
                  <ProductionMyAssignments {...common} />
                </SalesLookScope>
              ) : null}
              {view === "visit-master" ? (
                <SalesLookScope userId={bootstrap.user.id}>
                  <ProductionVisitMasterData {...common} />
                </SalesLookScope>
              ) : null}
              {view === "price" ? (
                <EstimateLookScope>
                  <ProductionPriceLibrary {...moduleProps} />
                </EstimateLookScope>
              ) : null}
              {view === "quotations" ? (
                <EstimateLookScope>
                  <ProductionSupplierQuotations {...moduleProps} />
                </EstimateLookScope>
              ) : null}
              {view === "missing" ? (
                <EstimateLookScope>
                  <ProductionWaitingSupplierPrice {...moduleProps} />
                </EstimateLookScope>
              ) : null}
              {/* Compatibility for old bookmarks; new navigation uses Projects > Timeline. */}
              {view === "project-timeline" ? (
                <ProjectScope>
                  <ProductionProjects key="project-timeline" {...common} teamTestMode={IS_TEAM_TEST_MODE} initialMode="timeline" openProjectSchedule={openProjectSchedule} />
                </ProjectScope>
              ) : null}
              {view === "resources" ? <ProductionResourcePlan {...moduleProps} refreshBootstrap={refreshBootstrap} openInquiry={openInquiry} openEstimate={openEstimate} /> : null}
              {view === "procurement" ? <ProductionProcurementDashboard {...moduleProps} /> : null}
              {view === "boms" ? <ProductionBoms {...moduleProps} /> : null}
              {view === "purchase" ? <ProductionPurchaseRequisitions {...moduleProps} /> : null}
              {view === "pos" ? <ProductionPurchaseOrders {...moduleProps} /> : null}
              {view === "inventory" ? (
                <>
                  <Tabs
                    tabs={[
                      { id: "balances", label: t("Stock Balances") },
                      { id: "operations", label: t("Adjustments & Quarantine") },
                    ]}
                    active={inventoryTab}
                    onChange={setInventoryTab}
                  />
                  <div style={{ marginTop: 14 }}>{inventoryTab === "balances" ? <ProductionInventory bootstrap={bootstrap} /> : <ProductionInventoryOperations {...moduleProps} />}</div>
                </>
              ) : null}
              {view === "receiving" ? <ProductionGoodsReceiving {...moduleProps} /> : null}
              {view === "issues" ? <ProductionMaterialIssues {...moduleProps} /> : null}
              {view === "approvals" ? <ProductionApprovals {...moduleProps} /> : null}
              {view === "approval-inbox" ? <ApprovalInbox bootstrap={bootstrap} onSummary={setApprovalSummary} /> : null}
              {view === "signing" ? <ProductionSignInbox bootstrap={bootstrap} notify={setToast} /> : null}
              {view === "documents" ? <ProductionSignedDocuments bootstrap={bootstrap} notify={setToast} initialVerifyCode={initialVerifyCode} /> : null}
              {view === "stamps" ? <ProductionCompanyStamps bootstrap={bootstrap} notify={setToast} /> : null}
              {view === "signature" ? <ProductionMySignature bootstrap={bootstrap} notify={setToast} /> : null}
              {view === "profile" ? (
                <ProductionProfile
                  bootstrap={bootstrap}
                  language={language}
                  onLanguageChange={setLanguage}
                  onOpenMyWork={async () => await setView("my-work")}
                  onOpenSignature={async () => await setView("signature")}
                />
              ) : null}
              {view === "customers" ? (
                <SalesLookScope userId={bootstrap.user.id}>
                  <ProductionMasterData
                    key={view}
                    {...common}
                    destination="customers"
                    onOpenInquiries={bootstrap.permissions.includes("inquiry.read") ? async () => await setView("inquiries") : undefined}
                  />
                </SalesLookScope>
              ) : null}
              {(["master", "suppliers", "employees", "material-master", "user-accounts"] as View[]).includes(view) ? (
                <ProductionMasterData
                  key={view}
                  {...common}
                  menuAccessOptions={view === "user-accounts" ? CONFIGURABLE_MENUS : undefined}
                  destination={view === "suppliers" ? "suppliers" : view === "employees" ? "employees" : view === "material-master" ? "inventory" : view === "user-accounts" ? "team" : "customers"}
                  onOpenInquiries={bootstrap.permissions.includes("inquiry.read") ? async () => await setView("inquiries") : undefined}
                />
              ) : null}
              {view === "reports" ? <ReportScreens {...common} onDirtyChange={onReportDirtyChange} onOpenAnalytics={async () => await setView("summary-reports")} /> : null}
              {view === "summary-reports" ? (
                <ProductionReports
                  {...moduleProps}
                  onBack={async () => {
                    await setView("reports");
                  }}
                />
              ) : null}
              {view === "activity" && bootstrap.permissions.includes("activity.read") ? (
                <TeamActivityScreen
                  openSource={async (type, id, projectId) => {
                    if (projectId) openProjectSchedule(projectId);
                    else if (type === "Inquiry") openInquiry(id);
                    else await setView("my-work");
                  }}
                />
              ) : null}
              {view === "performance" ? (
                <Performance
                  currentUser={{ ...bootstrap.user, level: "" }}
                  notify={setToast}
                  openProjectSchedule={openProjectSchedule}
                  openInquiry={openInquiry}
                  openMyWork={async () => await setView("my-work")}
                />
              ) : null}
              {view === "module-templates" ? (
                <EstimateLookScope>
                  <ProductionModuleTemplates bootstrap={bootstrap} notify={setToast} />
                </EstimateLookScope>
              ) : null}
              {view === "labor-packages" ? (
                <EstimateLookScope>
                  <LaborPackageMaster bootstrap={bootstrap} />
                </EstimateLookScope>
              ) : null}
              {view === "schedule-templates" ? <ScheduleTemplateMaster bootstrap={bootstrap} notify={setToast} /> : null}
              {view === "rates" ? <ProductionEngineeringRates {...common} /> : null}
              {view === "audit" ? <ProductionAuditLog {...moduleProps} /> : null}
              {view === "settings" ? <ProductionSettings {...moduleProps} teamTestMode={IS_TEAM_TEST_MODE} /> : null}
              {view === "manual" ? <EmployeeManualScreen /> : null}
              {view === "support" ? (
                <SupportCenter
                  externalRevision={supportRevision}
                  ticketId={supportTicketId}
                  onSelect={openSupport}
                  onCreate={() => setSupportCreate(true)}
                  notify={setToast}
                  onDirtyChange={onSupportDirtyChange}
                />
              ) : null}
            </main>
          </ScreenLinkProvider>
          <footer className="app-footer">
            © 2026 {PRODUCT.company} · {PRODUCT.name} {PRODUCT.version} · {t(IS_TEAM_TEST_MODE ? "Team Test" : "Production")}
          </footer>
        </div>
        {toast ? <Toast message={toast} onDone={() => setToast("")} /> : null}
        <GuideLayer
          view={view}
          permissions={bootstrap.permissions}
          duties={guideDuties}
          userId={bootstrap.user.id}
          open={guideOpen}
          onOpen={() => setGuideOpen(true)}
          onClose={() => setGuideOpen(false)}
          goTo={async (next) => await setView(next as View)}
        />
        {supportCreate ? (
          <SupportCreateDialog
            context={{ module: view === "manual" ? employeeManualLabel(language) : (NAV.flatMap((group) => group.items).find((item) => item.view === navView(view))?.label ?? view) }}
            onClose={() => setSupportCreate(false)}
            onCreated={() => {
              setSupportRevision((value) => value + 1);
              void refreshNotifications();
            }}
            onOpen={openSupport}
          />
        ) : null}
      </div>
    </LanguageContext.Provider>
  );
}

function ProductionLogin({ busy, error, mode, entraConfigured, apiConfigured, language, onLanguageChange, onSignIn, unregistered = null }: ProductionLoginProps) {
  const [teamTestEmail, setTeamTestEmail] = useState("");
  const [teamTestAccessCode, setTeamTestAccessCode] = useState("");
  const copy = PRODUCTION_LOGIN_COPY[mode];
  const teamTestMode = mode === "team-test";
  // TMT ID needs nothing configured in the browser: the confidential client and
  // the redirect live on the API, so only the API origin has to be trusted.
  const identityConfigured = mode === "entra" ? entraConfigured : true;
  const configured = identityConfigured && apiConfigured;
  const missing = [identityConfigured ? "" : "Microsoft Entra (Tenant ID, Client ID และ API scope)", apiConfigured ? "" : "HTTPS API origin"].filter(Boolean).join(" และ ");

  const t = (text: string) => translate(text, language);

  return (
    <div className="login">
      <aside className="login-aside">
        <div className="login-brand">
          <BrandLockup tone="dark" height={44} />
          <span>{PRODUCT.name}</span>
        </div>
        <div>
          <h2>{PRODUCT.name}</h2>
          <p className="login-strap">{t("Central workspace for the engineering team")}</p>
          <p>{t("One place for the engineering team's sales, estimates, projects, schedules, purchasing and stock, with controlled access and an audit trail.")}</p>
          <ul className="login-points">
            <li>
              <Icon name="check" />
              {t(copy.identityPoint)}
            </li>
            <li>
              <Icon name="check" />
              {t("SQL Server is the single source of record.")}
            </li>
            <li>
              <Icon name="check" />
              {t("Role-based access and safe concurrent editing.")}
            </li>
            <li>
              <Icon name="check" />
              {t("Unique document numbers with a traceable history.")}
            </li>
          </ul>
        </div>
        <div className="login-stats">
          <div>
            <strong>{copy.identityBadge}</strong>
            <span>{t("Identity")}</span>
          </div>
          <div>
            <strong>RBAC</strong>
            <span>{t("Access")}</span>
          </div>
          <div>
            <strong>SQL</strong>
            <span>{t("System of record")}</span>
          </div>
        </div>
      </aside>
      <div className="login-form-wrap">
        <form
          className="login-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (configured) void onSignIn(teamTestEmail, teamTestAccessCode);
          }}
        >
          <div className="lang-switch" role="group" aria-label={t("Language")}>
            {LANGUAGES.map((code) => (
              <button key={code} type="button" className={language === code ? "active" : ""} aria-pressed={language === code} onClick={() => onLanguageChange(code)}>
                {code}
              </button>
            ))}
          </div>
          <h1>{t(copy.heading)}</h1>
          <p>{t(copy.intro)}</p>
          {error ? (
            <div className="callout error" role="alert">
              <Icon name="alertTriangle" />
              <span>{t(error)}</span>
            </div>
          ) : null}
          {unregistered ? (
            <div className="callout" role="status">
              <Icon name="user" />
              <span>
                <strong>{t("SignIn.signedInAs").replace("{name}", unregistered.name ?? unregistered.preferredUsername)}</strong>
                <span>
                  {t("SignIn.emailToRegister")} <strong className="mono">{unregistered.signInEmail ?? unregistered.email ?? unregistered.preferredUsername}</strong>
                </span>
                <span>{t("SignIn.waitingNote")}</span>
              </span>
            </div>
          ) : null}
          {teamTestMode && apiConfigured ? (
            <>
              <label className="field">
                <span>{t("Registered email")}</span>
                <input required type="email" maxLength={256} autoComplete="email" value={teamTestEmail} onChange={(event) => setTeamTestEmail(event.target.value)} />
              </label>
              <label className="field">
                <span>{t("Personal test access code")}</span>
                <input required type="password" maxLength={256} autoComplete="current-password" value={teamTestAccessCode} onChange={(event) => setTeamTestAccessCode(event.target.value)} />
              </label>
            </>
          ) : null}
          {configured ? (
            <button className="btn primary block" type="submit" disabled={busy}>
              <Icon name="user" />
              {t(busy ? "Connecting…" : copy.submitLabel)}
            </button>
          ) : (
            <div className="callout warning" role="status">
              <Icon name="alertTriangle" />
              <span>
                {t(copy.lockedTitle)} {t("until these settings are configured:")} {missing}
              </span>
            </div>
          )}
          {/* TMT ID keeps its own sign-in session, so signing in again would return the same
            unregistered account; ending that session is the only way to pick another one. */}
          {mode === "tmt-id" && error && configured ? (
            <button className="btn default block" type="button" disabled={busy} onClick={() => redirectToTmtIdLogout()}>
              <Icon name="logout" />
              {t("Use another account")}
            </button>
          ) : null}
          <div className="login-role-hint">
            <strong>{t(copy.accessTitle)}</strong>
            {t(copy.accessBody)}
          </div>
        </form>
      </div>
    </div>
  );
}

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U"
  );
}

/** The badge counts what My Work's "Needs update" counts (lib/my-work.ts), on the business day. */
function myWorkNeedsAttention(item: MyWorkUrgencyItem) {
  return needsAttention(item, estimateBusinessDate(new Date(), process.env.NEXT_PUBLIC_BUSINESS_TIME_ZONE ?? "Asia/Bangkok"), Date.now());
}

/**
 * The number on a menu entry. Approvals (the unified inbox), My Work, Projects (the Delayed and At Risk ones), Purchase
 * approvals and CRM Opportunities count what waits on the person and show as red pills (Pegasus count pill, 2026-11-22);
 * Inquiry and Estimate Cost count every open record and stay grey.
 */
const ACTION_COUNT_VIEWS: ReadonlySet<View> = new Set<View>(["approval-inbox", "my-work", "projects", "approvals", "crm-opportunities"]);
function badgeFor(view: View, bootstrap: BootstrapData, myWorkUrgentCount = 0, projectAttentionCount = 0, procurementApprovalCount = 0) {
  if (view === "my-work") return myWorkUrgentCount;
  if (view === "inquiries") return bootstrap.counts.inquiries;
  if (view === "estimates") return bootstrap.counts.estimates;
  if (view === "projects") return projectAttentionCount;
  if (view === "approvals") return procurementApprovalCount;
  return 0;
}
