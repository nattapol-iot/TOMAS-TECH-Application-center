import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("production entry is API-backed and has no demo fallback", async () => {
  const [page, productionApp, authClient, layout] = await Promise.all([
    readFile(new URL("app/page.tsx", root), "utf8"),
    readFile(new URL("app/system/ProductionApp.tsx", root), "utf8"),
    readFile(new URL("app/system/auth-client.ts", root), "utf8"),
    readFile(new URL("app/layout.tsx", root), "utf8"),
  ]);
  assert.match(page, /ProductionApp/);
  assert.doesNotMatch(page, /system\/App["']/);
  assert.doesNotMatch(productionApp, /from ["']\.\/data["']/);
  assert.doesNotMatch(productionApp, /screens\//);
  assert.doesNotMatch(productionApp, /\/demo/);
  assert.doesNotMatch(authClient, /\/demo/);
  assert.match(authClient, /apiApplicationId/);
  assert.doesNotMatch(authClient, /startsWith\(`api:\/\/\$\{clientId/);
  assert.match(layout, /system\/product/);
  assert.doesNotMatch(layout, /system\/data/);
});

test("the in-memory demo prototype stays removed and production imports no sample stores", async () => {
  // The /demo prototype ran on a bundled sample dataset and was reachable without sign-in.
  for (const removed of [
    "app/demo/page.tsx",
    "app/system/App.tsx",
    "app/system/data.ts",
    "app/system/calc.ts",
    "app/system/matstore.ts",
    "app/system/store.ts",
    "app/system/session.ts",
    "app/system/routes.ts",
    "app/system/screens/",
  ]) {
    await assert.rejects(access(new URL(removed, root)), `${removed} must not come back`);
  }

  const productionDirectory = new URL("app/system/production/", root);
  const productionSources = [];
  async function collectProductionSources(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = new URL(entry.isDirectory() ? `${entry.name}/` : entry.name, directory);
      if (entry.isDirectory()) await collectProductionSources(path);
      else if (/\.[cm]?[jt]sx?$/.test(entry.name)) productionSources.push(path);
    }
  }
  await collectProductionSources(productionDirectory);
  for (const path of productionSources) {
    const source = await readFile(path, "utf8");
    assert.doesNotMatch(source, /(?:from\s+|import\s*\(\s*)["'][^"']*screens\//, `${path.pathname} must not import the demo screens`);
    assert.doesNotMatch(source, /(?:from\s+|import\s*\(\s*)["'][^"']*(?:data|calc|store|matstore|session)["']/, `${path.pathname} must not import demo data or in-memory stores`);
  }
});

test("production workspace exposes API-backed menus with Inquiry as the intake entry", async () => {
  const productionApp = await readFile(new URL("app/system/ProductionApp.tsx", root), "utf8");
  const navSource = productionApp.slice(productionApp.indexOf("const NAV"), productionApp.indexOf("const IS_AUTH_CONFIGURED"));
  const menuLabels = [
    "Dashboard",
    // The unified Approvals inbox beside the Dashboard (owner design 2026-11-28).
    "Nav.approvals",
    "My Work",
    "RFQ intake & estimating",
    "Estimate Cost",
    "Projects",
    "Knowledge Hub",
    "Download Center",
    "Site Monitor",
    // Fleet is a tab and Command Center is a separate route inside MonitorScreen (monitor consolidation).
    "Installed Base",
    // Every label is a dictionary key, never a literal in one language: the
    // intake and opportunity entries once carried raw Thai and showed Thai to
    // English and Japanese readers.
    // Pipeline is the board mode inside CRM Opportunities, not a menu entry of its own.
    "CRM Dashboard",
    // Customers and contacts are one directory (2026-11-27); the old Contacts link opens it on its contacts.
    "CRM Customers & Contacts",
    "CRM Opportunities",
    "CRM Activities",
    "Site Visit",
    "My Assignments",
    // Timeline is a mode in Projects; old timeline links are covered by the shell behavior tests.
    "Price Library",
    "Supplier Quotation",
    "Waiting Supplier Price",
    // Team overview replaced Resource Plan (2026-10-21) and sits under My Work; the weekly workload is a tab in it.
    "Team overview",
    // Lean procurement (2026-11-19): BOM is a tab of Purchase Requisition; orders, receiving and stock are done in Pegasus ERP.
    "Purchase Requisition",
    // Named Purchase approvals since the unified inbox took the name Approvals (2026-11-28).
    "Purchase approvals",
    // Document signing (DSN-TC-005). "My signature" is deliberately not here:
    // a specimen is a preference, reached from the user menu, because putting it
    // in the sidebar would imply the image is what authorises.
    "Operational Reports",
    "Sign Inbox",
    "Signed Documents",
    "Company Stamps",
    "Team Activity & Workload",
    "KPI & Growth",
    "Summary Reports",
    "Customers",
    "Suppliers",
    "Employees",
    "Site Visit Reference Data",
    "Master Schedule",
    // Module templates, labour packages and rates are one tabbed screen (2026-12-09); the tabs keep their own labels.
    "Templates & labor",
    "Labor Packages",
    "Engineering rates",
    "User Accounts & Permissions",
    "Audit Log",
    "System Settings",
    "Design System",
    "Employee Manual",
    "Report & Track Issues",
  ];
  for (const label of menuLabels) {
    assert.ok(navSource.includes(`label: "${label}"`) || navSource.includes(`"label":"${label}"`), label);
  }
  assert.equal((navSource.match(/(?:"label"|label)\s*:\s*["'][^"']+["']/g) ?? []).length, menuLabels.length);
  assert.doesNotMatch(navSource, /label: ["']Sales Intake["']/);
  assert.match(productionApp, /openVisit=\{openSiteVisit\}/);
  for (const banned of ["data", "calc", "store", "matstore", "session"]) {
    assert.doesNotMatch(productionApp, new RegExp(`from ["'][^"']*\\/${banned}["']`));
  }
});

test("production My Work keeps the Demo workflow on live API contracts", async () => {
  const [screen, shell, assignmentInbox, myWorkRules] = await Promise.all([
    readFile(new URL("app/system/production/PlanningPricingScreens.tsx", root), "utf8"),
    readFile(new URL("app/system/ProductionApp.tsx", root), "utf8"),
    readFile(new URL("app/system/production/ResourceTaskWorkspace.tsx", root), "utf8"),
    readFile(new URL("lib/my-work.ts", root), "utf8"),
  ]);
  for (const label of [
    "Needs update",
    "Late",
    "Blocked",
    "Due this week",
    "Awaiting the PM",
    "New Assignments",
    "My Active Work",
    "My Updates",
    "Needs your update",
    "Forecast",
    "Request more days",
    "Add Personal Task",
    "Open plan",
    "Search project, WBS or task",
    "All projects",
    "Priority first",
    "Update details",
    "No work groups match these filters",
    "Clear filters",
    "Last update",
    "quiet days",
    "estimated man-days",
    "Filter by source",
    "Inquiry / Estimate",
    "Service",
    "Personal",
    "More actions",
  ]) {
    assert.match(screen, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  assert.match(screen, /apiRequest<MyWorkItem\[]>\("\/api\/v1\/me\/work"\)/);
  assert.match(screen, /apiRequest<MyWorkUpdate\[]>\("\/api\/v1\/me\/work\/updates"\)/);
  assert.match(screen, /\/api\/v1\/schedule\/tasks\/\$\{item\.taskId\}\/updates/);
  assert.match(screen, /\/api\/v1\/schedule\/tasks\/\$\{item\.taskId\}\/day-requests/);
  assert.match(screen, /\/api\/v1\/schedule\/tasks\/\$\{item\.taskId\}\/details/);
  assert.match(screen, /\/api\/v1\/schedule\/day-requests\/\$\{request\.id\}\/answer/);
  assert.match(screen, /Review request for more days/);
  assert.match(screen, /item\.isOwnDetail/);
  assert.match(screen, /offersPersonalTask\(item\)/);
  assert.match(myWorkRules, /item\.canAddDetail && !item\.managedByResourcePlan/);
  assert.match(screen, /item\.canDeleteDetail/);
  assert.match(screen, /const scheduleGroups = useMemo/);
  assert.match(screen, /function groupScheduleWork/);
  assert.match(screen, /function groupEstimateWork/);
  assert.match(screen, /const activeWorkGroups = useMemo/);
  assert.match(screen, /sortMyWorkGroups\(groups, taskSort/);
  assert.match(screen, /personal:\$\{item\.projectId\}:\$\{workEffectiveFinish/);
  assert.match(screen, /parseMyWorkExpansion\(stored\)/);
  assert.match(myWorkRules, /left\.group\.urgency - right\.group\.urgency/);
  assert.match(screen, /tomas-tech-my-work-groups:\$\{bootstrap\.user\.id\}/);
  assert.match(screen, /expansionOwner\.current !== expansionStorageKey/);
  assert.match(screen, /window\.localStorage\.setItem\(expansionStorageKey/);
  assert.match(screen, /item\.status === "Blocked"/);
  assert.match(screen, /confirmDialog\(localizeCopy\("This task is at 0%/);
  // One-click progress sits on the card face (no Quick update fold, no Start/Finish today, no forecast modal);
  // the forecast date is entered inline once a task is late.
  assert.match(screen, /\{item\.canUpdate \? \(?\s*<ProductionWorkControls item=\{item\}/);
  assert.doesNotMatch(screen, /function ProductionForecastModal|my-task-quick-update|"Start today"|"Finish today"/);
  assert.match(screen, /const patch = percentChangePatch\(target, value, today\);\s*if \(!patch\) return;/, "tapping the current percent sends nothing");
  // One personal-task dialog; a card opens it on its own task.
  assert.doesNotMatch(screen, /function ProductionAddDetailModal/);
  assert.match(screen, /onAdd=\{\(item\) => setPersonalTaskFor\(\{ parentId: item\.taskId \}\)\}/);
  // Done stays unavailable while a task is blocked, in the dialog and in the card's quick control.
  assert.equal((screen.match(/<option value=\{"Done"\} disabled=\{target\.status === "Blocked"\}>/g) ?? []).length, 2);
  assert.match(screen, /const activeEstimateError =/);
  assert.match(screen, /<LoadError message=\{activeEstimateError\} retry=\{estimateQueue\.reload\}/);
  assert.match(screen, /const activeLoading =/);
  assert.match(screen, /estimateQueue\.reload\(\)/);
  assert.match(screen, /taskFilter === "attention"/);
  // My week opens first since 2026-11-23: the calendar that replaces planning the week in Outlook.
  assert.match(screen, /useState<MyWorkTab>\("week"\)/);
  assert.match(screen, /initialFilter="Acknowledgment"/);
  assert.match(screen, /onViewActive=\{\(\) => pickTab\("active"\)\}/);
  assert.match(screen, /taskFilter !== "blocked"/);
  assert.match(screen, /taskFilter !== "waiting"/);
  assert.match(screen, /onChanged=\{\(\) => \{\s*void load\(\);\s*onNewAssignmentChanged\?\.\(\);\s*\}\}/);
  assert.match(screen, /planManDays/);
  assert.match(screen, /actualManDays/);
  assert.match(screen, /workUserNote/, "import provenance must not be presented as the employee note");
  assert.doesNotMatch(screen, /\{needsUpdate\.map\(/, "urgent tasks must not be rendered twice");
  assert.doesNotMatch(screen, /from ["'][^"']*(?:data|calc|store|session)["']/);
  assert.match(shell, /openProjectSchedule/);
  assert.match(shell, /myWorkUrgentCount/);
  assert.match(shell, /newAssignmentCount=\{taskAcknowledgmentCount\}/);
  assert.match(shell, /allowed\.includes\("my-work"\) \? "my-work" : "dashboard"/);
  assert.match(shell, /initialVerifyCode \? "documents" : "my-work"/);
  assert.doesNotMatch(shell, /Task inbox · ตอบรับงาน|Project schedule tasks/);
  assert.match(assignmentInbox, /variant === "new-assignments"/);
  assert.match(assignmentInbox, /className=\{`new-assignment-card\$\{expanded \? " expanded" : ""\}`\}/);
  assert.match(assignmentInbox, /const newAssignmentGroups = useMemo/);
  assert.match(assignmentInbox, /query\.set\("source", sourceFilter\)/);
  assert.match(assignmentInbox, /title=\{t\(variant === "new-assignments" \? "No new assignments"/);
  assert.match(assignmentInbox, /View My Active Work/);
});

test("schedule screens follow the API's progress and Resource Plan flags", async () => {
  const screen = await readFile(new URL("app/system/production/PlanningPricingScreens.tsx", root), "utf8");
  const schedule = screen.slice(screen.indexOf("export function ProductionProjectSchedule"), screen.indexOf("function PriceAgeBadge"));
  assert.ok(schedule.length > 1000, "ProductionProjectSchedule moved");
  assert.match(schedule, /useActivitySubView\("projects-schedule"\)/);
  // Update follows canProgress (PIC, PM or Admin), with the PIC rule only as the fallback.
  assert.match(schedule, /const canProgress = canProgressScheduleRow\(task, \{/);
  const drawer = screen.slice(screen.indexOf("function PlanTaskDrawer"), screen.indexOf("function PriceAgeBadge"));
  assert.ok(drawer.length > 500, "PlanTaskDrawer moved");
  assert.match(drawer, /\{leaf && canProgress \? \(?\s*<section/);
  assert.doesNotMatch(drawer, /task\.pics\.some\(\(pic\) => pic\.id === bootstrap\.user\.id\)/, "the PIC-only rule must not bypass canProgress");
  // The server refuses plan edits and drawings on a managed row, so the screen does not offer them.
  assert.match(schedule, /const managed = Boolean\(task\.managedByResourcePlan\)/);
  assert.match(schedule, /activeSchedule\.projectStatus !== "Closed" && !managed \? \(?\s*<button/);
  // Import Drawing follows the drawing rule (assigned PIC), not canProgress: the PM/Admin may post
  // progress on a row they are not PIC of, but the server refuses them a drawing there.
  assert.match(
    schedule,
    /const canImportDrawing = canImportDrawingRow\(task, \{\s*scheduleAllowsProgress: activeSchedule\.canUpdateProgress,\s*hasSigningRequest: bootstrap\.permissions\.includes\("signing\.request"\),\s*userId: bootstrap\.user\.id,/,
  );
  // The drawer's actions wait while a save or reload runs, so they never act on a row being replaced.
  assert.match(schedule, /\{canImportDrawing \? \(?\s*<button className="btn sm default" type="button" disabled=\{saving\} onClick=\{onImportDrawing\}>/);
  assert.match(schedule, /saving=\{saving \|\| loadingSchedule\}/);
  assert.match(schedule, /onImportDrawing=\{\(\) => setDrawingTask\(\{ projectId: activeSchedule\.projectId, taskId: drawerTask\.id \}\)\}/);
  // The plan is edited on the Sheet; By member (owner request 2026-11-04) is a Gantt on the shared component, and a
  // reload keeps it on screen. Every view opens a row in the task drawer.
  assert.match(schedule, /<GanttChart\s+rows=\{memberRows\}\s+range=\{range\}/);
  assert.match(schedule, /onOpenTask=\{setDrawerTaskId\}/);
  assert.doesNotMatch(schedule.slice(schedule.indexOf("const loadSchedule"), schedule.indexOf("useEffect(")), /setSchedule\(null\);\s*if \(!selectedId\)/, "a reload must not blank the plan");
  // The project picker lists projects by number.
  assert.match(schedule, /\.sort\(byProjectNumber\)/);
  assert.doesNotMatch(schedule, /canProgress && !managed && bootstrap\.permissions\.includes\("signing\.request"\)/);
  // Day-request answers follow the API's canAnswerRequests (canPlan on an older API), in both places.
  assert.match(screen, /canAnswerRequests\?: boolean;/);
  assert.match(schedule, /const canAnswerRequests = activeSchedule \? canAnswerDayRequests\(activeSchedule, bootstrap\.permissions\.includes\("schedule\.plan"\)\) : false;/);
  assert.match(schedule, /\{canAnswerRequests && pendingDayRequests\.length \? \(?\s*<Panel/);
  assert.match(schedule, /pendingRequest && requestedTask && canAnswerRequests \? \(?\s*<button/);
  assert.doesNotMatch(schedule, /canPlan && pendingDayRequests|requestedTask && canPlan \?/);
  assert.match(schedule, /<ResourcePlanLock \/>/);
  // My Work: managed rows show the lock and offer neither a day request nor a personal task.
  assert.match(screen, /managedByResourcePlan\?: boolean;/);
  assert.match(screen, /canRequestDays\?: boolean;/);
  assert.match(screen, /canProgress\?: boolean;/);
  assert.match(screen, /\{item\.managedByResourcePlan \? \(?\s*<ResourcePlanLock \/> : null\}/);
  assert.match(screen, /items\.filter\(offersPersonalTask\)/);
  assert.match(screen, /\{offersPersonalTask\(item\) \? \(?\s*<button/);
  // The task row offers it twice (the clock beside the progress controls, More actions); the work group header no longer
  // repeats it since the lean My Work (2026-11-21).
  assert.equal((screen.match(/offersDayRequest\((?:item|focus)\) \? \(?\s*<button/g) ?? []).length, 2, "every Request more days button checks offersDayRequest");
  assert.doesNotMatch(screen, /onRequest\(focus\)/);
  assert.equal((screen.match(/!canRequestMoreDays\((?:item|focus)\)/g) ?? []).length, 2, "every Request more days button follows canRequestDays");
  // The old Resource Plan screen and its loaders live in ResourcePlanningScreen.tsx now.
  assert.doesNotMatch(screen, /function ProductionResourcePlan|function useSchedules|const leafTasks/);
});

test("New Assignments source filtering is applied before SQL pagination", async () => {
  const route = await readFile(new URL("backend-node/src/routes/resource-tasks.ts", root), "utf8");
  assert.match(route, /invalid_source/);
  assert.match(route, /\.input\("source", sql\.NVarChar\(20\), source\)/);
  assert.match(route, /@source=N'estimate'.*t\.inquiry_id IS NOT NULL/);
  assert.match(route, /@source=N'project'.*t\.project_id IS NOT NULL/);
  assert.match(route, /@source=N'service'.*t\.is_issue=1/);
});

test("My Work exposes schedule effort without changing the audited update path", async () => {
  const [nodeRoute] = await Promise.all([readFile(new URL("backend-node/src/routes/schedule.ts", root), "utf8")]);
  assert.match(nodeRoute, /planManDays: task\.planManDays,\s*actualManDays: task\.actualManDays/);
  assert.match(nodeRoute, /pendingAcknowledgmentTaskIds/);
  // My Work reads a project in one batch (schedule-service readProjectWork); the unacknowledged-task read is one of its statements.
  assert.match(await readFile(new URL("backend-node/src/schedule-service.ts", root), "utf8"), /assignee_id=@actor AND state=N'Approved' AND acknowledged_at IS NULL/);
  assert.match(nodeRoute, /!pendingAcknowledgmentTaskIds\.has\(item\.id\)/);
  assert.match(nodeRoute, /await appendUpdate\(transaction/);
  assert.match(nodeRoute, /await insertAudit\(transaction/);
});

test("production Projects table holds the open projects on one page and supports page-size selection", async () => {
  const screen = await readFile(new URL("app/system/production/CoreScreens.tsx", root), "utf8");
  const projects = screen.slice(screen.indexOf("export function ProductionProjects"), screen.indexOf("function ProjectDocumentsModal"));

  /* 50, not 10: 43 open projects over ten rows was five pages of the screen the day starts on (owner 2026-12-08). */
  assert.match(projects, /const \[pageSize, setPageSize\] = useLinkedState\("rows", 50, numberLink\)/);
  // The portfolio loads every project in scope once and pages in memory.
  assert.match(projects, /listProjectOverview\(\{ includeClosed \}\)/);
  assert.match(projects, /sorted\.slice\(\(currentPage - 1\) \* pageSize, currentPage \* pageSize\)/);
  // The list's paging is the @tomas-tc/ui Pagination with its rows-per-page choice (owner 2026-11-25).
  assert.match(projects, /perPage=\{pageSize\}/);
  assert.match(projects, /setPageSize\(value\);\s*setPage\(1\)/);
});

test("inquiry qualification persists probability and customer interest with audited concurrency", async () => {
  const [screen, client, migration, shell] = await Promise.all([
    readFile(new URL("app/system/production/InquiryScreens.tsx", root), "utf8"),
    readFile(new URL("app/system/api-client.ts", root), "utf8"),
    readFile(new URL("database/migrations/010_inquiry_qualification.sql", root), "utf8"),
    readFile(new URL("app/system/ProductionApp.tsx", root), "utf8"),
  ]);
  assert.match(migration, /project_probability tinyint NOT NULL/);
  assert.match(migration, /customer_interest_grade char\(1\) NOT NULL/);
  assert.match(migration, /CHECK \(project_probability BETWEEN 0 AND 100\)/);
  assert.match(migration, /CHECK \(customer_interest_grade IN \(''A'', ''B'', ''C'', ''D''\)\)/);
  assert.match(migration, /VALUES \(10, N'Inquiry project probability and customer interest qualification'\)/);
  assert.match(client, /updateInquiryQualification/);
  assert.match(client, /interestGrade\?: string/);
  assert.match(client, /probabilityFrom\?: number/);
  assert.match(screen, /Project Probability/);
  assert.match(screen, /Customer Interest Grade/);
  assert.match(screen, /QualificationDrawer/);
  assert.match(screen, /openEstimate\?\.\(detail\.estimate!\.id\)/);
  assert.match(screen, /openEstimate\?\.\(estimate\.id\)/);
  assert.match(shell, /initialEstimateId=\{preferredEstimateId\}/);
  assert.match(shell, /key=\{preferredEstimateId \?\? "estimate-list"\}/);
  for (const grade of ["A", "B", "C", "D"]) assert.match(screen, new RegExp(`value: "${grade}"`));
});

test("legacy unauthenticated D1 routes, bindings and site-creator hosting are absent", async () => {
  const vite = await readFile(new URL("vite.config.ts", root), "utf8");
  assert.doesNotMatch(vite, /d1_databases|r2_buckets|sites-vite-plugin|nitro/);
  for (const path of [
    ".openai/hosting.json",
    "vercel.json",
    "scripts/validate-vercel-env.mjs",
    "app/api/app-data/route.ts",
    "app/api/estimates/route.ts",
    "app/api/estimates/workflow/route.ts",
    "app/api/suppliers/route.ts",
    "drizzle.config.ts",
    "drizzle/0000_aromatic_zaran.sql",
    "examples/d1/app/api/notes/route.ts",
  ]) {
    await assert.rejects(access(new URL(path, root)));
  }
});

test("production build validates identity and HTTPS configuration", async () => {
  const [packageJson, validator] = await Promise.all([readFile(new URL("package.json", root), "utf8"), readFile(new URL("scripts/validate-production-env.mjs", root), "utf8")]);
  assert.match(packageJson, /validate-production-env\.mjs/);
  assert.match(validator, /NEXT_PUBLIC_ENTRA_TENANT_ID/);
  assert.match(validator, /NEXT_PUBLIC_ENTRA_CLIENT_ID/);
  assert.match(validator, /NEXT_PUBLIC_ENTRA_API_SCOPE/);
  assert.match(validator, /NEXT_PUBLIC_BUSINESS_TIME_ZONE/);
  assert.match(validator, /NEXT_PUBLIC_API_BASE_URL/);
  assert.match(validator, /NEXT_PUBLIC_AUTH_MODE/);
  assert.match(validator, /Team Test is forbidden/);
  assert.match(validator, /must use HTTPS/);
  assert.match(validator, /placeholder hostname/);
  assert.match(validator, /real Microsoft Entra GUID/);
});

test("team-test authentication is staging-only, secret-backed, and database-scoped", async () => {
  const [
    frontend,
    previewValidator,
    provisioning,
    installer,
    starter,
    stopper,
    addUser,
    loginGrants,
    networkOrigin,
    lanFrontendStarter,
    lanFrontendStopper,
    lanFrontendProcess,
    lanValidation,
    lanFirewallConfigurator,
    lanFirewallRemover,
  ] = await Promise.all([
    readFile(new URL("app/system/team-test-client.ts", root), "utf8"),
    readFile(new URL("scripts/validate-team-test-env.mjs", root), "utf8"),
    readFile(new URL("database/scripts/035_provision_team_test_user.sql", root), "utf8"),
    readFile(new URL("scripts/Install-TeamTestHost.ps1", root), "utf8"),
    readFile(new URL("scripts/Start-TeamTestHost.ps1", root), "utf8"),
    readFile(new URL("scripts/Stop-TeamTestHost.ps1", root), "utf8"),
    readFile(new URL("scripts/Add-TeamTestUser.ps1", root), "utf8"),
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
    readFile(new URL("app/system/network-origin.ts", root), "utf8"),
    readFile(new URL("scripts/Start-TeamTestLanFrontend.ps1", root), "utf8"),
    readFile(new URL("scripts/Stop-TeamTestLanFrontend.ps1", root), "utf8"),
    readFile(new URL("scripts/TeamTestLanFrontendProcess.ps1", root), "utf8"),
    readFile(new URL("scripts/TeamTestLanValidation.ps1", root), "utf8"),
    readFile(new URL("scripts/Configure-TeamTestLanFirewall.ps1", root), "utf8"),
    readFile(new URL("scripts/Remove-TeamTestLanFirewall.ps1", root), "utf8"),
  ]);
  assert.match(frontend, /sessionStorage/);
  assert.doesNotMatch(frontend, /process\.env\.[A-Z0-9_]*ACCESS_KEY/);
  assert.match(previewValidator, /NEXT_PUBLIC_APP_MODE.*team-test/s);
  assert.match(previewValidator, /must use HTTPS for team testing/);
  assert.match(provisioning, /ConfirmTeamTest/);
  assert.match(provisioning, /team-test:/);
  assert.match(loginGrants, /APPLICATION_ROLE/);
  assert.match(installer, /ConvertFrom-SecureString/);
  assert.match(installer, /Integrated Security/);
  assert.match(installer, /CREATE APPLICATION ROLE/);
  assert.match(installer, /RuntimeRoot must stay within/);
  assert.match(installer, /non-application-role database principal/);
  assert.match(installer, /PrivateLanAddress is not assigned to this machine/);
  assert.match(installer, /AllowPrivateLanHttp/);
  assert.match(installer, /Get-TeamTestCanonicalOrigin/);
  assert.match(lanValidation, /GetLeftPart\(\[UriPartial\]::Authority\)/);
  assert.match(lanValidation, /canonical origin without credentials, a trailing slash/);
  assert.doesNotMatch(installer, /contained database authentication/i);
  assert.match(starter, /Get-TeamTestValidatedListenerConfiguration/);
  assert.match(lanValidation, /Saved ListenUrls must contain exactly/);
  assert.match(lanValidation, /Wildcard, hostname, and extra listeners are forbidden/);
  assert.match(starter, /Test-ExactApiListeners/);
  assert.match(starter, /Test-TeamTestApiHealth/);
  assert.match(starter, /ASPNETCORE_URLS = \$listenerConfiguration\.ListenUrls/);
  assert.match(starter, /http:\/\/127\.0\.0\.1:/);
  assert.match(starter, /Database__ApplicationRolePassword/);
  assert.match(starter, /-WindowStyle Hidden/);
  assert.match(stopper, /CommandLine -notlike/);
  assert.match(stopper, /refusing to stop it/);
  assert.match(addUser, /035_provision_team_test_user\.sql/);
  assert.match(addUser, /TeamTestSigningKey/);
  assert.match(addUser, /iot-team-test-provision-/);
  assert.match(addUser, /:setvar DisplayName/);
  assert.match(addUser, /Remove-Item.*\$sqlcmdInputPath/s);
  assert.doesNotMatch(addUser, /sqlcmd[^\n]*\s-v(?:\s|`)/);
  assert.doesNotMatch(addUser, /TeamTestSigningKey\s*=\s*["'][^"']+["']/);
  assert.match(networkOrigin, /isPrivateLanIpv4Host/);
  assert.match(networkOrigin, /allowPrivateLanHttp/);
  assert.match(lanFrontendStarter, /--hostname/);
  assert.match(lanFrontendStarter, /NEXT_PUBLIC_API_BASE_URL/);
  assert.match(lanFrontendStarter, /savedStateMatches/);
  assert.match(lanFrontendStarter, /Test-TeamTestLanFrontendHealth/);
  assert.doesNotMatch(lanFrontendStarter, /0\.0\.0\.0/);
  assert.match(lanFrontendStopper, /Test-TeamTestLanFrontendCommandLine/);
  assert.match(lanFrontendStopper, /Test-TeamTestLanFrontendListener/);
  assert.match(lanFrontendStopper, /refusing to stop it/);
  assert.match(lanFrontendProcess, /RuntimeCommand/);
  assert.match(lanFrontendStarter, /run build:local/);
  assert.match(lanFrontendStarter, /'start'/);
  assert.match(lanFrontendProcess, /--hostname/);
  assert.match(lanFrontendProcess, /--port/);
  assert.match(lanFrontendProcess, /Get-NetTCPConnection/);
  assert.match(lanFrontendProcess, /OwningProcess/);
  assert.match(lanFirewallConfigurator, /Assert-Administrator/);
  assert.match(lanFirewallConfigurator, /Test-BroadProgramAllowRule/);
  assert.match(lanFirewallConfigurator, /Test-RuleCanAdmitTarget/);
  assert.match(lanFirewallConfigurator, /Get-PrivateLanSubnetCidr/);
  assert.match(lanFirewallConfigurator, /PrefixLength = \$prefixLength/);
  assert.match(lanFirewallConfigurator, /Get-NetFirewallPortFilter/);
  assert.match(lanFirewallConfigurator, /Get-NetFirewallApplicationFilter/);
  assert.match(lanFirewallConfigurator, /Get-NetFirewallAddressFilter/);
  assert.match(lanFirewallConfigurator, /Get-NetFirewallInterfaceFilter/);
  assert.match(lanFirewallConfigurator, /Existing inbound Allow firewall rules could also admit/);
  assert.match(lanFirewallConfigurator, /\$ruleName -notin \$managedRuleNames/);
  assert.match(lanFirewallConfigurator, /\$ruleName -notin \$handledBroadRuntimeRuleNames/);
  assert.match(lanFirewallConfigurator, /PolicyStoreSourceType.*Local/s);
  assert.match(lanFirewallConfigurator, /-InterfaceAlias\s+\$interfaceAlias/);
  assert.match(lanFirewallConfigurator, /-LocalAddress\s+\$lanAddress/);
  assert.match(lanFirewallConfigurator, /-RemoteAddress\s+\$remoteSubnet/);
  assert.match(lanFirewallConfigurator, /-Profile\s+\$firewallProfile/);
  assert.match(lanFirewallConfigurator, /-EdgeTraversalPolicy\s+Block/);
  assert.doesNotMatch(lanFirewallConfigurator, /-RemoteAddress\s+['"]?(?:Any|\*)/i);
  assert.match(lanFirewallRemover, /DisabledBroadRuntimeRuleNames/);
  assert.match(lanFirewallRemover, /IoTTeamCenter-TeamTest-LAN-Frontend/);
  assert.match(lanFirewallRemover, /IoTTeamCenter-TeamTest-LAN-API/);
});

test("SQL application login stays least-privileged and secret template fails closed", async () => {
  const [grants, loginTemplate] = await Promise.all([
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
    readFile(new URL("database/scripts/005_create_server_login.template.sql", root), "utf8"),
  ]);
  assert.doesNotMatch(grants, /GRANT EXECUTE ON SCHEMA::dbo/i);
  assert.doesNotMatch(grants, /GRANT SELECT ON SCHEMA::dbo/i);
  assert.match(grants, /@permission_cleanup/);
  assert.match(grants, /permission\.class IN \(0, 3\)/);
  assert.match(grants, /Application-role database\/schema permission normalization did not complete/);
  assert.match(grants, /retained a database- or schema-wide grant/);
  assert.match(grants, /GRANT EXECUTE ON OBJECT::dbo\.issue_document_number/i);
  assert.match(grants, /REVOKE EXECUTE ON OBJECT::dbo\.answer_schedule_day_request FROM \[public\]/i);
  assert.match(grants, /GRANT INSERT ON OBJECT::dbo\.estimate_revisions/i);
  assert.doesNotMatch(grants, /GRANT INSERT, UPDATE ON OBJECT::dbo\.estimate_revisions/i);
  assert.match(grants, /GRANT SELECT ON OBJECT::dbo\.estimate_revisions/i);
  assert.match(grants, /GRANT INSERT, UPDATE ON OBJECT::dbo\.manhour_lines/i);
  assert.match(grants, /GRANT INSERT, UPDATE ON OBJECT::dbo\.expense_lines/i);
  assert.match(grants, /GRANT INSERT, UPDATE ON OBJECT::dbo\.other_cost_lines/i);
  assert.doesNotMatch(grants, /GRANT [^;]*DELETE[^;]*ON OBJECT::dbo\.(?:manhour_lines|expense_lines|other_cost_lines)/i);
  assert.match(grants, /GRANT SELECT ON OBJECT::dbo\.mat_items/i);
  assert.match(grants, /GRANT INSERT, UPDATE ON OBJECT::dbo\.boms/i);
  assert.match(grants, /GRANT INSERT, UPDATE, DELETE ON OBJECT::dbo\.mat_pr_approval_steps/i);
  assert.match(grants, /GRANT INSERT ON OBJECT::dbo\.stock_txns/i);
  assert.doesNotMatch(grants, /GRANT INSERT, UPDATE ON OBJECT::dbo\.stock_txns/i);
  assert.match(grants, /GRANT INSERT ON OBJECT::dbo\.mat_audit/i);
  assert.doesNotMatch(grants, /GRANT INSERT, UPDATE ON OBJECT::dbo\.mat_audit/i);
  assert.doesNotMatch(grants, /DENY DELETE ON SCHEMA::dbo/i);
  assert.match(loginTemplate, /@password = N'<GENERATE_A_LONG_RANDOM_PASSWORD_IN_THE_SECRET_MANAGER>'/);
  assert.match(loginTemplate, /LEN\(@password\) NOT BETWEEN 24 AND 128/);
});

test("user deprovisioning is guarded by exact identity and confirmation", async () => {
  const [script, provision] = await Promise.all([
    readFile(new URL("database/scripts/040_deprovision_user.sql", root), "utf8"),
    readFile(new URL("database/scripts/030_provision_user.sql", root), "utf8"),
  ]);
  assert.match(script, /EntraObjectId/);
  assert.match(script, /ExpectedEmail/);
  assert.match(script, /ConfirmDisable/);
  assert.match(script, /@confirmation <> N'YES'/);
  assert.match(script, /COUNT_BIG\(\*\).*<> 1/s);
  assert.match(script, /TRY_CONVERT\(uniqueidentifier/);
  assert.match(provision, /TRY_CONVERT\(uniqueidentifier/);
  assert.match(provision, /canonical non-zero GUID/);
});

test("production baseline verifier checks schema, app role, and real identities", async () => {
  const verifier = await readFile(new URL("database/scripts/080_verify_production_baseline.sql", root), "utf8");
  assert.match(verifier, /schema_versions WHERE version = 25/);
  assert.match(verifier, /schema_versions WHERE version = 27/);
  assert.match(verifier, /Schema-wide EXECUTE is forbidden/);
  assert.match(verifier, /Schema-wide SELECT is forbidden/);
  assert.match(verifier, /active production administrator/);
  assert.match(verifier, /TRY_CONVERT\(uniqueidentifier, entra_object_id\)/);
  assert.match(verifier, /sys\.server_role_members/);
  assert.match(verifier, /unexpected direct server permission/);
  assert.match(verifier, /unexpected direct database permission/);
  assert.match(verifier, /authentication_type_desc/);
  assert.match(verifier, /@app_authentication_type = N'INSTANCE'/);
  assert.match(verifier, /@allowed_public_database_permissions/);
  assert.match(verifier, /unexpected database- or schema-wide grant/);
  assert.match(verifier, /owner-executed application procedure is granted to an unexpected database principal/);
  assert.match(verifier, /principal_id IN \(@app_user_id, @app_role_id, @public_role_id\)/);
  assert.match(verifier, /HAS_PERMS_BY_NAME\(N'dbo', N'SCHEMA', N'CONTROL'\)/);
  assert.match(verifier, /EXECUTE AS USER/);
  assert.match(verifier, /@app_user_type = 'A'/);
  assert.match(verifier, /application-role principals cannot be impersonated/);
  assert.match(verifier, /HAS_PERMS_BY_NAME\(N'dbo\.project_docs'/);
  assert.match(verifier, /required_material_permissions/);
  assert.match(verifier, /unexpected material-workflow write grant/);
  assert.match(verifier, /COLLATE DATABASE_DEFAULT/);
  assert.match(verifier, /trg_stock_txns_append_only/);
  assert.match(verifier, /trg_mat_audit_append_only/);
  assert.match(verifier, /Estimate line triggers do not enforce current-revision inserts, updates, and deletes/);
  assert.match(verifier, /Estimate validation is missing a required production rule/);
  assert.match(verifier, /baseline_verification/);
});

test("estimate revisions remain immutable and writes are record-scoped", async () => {
  // The labor sheet is part of the estimate screen; it lives in its own file.
  const [estimateScreen, workspaceApi, costs, workspaceWrites, immutabilityMigration, workspaceMigration, deployment, seed] = await Promise.all([
    // The general table import has its own file since the UX audit of 2026-11-28 (EstimateFlatImport.tsx).
    Promise.all(["EstimateScreens.tsx", "EstimateLaborSheet.tsx", "EstimateFlatImport.tsx"].map((file) => readFile(new URL(`app/system/production/${file}`, root), "utf8"))).then((files) =>
      files.join("\n"),
    ),
    readFile(new URL("backend-node/src/routes/estimate-workspace-read.ts", root), "utf8"),
    readFile(new URL("backend-node/src/routes/estimate-cost-write.ts", root), "utf8"),
    readFile(new URL("backend-node/src/routes/estimate-workspace-write.ts", root), "utf8"),
    readFile(new URL("database/migrations/005_revision_immutability.sql", root), "utf8"),
    readFile(new URL("database/migrations/008_estimate_workspace_integrity.sql", root), "utf8"),
    readFile(new URL("database/scripts/020_deploy_fresh_database.sql", root), "utf8"),
    readFile(new URL("database/scripts/900_optional_development_seed.sql", root), "utf8"),
  ]);
  assert.match(estimateScreen, /capabilities\.canEditCostItems/);
  assert.match(estimateScreen, /capabilities\.canEditManhour/);
  assert.match(estimateScreen, /capabilities\.canEditExpenses/);
  assert.match(estimateScreen, /capabilities\.canEditOtherCosts/);
  assert.match(estimateScreen, /const \[pageSize, setPageSize\] = useState\(50\)/);
  assert.match(estimateScreen, /<TablePageSize\s+value=\{pageSize\}/);
  // The status summary bar replaces the colour legend: its cells name the statuses and filter by them (one look since 2026-11-27).
  assert.match(estimateScreen, /<EstimateStatusSummary\s+tabs=\{ESTIMATE_STATUS_TABS\}/);
  for (const tab of ["Cost summary", "Cost Items", "Labor", "Other costs", "Assignment", "Validation", "Revision history", "Compare Revision", "Engineering Review"]) {
    assert.match(estimateScreen, new RegExp(tab.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  for (const action of [
    "New Work Package",
    "Add activity",
    "Supplier man-hour",
    "Add travel, hotel or per diem",
    "Continue to activity",
    "Search Price Library",
    "Import Excel",
    "Copy Previous Estimate",
    "Add item to this module",
    "Add module",
  ]) {
    assert.match(estimateScreen, new RegExp(action));
  }
  assert.match(estimateScreen, /loadPriceLibraryRecords/);
  assert.match(estimateScreen, /readSpreadsheet/);
  assert.match(estimateScreen, /createCostItem\(estimateId, \{ \.\.\.seed, estimateRowVersion: rowVersion \}/);
  assert.match(estimateScreen, /Price selected from live Price Library/);
  // The message says how many lines were saved, in words people use (UX audit 2026-11-28: no "SQL Server" on the entry page).
  assert.match(estimateScreen, /\$\{saved\} line\(s\) saved`/);
  // The row carries sheet-specific classes alongside this one, so match the
  // class inside the attribute rather than pinning the whole value.
  assert.match(estimateScreen, /className="[^"]*inline-draft-row/);
  assert.match(estimateScreen, /event\.key === "Enter"/);
  assert.match(estimateScreen, /saveQuickRow\(true\)/);
  assert.match(estimateScreen, /Activity created · press Enter to continue adding rows/);
  assert.match(estimateScreen, /className="cost-inline-sheet cost-sheet"/);
  assert.match(estimateScreen, /Cost item created · press Enter to continue adding rows/);
  assert.match(estimateScreen, /aria-label=\{uiText\("Item code"\)\}/);
  // Labor and travel are grouped by discipline; each discipline keeps its own travel, hotel and per diem.
  assert.match(estimateScreen, /const sectionOf = \(line: \{ discipline: EstimateDiscipline \| null \}\): SectionKey => line\.discipline \?\? "unassigned";/);
  assert.match(estimateScreen, /workspace\.expenseLines\.filter\(\(line\) => sectionOf\(line\) === section\)/);
  assert.match(estimateScreen, /setManhourSeed\(seed\)/);
  assert.match(estimateScreen, /setExpenseSeed\(seed\)/);
  assert.match(estimateScreen, /EXPENSE_SECTION_BY_TYPE\[expenseType\]/);
  assert.match(estimateScreen, /issue\.severity\.trim\(\)\.toLowerCase\(\) === "error"/);
  assert.match(estimateScreen, /Warnings do not block submitting or approving/);
  assert.doesNotMatch(estimateScreen, /priceDate:\s*""/);
  // The material form (tomas-ui since the UX audit of 2026-11-28) sends an emptied price date as no date.
  assert.match(await readFile(new URL("app/system/tomas-ui/EstimateItemDialogs.tsx", root), "utf8"), /priceDate: form\.priceDate \|\| undefined/);
  for (const warning of [
    "cost_reference_missing",
    "cost_price_stale",
    "transportation_category_missing",
    "manhour_capacity_high",
    "supplier_price_stale",
    "installation_transportation_missing",
    "installation_accommodation_missing",
  ]) {
    assert.match(workspaceApi, new RegExp(warning));
  }
  assert.match(immutabilityMigration, /trg_estimate_revisions_append_only/);
  assert.match(immutabilityMigration, /Historical cost items cannot be changed/);
  for (const trigger of ["cost_items", "manhour_lines", "expense_lines", "other_cost_lines"]) {
    assert.match(workspaceMigration, new RegExp(`trg_${trigger}_current_revision_only[\\s\\S]*AFTER INSERT, UPDATE, DELETE`));
  }
  assert.match(workspaceMigration, /i\.revision <> e\.revision/);
  assert.match(workspaceMigration, /d\.revision <> e\.revision/);
  assert.match(workspaceMigration, /engineering_manhour_required/);
  assert.match(workspaceMigration, /internal_rate_mismatch/);
  assert.match(workspaceMigration, /supplier_quote_required/);
  assert.match(workspaceMigration, /duplicate_cost_item/);
  assert.match(workspaceMigration, /invalid_cost_category/);
  assert.match(workspaceMigration, /VALUES \(8, N'Production estimate workspace integrity and validation'\)/);
  assert.doesNotMatch(workspaceMigration, /\bseverity\b/i);
  assert.match(deployment, /008_estimate_workspace_integrity\.sql/);
  assert.match(deployment, /009_inquiry_workspace\.sql/);
  assert.match(deployment, /010_inquiry_qualification\.sql/);
  assert.match(deployment, /011_employee_master\.sql/);
  assert.match(deployment, /012_supplier_price_history\.sql/);
  assert.match(deployment, /013_supplier_quotations\.sql/);
  assert.match(deployment, /014_knowledge_hub\.sql/);
  assert.match(deployment, /015_knowledge_hub_workflow_hardening\.sql/);
  assert.match(deployment, /027_report_templates\.sql/);
  assert.match(deployment, /026_performance_reviews\.sql/);
  // Migration 017 extended the list. The assertion still pins an exact count,
  // so a migration added to the runner but never applied still fails the build.
  assert.match(deployment, /version BETWEEN 1 AND 97\) <> 97/);
  assert.match(seed, /schema_versions WHERE version = 15/);

  // SQL Server rejects OUTPUT without INTO on any table with an enabled DML
  // trigger. Migration 008 puts triggers on all four estimate line tables, so
  // keep every API statement that returns an inserted row compatible with it.
  // The revision-before-clone order of create-revision is pinned in estimate-create-revision-contract.test.mjs.
  for (const source of [costs, workspaceWrites]) {
    for (const match of source.matchAll(/(?:INSERT INTO|INSERT|UPDATE)\s+dbo\.(cost_items|manhour_lines|expense_lines|other_cost_lines)\b[\s\S]*?;/gi)) {
      if (/\bOUTPUT\b/i.test(match[0])) {
        assert.match(match[0], /\bOUTPUT\b[\s\S]*?\bINTO\s+@/i, `${match[1]} OUTPUT must target a table variable`);
      }
    }
  }
});

test("administrative read models are permission-gated and audit ledgers stay immutable", async () => {
  const [grants, verifier] = await Promise.all([
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
    readFile(new URL("database/scripts/080_verify_production_baseline.sql", root), "utf8"),
  ]);
  assert.match(grants, /GRANT SELECT ON OBJECT::dbo\.audit_log/i);
  assert.match(grants, /GRANT SELECT ON OBJECT::dbo\.mat_audit/i);
  assert.match(grants, /REVOKE UPDATE, DELETE ON OBJECT::dbo\.audit_log/i);
  assert.match(grants, /REVOKE INSERT, UPDATE, DELETE ON OBJECT::dbo\.mat_audit/i);
  assert.match(verifier, /\(N'audit_log', N'SELECT'\)/i);
  assert.match(verifier, /\(N'mat_audit', N'SELECT'\)/i);
});

test("inventory decisions revalidate live quantities under database locks", async () => {
  const [migration, deployment] = await Promise.all([
    readFile(new URL("database/migrations/006_inventory_concurrency.sql", root), "utf8"),
    readFile(new URL("database/scripts/020_deploy_fresh_database.sql", root), "utf8"),
  ]);
  assert.match(migration, /ADD allow_over_receipt bit NOT NULL/);
  assert.match(migration, /schema_versions\(version, name\)[\s\S]*VALUES \(6,/);
  assert.match(deployment, /006_inventory_concurrency\.sql/);
});

test("audited supplier purchase history is read-only to the application and reusable by Estimate Cost", async () => {
  const [migration, importer, client, estimateScreen, pricingScreen, grants, verifier] = await Promise.all([
    readFile(new URL("database/migrations/012_supplier_price_history.sql", root), "utf8"),
    readFile(new URL("scripts/Import-SupplierPriceHistory.ps1", root), "utf8"),
    readFile(new URL("app/system/api-client.ts", root), "utf8"),
    readFile(new URL("app/system/production/EstimateScreens.tsx", root), "utf8"),
    readFile(new URL("app/system/production/PlanningPricingScreens.tsx", root), "utf8"),
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
    readFile(new URL("database/scripts/080_verify_production_baseline.sql", root), "utf8"),
  ]);
  assert.match(migration, /CREATE TABLE dbo\.supplier_price_history/);
  assert.match(migration, /UQ_supplier_price_history_source_key/);
  assert.match(migration, /VALUES \(12, N'Audited supplier quotation and historical purchase price ledger'\)/);
  assert.match(importer, /Expected 76 audited PR lines/);
  assert.match(importer, /304084\.29/);
  assert.match(importer, /WHERE NOT EXISTS \(SELECT 1 FROM dbo\.supplier_price_history target WHERE target\.source_key = source\.source_key\)/);
  assert.doesNotMatch(importer, /INSERT INTO dbo\.(?:mat_prs|mat_pos|stock_txns)/);
  assert.match(client, /listSupplierPriceHistory/);
  assert.match(estimateScreen, /Historical Purchase/);
  assert.match(estimateScreen, /Purchase Price/);
  assert.match(pricingScreen, /loadAllSupplierPriceHistory/);
  // The Price Library and Waiting Supplier Price lists are on @tomas-tc/ui since 2026-11-28 (tomas-ui/EstimatingLibraryPages.tsx):
  // the same records, 50 to a page with the kit's pager, the table scrolling inside its card.
  const libraryKit = await readFile(new URL("app/system/tomas-ui/EstimatingLibraryPages.tsx", root), "utf8");
  assert.match(libraryKit, /record\.sourceKind === "Estimate"/);
  const priceLibraryKit = libraryKit.slice(
    libraryKit.indexOf("export function PriceLibraryView"),
    libraryKit.indexOf("/* ------------------------------------------------------------------ supplier quotations */"),
  );
  assert.match(priceLibraryKit, /const \[perPage, setPerPage\] = useState\(50\);/);
  assert.match(priceLibraryKit, /paging=\{paging\}/);
  assert.match(pricingScreen, /<KitPriceLibrary\s+records=\{records\}/);
  assert.match(grants, /GRANT SELECT ON OBJECT::dbo\.supplier_price_history/);
  assert.match(grants, /REVOKE INSERT, UPDATE, DELETE ON OBJECT::dbo\.supplier_price_history/);
  assert.match(verifier, /\(N'supplier_price_history', N'SELECT'\)/);
});

test("supplier quotations are uploaded to secure storage and listed in the standard production grid", async () => {
  const [migration, client, screen, grants, verifier] = await Promise.all([
    readFile(new URL("database/migrations/013_supplier_quotations.sql", root), "utf8"),
    readFile(new URL("app/system/api-client.ts", root), "utf8"),
    readFile(new URL("app/system/production/PlanningPricingScreens.tsx", root), "utf8"),
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
    readFile(new URL("database/scripts/080_verify_production_baseline.sql", root), "utf8"),
  ]);
  assert.match(migration, /CREATE TABLE dbo\.supplier_quotations/);
  assert.match(migration, /UQ_supplier_quotations_no/);
  assert.match(migration, /VALUES \(13, N'Supplier quotation document registry and secure attachments'\)/);
  assert.match(client, /createSupplierQuotation/);
  assert.match(client, /downloadSupplierQuotation/);
  assert.match(screen, /function SupplierQuotationUploadModal/);
  // The register is drawn on @tomas-tc/ui since 2026-11-28; the server query still pages 50 at a time.
  assert.match(screen, /paging=\{\{ page, perPage: pageSize, total: result\.total, onPage: setPage,/);
  assert.match(screen, /useState\(50\)/);
  assert.match(await readFile(new URL("app/system/tomas-ui/EstimatingLibraryPages.tsx", root), "utf8"), /export function SupplierQuotationsView/);
  assert.match(grants, /GRANT SELECT ON OBJECT::dbo\.supplier_quotations/);
  assert.match(grants, /GRANT INSERT ON OBJECT::dbo\.supplier_quotations/);
  assert.match(verifier, /\(N'supplier_quotations', N'SELECT'\), \(N'supplier_quotations', N'INSERT'\)/);
});

test("a quotation's price lines reach the Price Library or the screen says they did not", async () => {
  const [route, client, screen, styles, dictionary] = await Promise.all([
    readFile(new URL("backend-node/src/routes/supplier-quotations.ts", root), "utf8"),
    readFile(new URL("app/system/api-client.ts", root), "utf8"),
    readFile(new URL("app/system/production/PlanningPricingScreens.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
    readFile(new URL("app/system/i18n.ts", root), "utf8"),
  ]);

  // The document and the prices it carries commit together, or neither does.
  const createStart = route.indexOf('app.post("/api/v1/supplier-quotations"');
  const createEnd = route.indexOf('app.get("/api/v1/supplier-quotations/:id/content"');
  assert.ok(createStart > 0 && createEnd > createStart, "the create handler moved");
  const create = route.slice(createStart, createEnd);
  assert.match(create, /await writeQuotationLines\(transaction, Number\(row\.id\), lines, actor\.id\);/);
  assert.ok(create.indexOf("parseLineArray(payload)") < create.indexOf("writeStoredFile("), "lines must be validated before the file is written, or a rejected payload leaves an orphan file");
  assert.match(client, /body\.set\("lines", JSON\.stringify\(input\.lines\)\)/);
  assert.match(screen, /onCreated\(created\.quotationNumber, created\.lineCount\)/);
  // The old failure: the line write was fired separately and its error thrown away.
  assert.doesNotMatch(screen, /saveQuotationLines\(created\.id/);
  assert.doesNotMatch(screen, /non-blocking/);

  // A document that carries no price says so, in the register and before uploading.
  assert.match(route, /FROM dbo\.supplier_quotation_lines l WHERE l\.quotation_id=q\.id\) line_count/);
  assert.match(client, /lineCount: number;/);
  assert.match(await readFile(new URL("app/system/tomas-ui/EstimatingLibraryPages.tsx", root), "utf8"), /tri\("ยังไม่มีบรรทัดราคา", "No price line", "価格行なし"\)/);
  assert.match(screen, /ยังไม่มีรายการราคา/);

  // Lines stay correctable after the upload, and a failed load never saves as "none".
  assert.match(screen, /void listQuotationLines\(record\.id\)/);
  assert.match(screen, /if \(linesLoaded\) await saveQuotationLines\(record\.id, lines\);/);

  // The Price Library offers the add path itself rather than sending people elsewhere.
  const priceLibrary = screen.slice(screen.indexOf("export function ProductionPriceLibrary"), screen.indexOf("const supplierQuotationCurrency"));
  assert.match(priceLibrary, /<SupplierQuotationUploadModal/);
  assert.match(priceLibrary, /onAddPrice=\{\(\) => setShowLink\(true\)\}/);
  assert.match(await readFile(new URL("app/system/tomas-ui/EstimatingLibraryPages.tsx", root), "utf8"), /tri\("เพิ่มราคา", "Add price", "価格を追加"\)/);

  assert.match(styles, /\.quotation-lines-grid \{/);
  assert.match(styles, /\.quotation-lines-empty \{/);
  // A JSON body carries real numbers; positiveLong only reads path and query strings.
  assert.doesNotMatch(route, /positiveLong\(body\./);
  for (const key of ["Price lines", "Add line", "Add the first price line", "Lines total", "No price line", "Currency", "Add price"]) {
    assert.match(dictionary, new RegExp(`"?${key}"?: \\{\\s*"?th"?:`), `${key} has no dictionary entry`);
  }
});

test("the Item type-ahead searches the same price feeds the Price Library shows", async () => {
  /*
   * The Price Library is assembled from three feeds. The type-ahead read only two of
   * them, so a price entered through a supplier quotation appeared in the library and
   * never in the Item box — the two surfaces disagreed about what the company knows.
   */
  const [lookup, library, lib, writeRoute, fields] = await Promise.all([
    readFile(new URL("backend-node/src/routes/estimate-cost-lookup.ts", root), "utf8"),
    readFile(new URL("app/system/production/PlanningPricingScreens.tsx", root), "utf8"),
    readFile(new URL("lib/cost-item-lookup.ts", root), "utf8"),
    readFile(new URL("backend-node/src/routes/estimate-cost-write.ts", root), "utf8"),
    readFile(new URL("app/system/production/CostItemFields.tsx", root), "utf8"),
  ]);

  // Anchored on the FROM clause: a table named only in a comment is not a feed.
  for (const feed of ["cost_items", "supplier_price_history", "supplier_quotation_lines"]) {
    assert.match(lookup, new RegExp(`FROM dbo\\.${feed}\\b`), `the Item type-ahead does not search ${feed}`);
  }
  // Estimate prices come from GET /api/v1/pricing/estimate-prices since 2026-12-09, which reads cost_items in one query.
  for (const loader of ["loadAllSupplierPriceHistory", "listAllQuotationLinesForPriceLibrary", "listEstimatePriceLines"]) {
    assert.ok(library.includes(loader), `the Price Library no longer reads ${loader}; the feeds have drifted apart`);
  }
  const pricing = await readFile(new URL("backend-node/src/routes/pricing.ts", root), "utf8");
  assert.match(pricing, /FROM dbo\.cost_items ci\s/, "the Price Library's estimate feed no longer reads cost_items");

  // A pick is useless if the API then rejects the provenance it stamped on the line.
  const mapStart = lib.indexOf("const PRICE_SOURCE_OF");
  assert.ok(mapStart > 0, "the price source map moved");
  const produced = [...lib.slice(mapStart, lib.indexOf("};", mapStart)).matchAll(/:\s*"([^"]+)"/g)].map((match) => match[1]);
  assert.ok(produced.length >= 4, "no price sources were extracted");
  const sliceList = (source, marker) => {
    const start = source.indexOf(marker);
    assert.ok(start > 0, `${marker} moved`);
    return source.slice(start, source.indexOf("];", start));
  };
  const allowed = sliceList(writeRoute, "const allowedPriceSources");
  const offered = sliceList(fields, "export const PRICE_SOURCES");
  for (const source of produced) {
    assert.ok(allowed.includes(`"${source}"`), `the cost write API rejects the price source '${source}' a pick produces`);
    assert.ok(offered.includes(`"${source}"`), `the cost item form does not offer the price source '${source}'`);
  }
});

test("an imported quotation is checked against what the company already paid", async () => {
  /*
   * Filing a document is not importing knowledge. Every line is matched against the
   * price catalogue while it is being entered, so the brand and model nobody types are
   * filled from the last purchase and a price rise is seen here rather than at approval.
   */
  const [screen, styles, dictionary] = await Promise.all([
    readFile(new URL("app/system/production/PlanningPricingScreens.tsx", root), "utf8"),
    readFile(new URL("app/globals.css", root), "utf8"),
    readFile(new URL("app/system/i18n.ts", root), "utf8"),
  ]);

  assert.match(screen, /function useCatalogueMatches/);
  assert.match(screen, /function CatalogueComparison/);
  assert.match(screen, /lookupCostItems\(\{ q: key\.slice/);
  // It hangs off the shared editor, so the upload, the reference and the edit dialogs
  // all get it without each wiring its own copy.
  assert.match(screen, /<CatalogueComparison lines=\{lines\} matches=\{matches\}/);
  // Cost lines are held in baht; a foreign-currency line has nothing comparable.
  assert.match(screen, /if \(line\.currency !== "THB"\) return \[\];/);
  // Filling must not overwrite what the supplier actually wrote.
  assert.match(screen, /itemCode: line\.itemCode\.trim\(\) \|\| row\.match\.itemCode/);
  assert.match(styles, /\.catalogue-match \{/);
  for (const key of ["Previous price", "This quotation", "Source / Reference"]) {
    assert.match(dictionary, new RegExp(`"?${key}"?: \\{\\s*"?th"?:`), `${key} has no dictionary entry`);
  }
});

test("the quotation route writes only columns supplier_quotations actually has", async () => {
  /*
   * Every backend test here mocks the SQL driver, so a statement naming a column that
   * does not exist passes them all and fails only against a real database — as
   * `updated_by` did on every save the edit dialog ever attempted. This reads the
   * table's own DDL instead and holds the route's writes to it.
   */
  const [route, base, referenceSources, thbRate] = await Promise.all([
    readFile(new URL("backend-node/src/routes/supplier-quotations.ts", root), "utf8"),
    readFile(new URL("database/migrations/013_supplier_quotations.sql", root), "utf8"),
    readFile(new URL("database/migrations/060_price_reference_sources.sql", root), "utf8"),
    readFile(new URL("database/migrations/092_supplier_quotation_thb_rate.sql", root), "utf8"),
  ]);
  const extension = referenceSources + "\n" + thbRate;

  const createStart = base.indexOf("CREATE TABLE dbo.supplier_quotations (");
  assert.ok(createStart > 0, "the supplier_quotations table declaration moved");
  const declaration = base.slice(createStart, base.indexOf("\n);", createStart));
  const columnType = "bigint|nvarchar|char|varchar|date|datetimeoffset|decimal|int|bit|rowversion";
  const declared = new Set(
    [...declaration.matchAll(new RegExp(`^\\s+(\\w+)\\s+(?:${columnType})\\b`, "gm")), ...extension.matchAll(new RegExp(`\\bADD (\\w+) (?:${columnType})\\b`, "g"))].map((match) => match[1]),
  );
  assert.ok(declared.has("quotation_no") && declared.has("source_url"), "column extraction stopped working");

  const written = new Set();
  for (const insert of route.matchAll(/INSERT INTO dbo\.supplier_quotations\(([^)]*)\)/g)) {
    for (const column of insert[1].split(",")) written.add(column.trim());
  }
  const updateStart = route.indexOf("UPDATE dbo.supplier_quotations SET");
  assert.ok(updateStart > 0, "the quotation update moved");
  const setClause = route.slice(updateStart, route.indexOf("OUTPUT", updateStart));
  for (const assignment of setClause.matchAll(/(\w+)=@/g)) written.add(assignment[1]);

  assert.ok(written.size > 10, "no written columns were found");
  for (const column of written) {
    assert.ok(declared.has(column), `supplier_quotations has no column '${column}', but the route writes it`);
  }
});

test("a price with no document cites the page it came from, and the database keeps the two apart", async () => {
  const [migration, registry, route, client, screen, deployment, dictionary] = await Promise.all([
    readFile(new URL("database/migrations/060_price_reference_sources.sql", root), "utf8"),
    readFile(new URL("backend-node/src/migration-validation.ts", root), "utf8"),
    readFile(new URL("backend-node/src/routes/supplier-quotations.ts", root), "utf8"),
    readFile(new URL("app/system/api-client.ts", root), "utf8"),
    readFile(new URL("app/system/production/PlanningPricingScreens.tsx", root), "utf8"),
    readFile(new URL("database/scripts/020_deploy_fresh_database.sql", root), "utf8"),
    readFile(new URL("app/system/i18n.ts", root), "utf8"),
  ]);

  // The kinds are separated by a constraint, not by the screen that happens to write them.
  assert.match(migration, /source_kind IN \(N'Document', N'WebReference'\)/);
  assert.match(migration, /CONSTRAINT CK_supplier_quotations_source CHECK/);
  // A document is still held to exactly the integrity it had before this migration.
  assert.match(migration, /AND LEN\(sha256\) = 64/);
  // A reference stores no file at all, rather than a document of zero bytes.
  assert.match(migration, /storage_key IS NULL AND file_name IS NULL AND content_type IS NULL/);
  // SQL Server's UNIQUE constraint admits one NULL, so the key has to be filtered.
  assert.match(migration, /CREATE UNIQUE INDEX UQ_supplier_quotations_storage\s+ON dbo\.supplier_quotations\(storage_key\) WHERE storage_key IS NOT NULL/);
  assert.match(migration, /VALUES \(60, N'Price sources that cite a link instead of a stored document'\)/);
  assert.match(registry, /version: 60, fileName: "060_price_reference_sources\.sql"/);
  assert.match(deployment, /:r database\/migrations\/060_price_reference_sources\.sql/);

  // A reference is numbered apart, has no file to hand back, and cannot displace one.
  assert.match(route, /issueDocumentNumber\(transaction, "RP", receivedDate\)/);
  assert.match(route, /no_stored_document/);
  assert.match(route, /cannot cite a URL instead/);
  assert.match(route, /if \(row\.storage_key\) await deleteStoredFile/);

  assert.match(client, /createReferencePrice/);
  assert.match(screen, /function ReferencePriceModal/);
  // The Price Library must never show a page someone read as a price a supplier sent.
  assert.match(screen, /"Web Reference" : "Supplier Quotation"/);
  assert.match(dictionary, /"Web reference": \{\s*"?th"?:/);
});

test("employee master backs assignment identities without granting login access", async () => {
  const [migration, directoryMigration, nodeEndpoints, nodeBootstrap, client, screen, grants] = await Promise.all([
    readFile(new URL("database/migrations/011_employee_master.sql", root), "utf8"),
    readFile(new URL("database/migrations/022_employee_directory_assignments.sql", root), "utf8"),
    readFile(new URL("backend-node/src/routes/master.ts", root), "utf8"),
    readFile(new URL("backend-node/src/routes/bootstrap.ts", root), "utf8"),
    readFile(new URL("app/system/api-client.ts", root), "utf8"),
    readFile(new URL("app/system/production/CoreScreens.tsx", root), "utf8"),
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
  ]);
  assert.match(migration, /CREATE TABLE dbo\.employees/);
  assert.match(migration, /user_id bigint NULL/);
  assert.match(migration, /FK_employees_user/);
  assert.match(directoryMigration, /ALTER COLUMN entra_object_id nvarchar\(64\) NULL/);
  assert.match(directoryMigration, /CREATE UNIQUE INDEX UX_users_entra_object_id[\s\S]*WHERE entra_object_id IS NOT NULL/);
  assert.match(directoryMigration, /PROCEDURE dbo\.sync_employee_directory_user/);
  assert.match(directoryMigration, /WITH EXECUTE AS OWNER/);
  assert.match(directoryMigration, /EXEC dbo\.sync_employee_directory_user @employee_id/);
  assert.match(nodeEndpoints, /syncEmployeeDirectoryUser/);
  assert.match(nodeBootstrap, /FROM dbo\.employees employee/);
  assert.match(nodeBootstrap, /INNER JOIN dbo\.users app_user ON app_user\.id = employee\.user_id/);
  assert.match(nodeBootstrap, /employee\.employee_no/);
  assert.match(client, /api\/v1\/master\/employees/);
  assert.match(screen, /function EmployeeMasterTab/);
  // In TMT ID mode adding the employee is what lets the person in, and the screen says so.
  assert.match(screen, /t\("SignIn\.employeeAccessNote"\)/);
  assert.doesNotMatch(screen, /Creating an employee does not create a login account/);
  assert.match(grants, /GRANT SELECT ON OBJECT::dbo\.employees/);
  assert.match(grants, /GRANT INSERT, UPDATE ON OBJECT::dbo\.employees/);
  assert.match(grants, /GRANT EXECUTE ON OBJECT::dbo\.sync_employee_directory_user/);
});

test("customer master editing is audited, concurrent, and narrowly permissioned", async () => {
  const [screen, ui, grants, verifier] = await Promise.all([
    readFile(new URL("app/system/production/AdminAnalyticsScreens.tsx", root), "utf8"),
    readFile(new URL("app/system/ui.tsx", root), "utf8"),
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
    readFile(new URL("database/scripts/080_verify_production_baseline.sql", root), "utf8"),
  ]);
  assert.match(screen, /title=\{customer \? "Edit customer" : "New customer"\}/);
  assert.match(screen, /method: customer \? "PUT" : "POST"/);
  assert.match(screen, /<TablePageSize\s+value=\{pageSize\}/);
  assert.match(ui, /export function TablePageSize/);
  assert.match(ui, /\[10, 25, 50, 100\]/);
  assert.match(grants, /GRANT INSERT, UPDATE ON OBJECT::dbo\.customers/);
  assert.match(verifier, /\(N'customers', N'SELECT'\), \(N'customers', N'INSERT'\), \(N'customers', N'UPDATE'\)/);
});

test("schedule day-request answers are atomic and narrowly permissioned", async () => {
  const [migration, grants, verifier, deployment] = await Promise.all([
    readFile(new URL("database/migrations/007_schedule_day_request_answers.sql", root), "utf8"),
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
    readFile(new URL("database/scripts/080_verify_production_baseline.sql", root), "utf8"),
    readFile(new URL("database/scripts/020_deploy_fresh_database.sql", root), "utf8"),
  ]);
  assert.match(migration, /PROCEDURE dbo\.answer_schedule_day_request/);
  assert.match(migration, /WITH EXECUTE AS OWNER/);
  assert.match(migration, /WITH \(UPDLOCK, HOLDLOCK\)/);
  assert.match(migration, /plan_days = plan_days \+ @request_days/);
  assert.match(migration, /answer = @answer/);
  assert.match(migration, /schema_versions\(version, name\)[\s\S]*VALUES \(7,/);
  assert.match(grants, /GRANT EXECUTE ON OBJECT::dbo\.answer_schedule_day_request/i);
  assert.doesNotMatch(grants, /GRANT UPDATE ON OBJECT::dbo\.schedule_updates/i);
  assert.match(verifier, /answer_schedule_day_request/);
  assert.match(deployment, /007_schedule_day_request_answers\.sql/);
  assert.ok(
    migration.indexOf("FROM dbo.schedule_tasks WITH (UPDLOCK, HOLDLOCK)") < migration.indexOf("FROM dbo.schedule_updates WITH (UPDLOCK, HOLDLOCK)"),
    "owner procedure must lock task before request",
  );
});

test("project documents use fail-closed NAS storage, scoped access, and append-only metadata", async () => {
  const [grants, verifier, probe, deployment, gitignore] = await Promise.all([
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
    readFile(new URL("database/scripts/080_verify_production_baseline.sql", root), "utf8"),
    readFile(new URL("scripts/Test-NasStorage.ps1", root), "utf8"),
    readFile(new URL("docs/PRODUCTION_DEPLOYMENT.md", root), "utf8"),
    readFile(new URL(".gitignore", root), "utf8"),
  ]);

  assert.match(grants, /GRANT SELECT ON OBJECT::dbo\.project_docs/i);
  assert.match(grants, /GRANT INSERT ON OBJECT::dbo\.project_docs/i);
  assert.match(grants, /REVOKE UPDATE, DELETE ON OBJECT::dbo\.project_docs/i);
  assert.match(verifier, /Project document metadata must not be updateable or deletable/i);

  assert.match(probe, /\[string\]\s+\$NasRoot/);
  assert.doesNotMatch(probe, /\[string\]\s+\$(?:Password|Credential)/i);
  assert.match(probe, /Test-NetConnection[^\r\n]+Port 445/);
  assert.match(probe, /WriteAllText/);
  assert.match(probe, /ReadAllText/);
  assert.match(probe, /Remove-Item -LiteralPath \$probePath -Force -ErrorAction Stop/);
  assert.ok(probe.indexOf("Remove-Item") < probe.indexOf("Status = 'PASS'"));
  assert.match(deployment, /does \*\*not\*\*\s+provide a malware scanner or quarantine workflow/);
  assert.match(gitignore, /^\*\*\/App_Data\/$/m);
  assert.match(gitignore, /^\/\.tmp\/$/m);
});

test("Knowledge Hub is permission-filtered, revision-safe, and included in production deployment", async () => {
  const [migration, hardening, screen, client, deployment, grants, verifier, seed] = await Promise.all([
    readFile(new URL("database/migrations/014_knowledge_hub.sql", root), "utf8"),
    readFile(new URL("database/migrations/015_knowledge_hub_workflow_hardening.sql", root), "utf8"),
    readFile(new URL("app/system/production/KnowledgeScreens.tsx", root), "utf8"),
    readFile(new URL("app/system/api-client.ts", root), "utf8"),
    readFile(new URL("database/scripts/020_deploy_fresh_database.sql", root), "utf8"),
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
    readFile(new URL("database/scripts/080_verify_production_baseline.sql", root), "utf8"),
    readFile(new URL("database/scripts/910_knowledge_hub_seed.sql", root), "utf8"),
  ]);
  assert.match(migration, /UX_knowledge_document_versions_one_published/);
  assert.match(migration, /trg_knowledge_document_versions_immutable/);
  assert.match(migration, /trg_knowledge_audit_events_append_only/);
  assert.match(migration, /UPDLOCK, HOLDLOCK/);
  assert.match(migration, /knowledge\.manage_permissions/);
  assert.match(hardening, /Approved.*Published/s);
  assert.match(hardening, /extracted_text/);
  assert.match(screen, /Standards Register/);
  assert.match(screen, /Presentation Library/);
  assert.match(screen, /My Acknowledgements/);
  assert.match(screen, /useState\(50\)/);
  assert.match(client, /listKnowledgeDocuments/);
  assert.match(deployment, /014_knowledge_hub\.sql/);
  assert.match(deployment, /015_knowledge_hub_workflow_hardening\.sql/);
  assert.match(deployment, /version BETWEEN 1 AND 97\) <> 97/);
  assert.match(grants, /GRANT INSERT ON OBJECT::dbo\.knowledge_audit_events/);
  assert.match(grants, /GRANT INSERT, UPDATE, DELETE ON OBJECT::dbo\.knowledge_document_approvals/);
  assert.doesNotMatch(grants, /GRANT INSERT, UPDATE ON OBJECT::dbo\.knowledge_audit_events/);
  assert.match(verifier, /issue_knowledge_document_number/);
  assert.match(verifier, /knowledge_audit_events/);
  assert.match(seed, /Migration 015/);
  assert.match(seed, /highest_number > s\.last_number/);
});

test("Node backend keeps the per-route document upload and download limits", async () => {
  const [storage, inquiryAttachments, projectDocuments, app, limits] = await Promise.all([
    readFile(new URL("backend-node/src/document-storage.ts", root), "utf8"),
    readFile(new URL("backend-node/src/routes/inquiry-attachments.ts", root), "utf8"),
    readFile(new URL("backend-node/src/routes/project-documents.ts", root), "utf8"),
    readFile(new URL("backend-node/src/app.ts", root), "utf8"),
    readFile(new URL("backend-node/src/rate-limits.ts", root), "utf8"),
  ]);

  // The C#-to-Node cutover kept the global 300/minute ceiling but dropped the
  // two narrower policies. These routes move whole files across the NAS link
  // and each download re-hashes the file to verify it, so the global ceiling is
  // far too generous for them. The ceiling is per signed-in person: it runs as a
  // preHandler, after authentication has set the identity it is keyed on.
  assert.match(limits, /PER_PERSON_REQUESTS_PER_MINUTE = 300;/);
  assert.match(limits, /request\.identity \? PER_PERSON_REQUESTS_PER_MINUTE : UNIDENTIFIED_REQUESTS_PER_MINUTE/);
  assert.match(app, /hook: "preHandler",\s+max: requestAllowance/);
  assert.match(storage, /DOCUMENT_UPLOAD_RATE_LIMIT = \{ max: 6, timeWindow: "1 minute" \}/);
  assert.match(storage, /DOCUMENT_DOWNLOAD_RATE_LIMIT = \{ max: 12, timeWindow: "1 minute" \}/);

  for (const [name, source] of [
    ["inquiry-attachments", inquiryAttachments],
    ["project-documents", projectDocuments],
  ]) {
    assert.match(source, /rateLimit: DOCUMENT_UPLOAD_RATE_LIMIT/, `${name} upload must carry the upload limit`);
    assert.match(source, /rateLimit: DOCUMENT_DOWNLOAD_RATE_LIMIT/, `${name} download must carry the download limit`);
  }
});

test("document signing keeps files immutable, marks append-only, and the seal accountable", async () => {
  const [migration, grants, deployment, core, routes, master, certificate, app, screens, shell] = await Promise.all([
    readFile(new URL("database/migrations/018_document_signing.sql", root), "utf8"),
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
    readFile(new URL("database/scripts/020_deploy_fresh_database.sql", root), "utf8"),
    readFile(new URL("backend-node/src/signing-core.ts", root), "utf8"),
    readFile(new URL("backend-node/src/routes/signing.ts", root), "utf8"),
    readFile(new URL("backend-node/src/routes/signature-master.ts", root), "utf8"),
    readFile(new URL("backend-node/src/signing-certificate.ts", root), "utf8"),
    readFile(new URL("backend-node/src/app.ts", root), "utf8"),
    readFile(new URL("app/system/production/SigningScreens.tsx", root), "utf8"),
    readFile(new URL("app/system/ProductionApp.tsx", root), "utf8"),
  ]);

  assert.match(deployment, /018_document_signing\.sql/);

  // A signature points at one exact byte sequence, so the file row cannot change
  // and the marks, the output and the chain cannot be rewritten.
  for (const trigger of ["trg_document_files_immutable", "trg_signature_marks_append_only", "trg_signed_documents_append_only", "trg_sign_events_append_only"]) {
    assert.ok(migration.includes(`CREATE OR ALTER TRIGGER dbo.${trigger}`), `${trigger} must exist`);
    assert.match(migration.slice(migration.indexOf(trigger)).slice(0, 400), /INSTEAD OF UPDATE, DELETE/, `${trigger} must refuse update and delete`);
  }

  // A frozen revision points at the stored bytes instead of copying them, so two
  // revisions may legitimately share a storage key. Uniqueness belongs to
  // (document, revision) and nowhere else on this table.
  assert.match(migration, /CONSTRAINT UQ_document_files_revision UNIQUE \(document_id, revision_label\)/);
  assert.doesNotMatch(migration, /UQ_document_files_storage_hash/);

  // The worst available failure is a mark that outlives the file it was placed on.
  assert.match(routes, /UPDATE dbo\.sign_steps SET state = N'VOIDED'/);
  assert.match(routes, /REQUEST_SUPERSEDED/);
  assert.match(routes, /unsigned steps voided; signed marks stay on the superseded file/);

  // A second signature only means something if a second person made it.
  assert.match(migration, /does not allow one person to fill two steps/);
  assert.match(migration, /requires the company stamp; a signature alone does not close it/);
  assert.match(migration, /An ordered signature flow requires earlier steps to close first/);
  assert.match(migration, /complete only when every mandatory step is signed/);

  // Admin configures the system; the business signs. Enforced twice.
  assert.match(migration, /trg_stamp_authorities_exclude_admin/);
  assert.match(migration, /The Admin role cannot hold company stamp authority/);
  assert.match(master, /admin_cannot_hold_stamp/);
  const adminGrant = migration.slice(migration.indexOf("SELECT N'Admin', code FROM dbo.permissions"), migration.indexOf("SELECT N'Admin', code FROM dbo.permissions") + 200);
  assert.match(adminGrant, /N'signing\.read', N'signing\.master'/);
  assert.doesNotMatch(adminGrant, /signing\.sign/);

  // Every stamp application names the person and the grant that permitted it.
  assert.match(migration, /CK_signature_marks_stamp/);
  assert.match(core, /resolveStampAuthority/);
  assert.match(routes, /stamp_authority_missing/);
  assert.match(routes, /STAMP_APPLIED/);

  // The mark is for the reader; the chain is for the audit. This application
  // holds no password, so assurance is a fresh interactive sign-in whose
  // evidence label is written into the chain rather than assumed.
  assert.match(core, /reauthentication_required/);
  assert.match(core, /entra-auth_time/);
  assert.match(core, /holds no password/);
  assert.doesNotMatch(core, /PasswordHash|verifyPassword/);
  assert.match(routes, /const assurance = evaluateSigningAssurance\(request\);/);
  assert.match(core, /chainHash/);
  assert.match(core, /verifyChain/);
  // datetimeoffset(0) drops milliseconds, so the hashed timestamp has to be the
  // one the column will actually hold or the chain fails its own check.
  assert.match(core, /truncateToSecond/);

  // A downloadable seal or specimen is a forgery kit: no route serves either,
  // and the only image route returns the caller's own specimen.
  assert.match(master, /There is deliberately no route that takes a user id/);
  assert.match(master, /Only PNG images are accepted/);
  assert.doesNotMatch(master, /company-stamps\/:stampId\/image".*get/i);

  // Signing is not approving, and the estimate is deliberately not signable.
  assert.match(migration, /Signing is not approving/);
  const classes = core.slice(core.indexOf("DOCUMENT_CLASSES = ["), core.indexOf("DOCUMENT_CLASSES = [") + 200);
  assert.doesNotMatch(classes, /"ESTIMATE"/);

  // The application role can append to the ledgers but never rewrite them.
  for (const table of ["document_files", "signature_marks", "signed_documents", "sign_events"]) {
    assert.ok(grants.includes(`GRANT INSERT ON OBJECT::dbo.${table} TO [iot_team_app_role];`), `${table} must be append-only for the application role`);
    assert.ok(!grants.includes(`GRANT INSERT, UPDATE ON OBJECT::dbo.${table} TO`), `${table} must not receive UPDATE`);
    assert.ok(!grants.includes(`GRANT DELETE ON OBJECT::dbo.${table} TO`), `${table} must not receive DELETE`);
  }

  // SQL Server refuses OUTPUT without INTO on a table carrying a trigger, and
  // four of these tables carry one.
  for (const source of [routes, master]) {
    for (const match of source.matchAll(/INSERT INTO dbo\.(document_files|sign_requests|signature_specimens|stamp_authorities)[\s\S]{0,400}?OUTPUT inserted\.id( INTO)?/g)) {
      assert.ok(match[2], `${match[1]} insert must capture OUTPUT INTO a table variable`);
    }
  }

  // Wiring and the surfaces the feature needs to exist at all.
  assert.match(app, /registerSigningRoutes/);
  assert.match(app, /registerSignatureMasterRoutes/);
  assert.match(shell, /ProductionSignInbox/);
  assert.match(shell, /ProductionSignedDocuments/);
  assert.match(shell, /ProductionCompanyStamps/);
  assert.match(shell, /ProductionMySignature/);
  assert.match(screens, /prepareSigningSession/);
  assert.match(screens, /attachPaperSignature/);
  assert.match(screens, /Return to owner/);
  assert.doesNotMatch(screens, /from ["'][^"']*\/(?:data|calc|store|matstore|session)["']/);

  // Loading a project, its stored files, and the assigned Design task are
  // separate requests. A transient API restart must not turn an endpoint
  // failure into a fake form field or leave the user without a retry action.
  const createModal = screens.slice(screens.indexOf("export function CreateSignableDocumentModal"), screens.indexOf("function FreezeRevisionModal"));
  assert.match(createModal, /size="lg"/);
  assert.match(createModal, /className="form-grid two"/);
  for (const endpoint of ["projects", "attachments", "tasks"]) {
    assert.match(createModal, new RegExp(`${endpoint}\\.error \\? <LoadError[^>]+retry=\\{${endpoint}\\.reload\\}`));
  }
  assert.doesNotMatch(createModal, /<ActionError message=\{tasks\.error\}/);

  // The certificate states what it is and what it is not.
  assert.match(certificate, /not a certificate issued by one/);
  assert.match(certificate, /RDL-039/);
});

test("the verification code on a certificate resolves to a real, authenticated page", async () => {
  const [page, entry, routes, screens, shell] = await Promise.all([
    readFile(new URL("app/verify/page.tsx", root), "utf8"),
    readFile(new URL("app/system/VerifyEntry.tsx", root), "utf8"),
    readFile(new URL("backend-node/src/routes/signing.ts", root), "utf8"),
    readFile(new URL("app/system/production/SigningScreens.tsx", root), "utf8"),
    readFile(new URL("app/system/ProductionApp.tsx", root), "utf8"),
  ]);

  // The printed link and QR have to land somewhere that exists. The code goes in
  // the query string because that is what the page reads.
  assert.ok(routes.includes("verifyUrl: `${verifyBaseUrl}?code=${verifyCode}`"), "the certificate link must carry the code in the query string the page reads");
  assert.ok(page.includes('import("../system/VerifyEntry")'), "the verify route must load the entry component");
  assert.match(page, /ssr: false/);
  assert.match(entry, /searchParams|URLSearchParams/);

  // It renders the production workspace, so the visitor signs in first. v1 of
  // signing is internal-only (RDL-008) and external reachability is RDL-036.
  assert.match(entry, /ProductionApp/);
  assert.match(entry, /RDL-036/);
  assert.match(shell, /initialVerifyCode/);
  assert.match(screens, /initialVerifyCode/);
});

test("a signature specimen is every signed-in user own preference, by design", async () => {
  const [master, shell, migration] = await Promise.all([
    readFile(new URL("backend-node/src/routes/signature-master.ts", root), "utf8"),
    readFile(new URL("app/system/ProductionApp.tsx", root), "utf8"),
    readFile(new URL("database/migrations/018_document_signing.sql", root), "utf8"),
  ]);

  // DSN-TC-005 s8 gives every role "Maintain own signature specimen: Yes", so
  // the three /me/signature routes check authentication and nothing else. This
  // is deliberate, not an oversight: a person own signature is theirs, and
  // gating it behind a permission would imply it is an organisational asset.
  assert.match(migration, /CREATE TABLE dbo\.signature_specimens/);
  assert.match(migration, /UNIQUE \(user_id, version\)/);
  const meRoutes = master.slice(master.indexOf("/api/v1/me/signature"), master.indexOf("/api/v1/master/company-stamps"));
  assert.ok(!meRoutes.includes('demandPermission(request, "signing.'), "the specimen routes must not gain a signing permission without changing DSN-TC-005 s8");
  assert.ok(meRoutes.includes("users.required(request)"));

  // Which is why "My signature" sits in the user menu beside Permissions rather
  // than in the permission-filtered navigation.
  const navSource = shell.slice(shell.indexOf("const NAV"), shell.indexOf("const IS_AUTH_CONFIGURED"));
  assert.doesNotMatch(navSource, /My signature/);
  assert.ok(shell.includes('setView("signature")'));
});

test("Master Data Customers table defaults to 10 rows and supports page-size selection", async () => {
  const screen = await readFile(new URL("app/system/production/AdminAnalyticsScreens.tsx", root), "utf8");
  const customers = screen.slice(screen.indexOf("export function ProductionCustomers"), screen.indexOf("function LocalizedNameStack"));

  assert.match(customers, /const \[pageSize, setPageSize\] = useState\(10\)/);
  assert.match(customers, /<TablePageSize\s+value=\{pageSize\}/);
  assert.match(customers, /setPageSize\(value\);\s*setPage\(1\)/);
});

test("project members can be managed after creation, not only assigned at creation time", async () => {
  const [grants, apiClient, screens, nodeRoutes] = await Promise.all([
    readFile(new URL("database/scripts/010_application_login.sql", root), "utf8"),
    readFile(new URL("app/system/api-client.ts", root), "utf8"),
    readFile(new URL("app/system/production/CoreScreens.tsx", root), "utf8"),
    readFile(new URL("backend-node/src/routes/projects.ts", root), "utf8"),
  ]);

  // backend-node is the API this app talks to in production.
  assert.match(nodeRoutes, /app\.get\("\/api\/v1\/projects\/:id\/members"/);
  assert.match(nodeRoutes, /app\.post\("\/api\/v1\/projects\/:id\/members"/);
  assert.match(nodeRoutes, /app\.delete\("\/api\/v1\/projects\/:id\/members\/:userId"/);
  assert.match(nodeRoutes, /demandProjectScope\(database, actor, id\)/);
  assert.match(nodeRoutes, /manager_id = @user_id OR lead_engineer_id = @user_id/);
  assert.match(nodeRoutes, /core_member/);

  // dbo.project_members needs DELETE too now, not just the original INSERT from project creation.
  assert.match(grants, /GRANT INSERT, DELETE ON OBJECT::dbo\.project_members TO \[iot_team_app_role\]/);

  assert.match(apiClient, /export const listProjectMembers/);
  assert.match(apiClient, /export const addProjectMember/);
  assert.match(apiClient, /export const removeProjectMember/);

  assert.match(screens, /function ProjectMembersModal/);
  assert.match(screens, /setMembersProject\(item\)/);
  // The manager/lead engineer rows are display-only in the UI too -- no Remove button for them.
  assert.match(screens, /canWrite && !member\.isManager && !member\.isLeadEngineer/);
});

test("preparers can discard their own never-submitted report draft, and duplicate drafts are flagged before creation", async () => {
  const [routes, service, screens] = await Promise.all([
    readFile(new URL("backend-node/src/routes/unified-reports.ts", root), "utf8"),
    readFile(new URL("backend-node/src/unified-report-service.ts", root), "utf8"),
    readFile(new URL("app/system/production/ReportScreens.tsx", root), "utf8"),
  ]);

  // 'discard' is a distinct action from the approver-only 'void': the preparer can
  // use it on their own DRAFT only, with no note requirement, since nobody else has
  // ever seen an unsubmitted draft.
  assert.match(routes, /"submit", "review", "approve", "return", "revise", "void", "discard", "customer-link", "revoke-customer-link"/);
  assert.match(routes, /action === "discard"[\s\S]{0,600}r\.state !== "DRAFT" \|\| Number\(r\.prepared_by\) !== actor\.id/);
  assert.match(service, /allowedActions\.push\("edit", "discard"\)/);

  // Creating a report inserts a real DRAFT row immediately (before any body content is
  // entered) -- this endpoint lets the "new report" wizard warn about an existing one
  // of the same preparer/type/source instead of silently letting drafts pile up.
  assert.match(routes, /app\.get\("\/api\/v1\/reports\/workspace\/existing-draft"/);
  assert.match(routes, /r\.state='DRAFT' AND r\.prepared_by=@actor/);

  assert.match(screens, /\$\{BASE\}\/existing-draft\?/);
  assert.match(screens, /onOpenExisting/);
  assert.match(screens, /\["discard", "Discard draft"\]/);
});

test("Support tickets email on creation, reply, assignment, and resolved/closed -- narrower audience than the in-app notification", async () => {
  const [email, service, routes, appTs, compose] = await Promise.all([
    readFile(new URL("backend-node/src/email.ts", root), "utf8"),
    readFile(new URL("backend-node/src/support-service.ts", root), "utf8"),
    readFile(new URL("backend-node/src/routes/support.ts", root), "utf8"),
    readFile(new URL("backend-node/src/app.ts", root), "utf8"),
    readFile(new URL("docker-compose.dev.yml", root), "utf8"),
  ]);

  assert.match(email, /sendSupportTicketUpdate/);
  // Both email methods now share one Graph sendMail call so the two message shapes
  // can never drift into two different delivery/error-handling paths.
  assert.match(email, /private async sendMail\(/);

  // supportEvent's email recipient query is deliberately narrower than the in-app
  // notification insert right below it: it must NOT fall back to every user who
  // merely holds support.manage (e.g. every Admin) when a ticket is unassigned --
  // only the category's actual support_members roster. The in-app insert keeps that
  // broader fallback (it's a badge count, not an inbox).
  assert.match(service, /Promise<\{name:string;email:string\}\[\]>/);
  assert.match(service, /return recipients;/);
  const recipientsQuery = service.slice(service.indexOf("const recipients="), service.indexOf("await q.query(`INSERT dbo.notifications"));
  assert.doesNotMatch(recipientsQuery, /support\.manage/);
  const notificationsInsert = service.slice(service.indexOf("await q.query(`INSERT dbo.notifications"), service.indexOf("await insertAudit"));
  assert.match(notificationsInsert, /support\.manage/);

  assert.match(routes, /registerSupportRoutes\(app:FastifyInstance,config:AppConfig,db:Database,users:CurrentUserService,email:EmailService\)/);
  // Creating a ticket only emails on a genuine new ticket, never on an idempotent retry replay.
  assert.match(routes, /recipients:null/);
  assert.match(routes, /New ticket reported/);
  assert.match(routes, /New reply from/);
  assert.match(routes, /Assigned to a support member by/);
  // Every other status hop (Acknowledged, InProgress, WaitingForReporter, ...) stays
  // in-app-only; only the two outcomes the reporter actually asked about email them.
  assert.match(routes, /target==='Resolved'\)summary=`Ticket resolved by/);
  assert.match(routes, /target==='Closed'\)summary=`Ticket closed by/);

  assert.match(appTs, /registerSupportRoutes\(app, config, database, users, email\)/);

  // Email__* was never wired into the container at all before this -- setting it in
  // .env alone would have done nothing without this.
  assert.match(compose, /Email__Mode: \$\{Email__Mode:-Disabled\}/);
  assert.match(compose, /Email__ClientSecret: \$\{Email__ClientSecret:-\}/);
});

test("support member email notifications are configurable per member through the existing Support members UI", async () => {
  const [migration, manifest, service, routes, client, screens] = await Promise.all([
    readFile(new URL("database/migrations/052_support_email_notification.sql", root), "utf8"),
    readFile(new URL("backend-node/src/migration-validation.ts", root), "utf8"),
    readFile(new URL("backend-node/src/support-service.ts", root), "utf8"),
    readFile(new URL("backend-node/src/routes/support.ts", root), "utf8"),
    readFile(new URL("app/system/support-client.ts", root), "utf8"),
    readFile(new URL("app/system/production/SupportScreens.tsx", root), "utf8"),
  ]);

  assert.match(migration, /ALTER TABLE dbo\.support_members ADD notify_email bit NOT NULL/);
  assert.match(migration, /INSERT dbo\.schema_versions\(version,name\) VALUES\(52,/);
  // REQUIRED_SCHEMA_VERSION reads the array's *last* element, not the max version --
  // this entry has to be the literal last one or the required-version check silently
  // stays behind (see the 47/48/49/50 ordering already in this file).
  assert.match(manifest, /\{ version: 52, fileName: "052_support_email_notification\.sql"[\s\S]*?\},\s*\]\s*as const;/);

  // The email-recipient query (not the in-app one) now also requires notify_email=1 --
  // a member can be on the team (can operate/award) without being emailed about it.
  const recipientsQuery = service.slice(service.indexOf("const recipients="), service.indexOf("await q.query(`INSERT dbo.notifications"));
  assert.match(recipientsQuery, /m\.notify_email=1/);
  const notificationsInsert = service.slice(service.indexOf("await q.query(`INSERT dbo.notifications"), service.indexOf("await insertAudit"));
  assert.doesNotMatch(notificationsInsert, /notify_email/);

  assert.match(routes, /m\.notify_email/);
  assert.match(routes, /notifyEmail/);

  assert.match(client, /notify_email:boolean/);
  assert.match(screens, /Receive email notifications/);
  assert.match(screens, /m\.notify_email/);
});

test("the next-action note shows the reviewer's reason, never the archived snapshot", async () => {
  // estimate_revisions.description holds the FOR JSON PATH snapshot the workflow
  // archives with every revision, not prose. Rendering it puts the serialised
  // estimate on the Summary tab. Only `reason` carries what a person typed, and
  // only a row whose own status is "Revision Required" is a send-back — an
  // approval writes the literal "Approved" into the same column.
  const [screens, estimates] = await Promise.all([
    readFile(new URL("app/system/production/EstimateScreens.tsx", root), "utf8"),
    readFile(new URL("backend-node/src/routes/estimates.ts", root), "utf8"),
  ]);
  // The reason now heads the workspace (latestSendBack) instead of sitting in the next-action panel.
  const helperStart = screens.indexOf("function latestSendBack");
  const helper = screens.slice(helperStart, screens.indexOf("return previous", helperStart) + 120);
  assert.match(helper, /status === "Revision Required"/);
  assert.match(screens, /sentBack\.reason/);
  assert.doesNotMatch(screens, /sentBack\.description/);
  // The premise above, pinned against the writer so the two cannot drift apart.
  assert.match(estimates, /INSERT INTO dbo\.estimate_revisions\(estimate_id,revision,reason,description/);
  assert.match(estimates, /snapshotRevision\(transaction, id, current\.revision, "Approved", "Approved"/);
  assert.match(estimates, /snapshotRevision\(transaction, id, current\.revision, reason, "Revision Required"/);
});

test("the ERP sheet tab classifies and writes, and never invents a selling figure", async () => {
  // The sheet decides which heading a line sits under and how many lines are
  // written. It must never change an amount, or the file would stop reconciling
  // with the estimate it came from — and this application holds internal
  // engineering cost only, so no margin, markup or selling price exists here.
  const [sheet, screens] = await Promise.all([
    readFile(new URL("app/system/production/EstimateErpSheet.tsx", root), "utf8"),
    readFile(new URL("app/system/production/EstimateScreens.tsx", root), "utf8"),
  ]);
  assert.doesNotMatch(sheet, /markup|sellingPrice|selling price|margin|profit/i);
  // Classification writes ERP mappings; merging writes groups. Neither writes a cost line.
  assert.match(sheet, /updateEstimateErpMappings\(/);
  assert.match(sheet, /createEstimateErpGroup\(/);
  assert.doesNotMatch(sheet, /updateCostItem|createCostItem|reorderEstimate|line-order/);
  /* The file is written from the sheet's own rows, so Excel receives what the page
     shows: modules and merged lines, never the items inside them. */
  assert.match(sheet, /summary: \{ \.\.\.summary, lines: exportRows\(\) \}/);
  const exportBlock = sheet.slice(sheet.indexOf("const exportRows"), sheet.indexOf("const exportWorkbook"));
  assert.match(exportBlock, /headings\.flatMap/);
  assert.doesNotMatch(exportBlock, /foldErpGroupLines|summary\.lines\.map/);
  // Contingency has no row on the sheet and still has to reach the file, or it stops adding up.
  assert.match(exportBlock, /sourceType === "Contingency"/);
  // The ERP sheet is now the only primary summary; secondary workflows remain available.
  // Always mounted, so an unsaved classification survives a tab switch; in review it opens above the reviewer's overview.
  assert.match(screens, /const showErpSheet = onSummary && \(!inReview \|\| sheetOpen\);/);
  assert.match(screens, /hidden=\{!showErpSheet\}>\s*<EstimateErpSheetPanel/);
  assert.doesNotMatch(screens, /id: "erp"|<EstimateErpSummaryPanel/);
  // They are tabs now, visible on every estimate, rather than entries in a "More" menu.
  for (const id of ["assignment", "validation", "revision"]) assert.ok(screens.includes(`{ id: "${id}", label: copy(`), `the ${id} tab is missing from the workspace tabs`);
  // The reviewer's overview is the summary while an estimate is in review; "review" links land there.
  assert.match(screens, /onSummary && inReview \? \(?\s*<EstimateReviewSummary/);
  assert.match(screens, /const onSummary = tab === "summary" \|\| tab === "review";/);
  assert.match(sheet, /classify\(\[\.\.\.selected\], bulkCategory\)/);
  assert.match(sheet, /visibleRows\.map/);
});

test("the ERP sheet renames the lines whose wording it owns, and leaves the purchased ones alone", async () => {
  const sheet = await readFile(new URL("app/system/production/EstimateErpSheet.tsx", root), "utf8");
  // A Hardware line is the purchased item; its name belongs to whoever buys it.
  assert.match(sheet, /const nameEditable =\s*canEdit &&\s*!unsaved\.length &&\s*heading\.category !== "Hardware"/);
  // A standalone item has no module behind it to rename, so only modules and merged lines are offered.
  assert.match(sheet, /\(merged !== null \|\|\s*\(!row\.standalone/);
  /* A rename sends no quantity and no unit, so the server keeps the ones it holds
     — sending them would re-run the scaling path on a cost module. */
  const rename = sheet.slice(sheet.indexOf("const renameRow"), sheet.indexOf("const splitMerged"));
  assert.match(rename, /moduleKey: detailKey, title: next, remark: null \}\)/);
  assert.doesNotMatch(rename, /quantity: next|unit: next/);
  /* The remark belongs to the estimate, not to a line, and is written through the
     editor the estimate already uses for it rather than a second one of our own. */
  assert.match(sheet, /<EstimateModuleEditor\s+workspace={workspace}\s+moduleKey="summary"/);
  assert.doesNotMatch(sheet, /moduleKey: "summary"/);
});

test("the summary sheet shows what one Hardware set costs, on screen only", async () => {
  const sheet = await readFile(new URL("app/system/production/EstimateErpSheet.tsx", root), "utf8");
  // Owner request 2026-10-27: the amount divided by the quantity, for Hardware rows only.
  assert.match(sheet, /<th className="num cb-money-col">\s*<LocalizedText text=\{"Unit cost"\} \/>\s*<\/th>/);
  assert.match(sheet, /heading\.category === "Hardware" && rowQuantity > 0 \? \(?\s*<>\s*\{money\(row\.amount \/ rowQuantity\)\}/);
  // Every spanning row and footer counts the new column.
  assert.doesNotMatch(sheet, /colSpan=\{4\}|colSpan=\{6\}/);
  // The ERP workbook is imported into another system; its layout does not change.
  const workbook = await readFile(new URL("lib/erp-estimate-workbook.ts", root), "utf8");
  assert.doesNotMatch(workbook, /Unit cost|unitCostPerSet/);
});

test("the app and API sites compress what they send; the git site is left alone (owner 2026-11-20)", async () => {
  const caddy = await readFile(new URL("deploy/caddy/Caddyfile", root), "utf8");
  const site = (start) => caddy.slice(caddy.indexOf(start), caddy.indexOf("\n}", caddy.indexOf(start)));
  assert.match(site("{$PUBLIC_HOST}:{$TLS_FRONTEND_PORT} {"), /\n\tencode zstd gzip\r?\n/);
  assert.match(site("{$PUBLIC_HOST}:{$TLS_API_PORT} {"), /\n\tencode zstd gzip\r?\n/);
  // A git push is a full-duplex stream of an already packed body.
  assert.doesNotMatch(site("{$TMTHUB_HOST}:{$TMTHUB_PORT} {"), /encode/);
});
