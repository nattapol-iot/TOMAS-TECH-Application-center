import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript-api";

/* Project-area follow-ups: Timeline task search, the waiting-for-you inbox, inline acknowledge, the
   Inquiry work panel, document withdrawal, uncapped project pickers, the PM/Lead dropdown and CRM on
   the shared filter components. */

const require = createRequire(import.meta.url);
const modules = new Map();
function load(relative) {
  const filename = path.resolve(relative);
  if (modules.has(filename)) return modules.get(filename).exports;
  const loadedModule = { exports: {} };
  modules.set(filename, loadedModule);
  const code = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const localRequire = (specifier) => (specifier.startsWith(".") ? load(path.resolve(path.dirname(filename), `${specifier}.ts`)) : require(specifier));
  new Function("require", "module", "exports", code)(localRequire, loadedModule, loadedModule.exports);
  return loadedModule.exports;
}

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const core = read("app/system/production/CoreScreens.tsx");
const gantt = read("app/system/production/ProjectPortfolioGantt.tsx");
const client = read("app/system/project-overview-client.ts");

test("the Timeline finds tasks across projects and shows only the matches with their parents", () => {
  assert.match(client, /\/api\/v1\/schedule\/search\?q=\$\{encodeURIComponent\(query\)\}/);
  assert.match(gantt, /const result = await searchScheduleTasks\(query, includeClosed\);/);
  // At least two characters, the same floor as the API.
  assert.match(gantt, /if \(query\.length < 2\) return;/);
  // A box in the bar: Enter searches, the hint says the two-letter floor, and it waits while a search runs (owner 2026-11-27).
  assert.match(gantt, /title=\{t\("Gantt\.taskSearchHint"\)\}\s*disabled=\{searching\}/);
  // Only matching projects stay, the first EXPAND_LIMIT of them open, and a task shows when it or a child matches.
  assert.match(gantt, /const visibleRows = hits \? rows\.filter\(\(item\) => hits\.has\(item\.id\)\) : rows;/);
  assert.match(gantt, /open\(\s*rows\s*\.filter\(\(item\) => matches\.has\(item\.id\)\)\s*\.slice\(0, EXPAND_LIMIT\)/);
  assert.match(gantt, /const taskMatches = \(task: ScheduleTask, hits: Set<number>\): boolean => hits\.has\(task\.id\) \|\| task\.children\.some/);
  assert.match(gantt, /if \(projectHits && !taskMatches\(task, projectHits\)\) continue;/);
  // Nothing is dropped silently: hidden-by-filter projects, unopened projects and the API cap are all said.
  for (const key of ["Gantt.searchHidden", "Gantt.expandLimit", "Gantt.searchTruncated", "Gantt.clearSearch"]) assert.ok(gantt.includes(`"${key}"`), key);
  // The closed-projects switch reaches the search.
  assert.match(core, /<ProjectPortfolioGantt\s+key=\{overview\?\.loadedAt \?\? 0\}\s+rows=\{sorted\}\s+today=\{today\(\)\}\s+canReadSchedule=\{[^}]+\}\s+includeClosed=\{includeClosed\}/);
  const css = read("app/system/production/project-portfolio.css");
  assert.match(css, /\.portfolio-gantt-search \{/);
  assert.match(css, /\.portfolio-waiting \{/);
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,6}\b/, "tokens only");
});

test("day requests waiting for the signed-in PM or EM are listed above the portfolio", () => {
  assert.match(client, /export const listPendingDayRequests = \(\) => apiRequest<PendingDayRequest\[\]>\("\/api\/v1\/schedule\/day-requests\/pending"\)/);
  assert.match(core, /<details className="portfolio-waiting" open>/);
  assert.match(core, /onClick=\{\(\) => openProjectSchedule\(request\.projectId, request\.taskId\)\}/);
});

test("new assignments can be acknowledged in place, one at a time or as a group", () => {
  const workspace = read("app/system/production/ResourceTaskWorkspace.tsx");
  assert.match(
    workspace,
    /apiRequest\(`\/api\/v1\/resource-tasks\/\$\{task\.id\}\/acknowledge`,\s*\{\s*method: "POST",\s*body: JSON\.stringify\(\{ rowVersion: task\.rowVersion, scheduleVersion: task\.scheduleVersion \}\),?\s*\}\)/,
  );
  assert.match(workspace, /className="new-assignment-child-actions"/);
  assert.match(workspace, /group\.items\.filter\(canAcknowledge\)\.length > 1 \?\s*\(?\s*<div className="new-assignment-group-actions">/);
  const css = read("app/system/production/my-work.css");
  assert.match(css, /\.new-assignment-child > \.new-assignment-child-actions \{/, "the two buttons sit side by side, not in the info grid");
});

test("My Work keeps acknowledged Inquiry work, remembers its sort and says when nothing was reported", () => {
  const screens = read("app/system/production/PlanningPricingScreens.tsx");
  assert.match(screens, /\/api\/v1\/resource-tasks\?mine=true&filter=Approved&source=estimate&pageSize=100/);
  assert.match(screens, /`\/api\/v1\/resource-tasks\/\$\{[a-z.]+\}\/progress`/);
  assert.match(screens, /"MyWork\.inquiryWork"/);
  assert.match(screens, /tomas-tech-my-work-sort:\$\{/);
  assert.match(screens, /item\.lastProgressAt === null \? \(?\s*<LocalizedText text=\{"MyWork\.noReportYet"\} \/>/);
  assert.match(screens, /const workLastReport = \(item: MyWorkItem\) => item\.lastProgressAt \?\? item\.updatedAt;/);
});

test("a mistaken project document is withdrawn with a reason, never deleted", () => {
  const api = read("app/system/api-client.ts");
  assert.match(api, /export const withdrawProjectDocument = \(projectId: number, documentId: number, input: \{ rowVersion: string; reason: string \}\) =>/);
  assert.match(api, /\{ method: "DELETE", body: JSON\.stringify\(input\) \}/);
  assert.match(core, /\{document\.canWithdraw \? \(\s*<button className="btn ghost sm" type="button"/);
  assert.match(core, /await withdrawProjectDocument\(project\.id, target\.id, \{ rowVersion: target\.rowVersion, reason: withdrawReason\.trim\(\) \}\);/);
  assert.match(core, /disabled=\{withdrawBusy \|\| !withdrawReason\.trim\(\)\}/);
  assert.match(core, /<textarea required maxLength=\{500\}/, "the API caps the reason at 500");
});

test("project pickers list every project in scope instead of the first page of 100", () => {
  const signing = read("app/system/production/SigningScreens.tsx");
  const material = read("app/system/production/MaterialScreens.tsx");
  const admin = read("app/system/production/AdminAnalyticsScreens.tsx");
  assert.match(signing, /useEndpoint<ProjectSummary\[\]>\(\s*useCallback\(\(\) => listAllProjectsByNumber\(\), \[\]\)/);
  assert.doesNotMatch(signing, /listProjects\(\{ pageSize: 200 \}\)/);
  assert.match(material, /useEndpoint<ProjectPage>\(projectOverviewPath\(true\), \{ items: \[\] \}\)/);
  assert.match(admin, /void listAllProjectsByNumber\(\)/);
  for (const source of [material, admin]) assert.doesNotMatch(source, /\/api\/v1\/projects\/\?page=1&pageSize=100/);
});

test("pickers order projects newest number first, numerically", () => {
  // The comparator is pure; check it without loading the API client.
  const source = client.match(/export const newestProjectFirst = (\([^\n]+);/)[1];
  const compare = new Function(`return ${ts.transpile(source)}`)();
  const numbers = ["P-26-002", "P-26-010", "P-25-100", "P-26-001"].map((number) => ({ number }));
  assert.deepEqual(
    numbers.sort(compare).map((item) => item.number),
    ["P-26-010", "P-26-002", "P-26-001", "P-25-100"],
  );
});

test("Edit project lists PMs and leads by effective role and always shows who is assigned", () => {
  const bootstrap = read("backend-node/src/routes/bootstrap.ts");
  assert.match(bootstrap, /SELECT STRING_AGG\(effective\.code, N'\|'\) FROM dbo\.user_effective_roles effective WHERE effective\.user_id = app_user\.id\) AS effective_roles/);
  assert.match(bootstrap, /roles: row\.effective_roles \? row\.effective_roles\.split\("\|"\) : \[row\.role\]/);
  assert.match(core, /member\.id === keepId \|\| \(member\.roles \?\? \[member\.role\]\)\.some\(\(role\) => roles\.includes\(role\)\)/);
  assert.match(core, /managers\.some\(\(member\) => member\.id === project\.managerId\) \? null : <option value=\{project\.managerId\}>\{project\.managerName\}<\/option>/);
  assert.match(core, /engineers\.some\(\(member\) => member\.id === project\.leadEngineerId\) \? null : <option value=\{project\.leadEngineerId\}>\{project\.leadEngineerName\}<\/option>/);
});

test("CRM's stage summary and attention chips are the kit pages' shared SummaryBar and Chips (2026-11-26)", () => {
  const crm = read("app/system/tomas-ui/CrmPages.tsx");
  const parts = read("app/system/tomas-ui/CrmKitParts.tsx");
  const css = read("app/system/production/crm.css");
  // Every cell and chip is the filter it names; the stage cells count the whole book (dealSummaryCells).
  assert.match(crm, /<SummaryBar\s+label=\{t\("CRM\.salesStage"\)\}\s+guide="crm\.summary"/);
  assert.match(crm, /const cells = dealSummaryCells\(OPEN_STAGES, stageCounts, Number\(dash\?\.open \?\? 0\)\);/);
  // The urgent counts and the quiet ones (waiting, missing data) sit apart (CRM UX audit CRM-08); the urgent row leads
  // with "Needs action now", the CRM Opportunities menu badge's own number (sales lean 2026-11-28).
  assert.match(crm, /const URGENT_CHIPS = \["Actionable", \.\.\.ATTENTION_KEYS\];/);
  assert.match(crm, /<Chips\s+label=\{t\("CRM\.urgentGroup"\)\}\s+items=\{URGENT_CHIPS\.map/);
  assert.match(crm, /<Chips\s+label=\{t\("CRM\.notUrgentGroup"\)\}\s+quiet\s+items=\{QUIET_KEYS\.map/);
  assert.match(crm, /const ATTENTION_KEYS = \["Overdue", "DueToday", "NeedsFollowup", "EstimateDueSoon"\];/);
  assert.match(crm, /const QUIET_KEYS = \["Waiting", "Incomplete"\];/);
  assert.match(parts, /export function SummaryBar\(/);
  assert.match(parts, /export function Chips\(/);
  assert.doesNotMatch(css, /\.crm-(seg|legend|dot|chip|distribution|pipeline|deal-table|stagebar)\b/, "the old pages' styles left with them");

  // The stage ramp keeps its chart colours through FilterItem.color.
  const { translate, LanguageContext } = load("app/system/i18n.ts");
  const { SegmentBar } = load("app/system/ui.tsx");
  const h = React.createElement;
  const markup = renderToStaticMarkup(
    h(
      LanguageContext.Provider,
      { value: { lang: "EN", setLang() {}, t: (text) => translate(text, "EN") } },
      h(SegmentBar, {
        items: [
          { key: "NEW", label: "New", value: 2, tone: "slate", color: "var(--c8)" },
          { key: "WON", label: "Won", value: 1, tone: "green" },
        ],
        active: null,
        onPick() {},
      }),
    ),
  );
  assert.match(markup, /style="flex-grow:2;background:var\(--c8\)"/);
  assert.match(markup, /class="segment-bar-dot slate" style="background:var\(--c8\)"/);
  assert.match(markup, /class="segment-bar-dot green"><\/i>/, "without a colour the tone draws it");
});

test("review fixes: one quiet-days clock, Inquiry cards that only offer what they keep, and errors that stay visible", () => {
  const screens = read("app/system/production/PlanningPricingScreens.tsx");
  // The "Needs update" count, filter and badge read the same last report as the card's "Update due".
  assert.match(screens, /const workNeedsUpdate = \(item: MyWorkItem\) => myWorkNeedsAttention\(\{ \.\.\.item, canUpdate: true, updatedAt: workLastReport\(item\) \}/);
  // A resource task keeps no note or forecast, so its card offers neither, and a Blocked one changes status first.
  assert.match(screens, /editable=\{inquirySaving === null\}\s+taskNotes=\{false\}/);
  assert.match(screens, /\{taskNotes && \(late \|\| target\.forecastFinish\) \? \(?\s*<label className="forecast-inline">/);
  assert.match(screens, /\{taskNotes \? \(?\s*<input\r?\n\s+key=\{`\$\{target\.key\}:note:/);
  assert.match(screens, /\(target\.status === "Blocked" && \(value === 100 \|\| !taskNotes\)\)/);
  // The saved task (and its new row version) replaces the card; only a success or a conflict reloads.
  const save = screens.slice(screens.indexOf("const saveInquiryProgress"), screens.indexOf("const patchProgress = useCallback"));
  assert.ok(save.length > 200, "saveInquiryProgress sits just before patchProgress");
  assert.match(save, /const saved = await apiRequest<ResourceTask>/);
  assert.match(save, /rowVersion: saved\.rowVersion/);
  assert.doesNotMatch(save, /finally \{[^}]*load\(\)/, "a refused save is not followed by a reload that clears its error");

  const workspace = read("app/system/production/ResourceTaskWorkspace.tsx");
  const acknowledge = workspace.slice(workspace.indexOf("const acknowledge = async"), workspace.indexOf("if (!canRead) return <EmptyState"));
  assert.match(acknowledge, /catch \(e\) \{\s*failures\.push/, "one refusal does not stop the rest");
  const reloadAt = acknowledge.indexOf("await load()");
  assert.ok(reloadAt >= 0 && reloadAt < acknowledge.indexOf("if (failures.length) setError"), "the error is set after the reload that clears it");

  // A cleared or superseded search cannot come back, and both counts describe the projects shown.
  assert.match(gantt, /if \(request !== searchSequence\.current\) return;/);
  assert.match(gantt, /const clearSearch = \(\) => \{\s*searchSequence\.current \+= 1;/);
  assert.match(gantt, /visibleRows\.reduce\(\(sum, item\) => sum \+ \(hits\.get\(item\.id\)\?\.size \?\? 0\), 0\)/);

  // Edit project's stage choices count additional roles; the waiting list loads once per portfolio load.
  assert.match(core, /const elevated = \(bootstrap\.user\.roles \?\? \[bootstrap\.user\.role\]\)\.some/);
  assert.match(core, /if \(!canAnswer \|\| !overview\?\.loadedAt\) return;/);
  assert.match(core, /notify\(`\$\{target\.fileName\} · \$\{localizeCopy\("ProjectDocs\.withdrawn"\)\}`\)/);
});

test("review fixes: one progress-report definition, a locked signing read and a guarded, indexed 069", () => {
  const service = read("backend-node/src/schedule-service.ts");
  assert.match(service, /export const PROGRESS_REPORT_FIELDS_SQL = \["percent_complete", "status", "actual_start", "actual_finish", "forecast_finish", "blocked_reason", "remark", "progress"\]/);
  // My Work's last-progress read is a statement of the service's one-batch project read since 2026-11-20.
  assert.match(service, /field IN \(\$\{PROGRESS_REPORT_FIELDS_SQL\}\) GROUP BY task_id/);
  assert.match(read("backend-node/src/routes/projects.ts"), /u\.field IN\(\$\{PROGRESS_REPORT_FIELDS_SQL\}\) THEN u\.occurred_at END\) last_progress_at/);
  assert.match(read("backend-node/src/routes/signing.ts"), /FROM dbo\.project_docs d\$\{transaction \? " WITH \(UPDLOCK, HOLDLOCK\)" : ""\}/);
  const migration = read("database/migrations/069_withdraw_project_document.sql");
  assert.match(migration, /IF @document_id IS NULL OR @project_id IS NULL OR @actor IS NULL OR @expected_row_version IS NULL\r?\n\s+THROW 51696,/);
  assert.match(migration, /CREATE INDEX IX_document_files_project_doc ON dbo\.document_files\(project_doc_id\);/);
  assert.match(migration, /CREATE INDEX IX_signature_marks_scan_doc ON dbo\.signature_marks\(scan_project_doc_id\);/);
  assert.equal((migration.match(/THROW 51695,/g) ?? []).length, 1, "each THROW number names one failure");
  assert.doesNotMatch(read("backend-node/src/errors.ts") + read("backend-node/src/routes/schedule.ts"), /primary role is Engineering Manager/);
});

test("the Projects menu badge counts open Delayed and At Risk projects, not every open project", () => {
  const shell = read("app/system/ProductionApp.tsx");
  assert.match(shell, /apiRequest<\{ attention: number \}>\("\/api\/v1\/projects\/attention"\)/);
  assert.match(shell, /if \(!bootstrap\?\.permissions\.includes\("project\.read"\)\) return;/);
  assert.match(shell, /if \(view === "projects"\) return projectAttentionCount;/);
  assert.doesNotMatch(shell, /if \(view === "projects"\) return bootstrap\.counts\.activeProjects;/);
  // One read feeds both the condition and the number (and the entry's copy under Favourites).
  assert.equal((shell.match(/badgeFor\(item\.view, bootstrap, myWorkUrgentCount \+ taskAcknowledgmentCount, projectAttentionCount, procurementApprovalCount\)/g) ?? []).length, 1);
  assert.match(shell, /\{menuBadge \? \(\s*<em key=\{String\(menuBadge\)\} className=\{ACTION_COUNT_VIEWS\.has\(item\.view\) \? "hot" : undefined\}>\s*\{menuBadge\}\s*<\/em>\s*\) : null\}/);
  // The endpoint the badge reads uses the portfolio's own health rule and scope.
  const routes = read("backend-node/src/routes/projects.ts");
  assert.match(routes, /app\.get\("\/api\/v1\/projects\/attention"/);
  assert.match(routes, /AND p\.status NOT IN \(N'Closed',N'On Hold'\)/);
});

test("the portfolio Timeline goes full screen, with an overlay where the browser has no element full screen", () => {
  const hook = read("app/system/use-fullscreen.ts");
  // The browser's full screen first; a refusal or a missing API falls back to the page's own overlay.
  // (A caller may ask for the overlay only: the Plan, which opens drawers and dialogs while full screen.)
  assert.match(hook, /if \(!overlayOnly && document\.fullscreenEnabled && typeof element\.requestFullscreen === "function"\) \{\s*try \{ await element\.requestFullscreen\(\); return; \} catch/);
  assert.match(hook, /setOverlay\(true\);/);
  // State follows the browser (Esc, F11) and Escape leaves the overlay; the page under it does not scroll.
  assert.match(hook, /document\.addEventListener\("fullscreenchange", sync\)/);
  assert.match(hook, /if \(event\.key === "Escape" && !event\.defaultPrevented && !document\.querySelector\(ESCAPE_TAKEN\)\) setOverlay\(false\);/);
  assert.match(hook, /document\.body\.classList\.add\(OVERLAY_BODY_CLASS\)/);
  assert.match(hook, /document\.body\.classList\.remove\(OVERLAY_BODY_CLASS\)/);
  assert.match(read("app/globals.css"), /body\.fullscreen-overlay-open \{\s*overflow: hidden;\s*\}/);

  // The whole block goes full screen, sort included (in the bar's first group), and the button says which way it goes.
  assert.match(gantt, /<div ref=\{fullscreenRef\} className=\{`portfolio-gantt\$\{fullscreen\.active \? " is-fullscreen" : ""\}\$\{fullscreen\.overlay \? " is-overlay" : ""\}`\}>/);
  assert.match(gantt, /<div className="portfolio-gantt-group">\s*\{controls\}/);
  assert.match(gantt, /aria-pressed=\{fullscreen\.active\}/);
  assert.match(gantt, /aria-label=\{t\(fullscreen\.active \? "Gantt\.exitFullScreen" : "Gantt\.fullScreen"\)\}/);
  assert.match(gantt, /<Icon name=\{fullscreen\.active \? "minimize" : "maximize"\} \/>/);
  assert.match(core, /controls=\{\s*\/\* The sort sits inside the timeline so it stays at hand in full screen\. \*\/\r?\n\s+<div className="portfolio-gantt-sort">/);
  const ui = read("app/system/ui.tsx");
  assert.match(ui, /^\s+maximize: \(?\s*</m);
  assert.match(ui, /^\s+minimize: \(?\s*</m);

  // In full screen the chart takes the window height; the overlay stays under dialogs and toasts.
  const css = read("app/system/production/project-portfolio.css");
  assert.match(css, /\.portfolio-gantt\.is-fullscreen \.gantt \{\s*flex: 1;\s*min-height: 0;\s*max-height: none;\s*\}/);
  assert.match(css, /\.portfolio-gantt\.is-overlay \{\s*position: fixed;\s*inset: 0;\s*z-index: 90;/);
  assert.match(read("app/globals.css"), /\.overlay \{\r?\n\s+position: fixed;\r?\n\s+inset: 0;\r?\n\s+z-index: 100;/);
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,6}\b/, "tokens only");

  const { translate } = load("app/system/i18n.ts");
  for (const key of ["Gantt.fullScreen", "Gantt.exitFullScreen"]) {
    for (const lang of ["EN", "TH", "JP"]) assert.notEqual(translate(key, lang), key, `${key} has no ${lang}`);
  }
  assert.equal(translate("Gantt.fullScreen", "TH"), "เต็มจอ");
});

test("the Gantt name column can be dragged wider, keyed, remembered per chart and reset", () => {
  const chart = read("app/system/production/GanttChart.tsx");
  // Only a press on the column edge starts a drag; anywhere else stays a normal click.
  assert.match(chart, /const onEdge = \(clientX: number\) => \{\s*const head = sideHead\(\);\s*return head !== null && Math\.abs\(clientX - head\.getBoundingClientRect\(\)\.right\) <= 5;\s*\};/);
  assert.match(chart, /if \(event\.button !== 0 \|\| !chart \|\| !head \|\| !onEdge\(event\.clientX\)\) return;/);
  assert.match(chart, /chart\.setPointerCapture\(event\.pointerId\);/);
  // The drag moves only the CSS variable and commits the width on release; the track never drops below TRACK_MIN.
  assert.match(chart, /chart\.style\.setProperty\("--gantt-side", `\$\{width\}px`\);/);
  assert.match(chart, /setResizing\(false\);\s*setSide\(width\);\s*saveSide\(label, width\);/);
  assert.match(chart, /"--gantt-side": `min\(\$\{side\}px, calc\(100% - \$\{TRACK_MIN\}px\)\)`/);
  assert.match(chart, /const SIDE_MIN = 160;\r?\nconst SIDE_MAX = 900;/);
  // Remembered per chart in this browser, read and written behind try/catch.
  assert.match(chart, /const sideStorageKey = \(label: string\) => `tomas-tech-gantt-side:\$\{label\}`;/);
  assert.match(chart, /function readSide\(label: string\): number \| null \{\r?\n\s+try \{/);
  // The grip is a real button: arrow keys, Home and End resize it; a double-click on the edge resets.
  assert.match(chart, /<button type="button" className="gantt-resizer" aria-label=\{t\("Gantt\.resizeColumn"\)\} title=\{t\("Gantt\.resizeColumnHint"\)\} onKeyDown=\{resizeByKey\} \/>/);
  assert.match(chart, /event\.key === "ArrowLeft" \? current - SIDE_STEP : event\.key === "ArrowRight" \? current \+ SIDE_STEP/);
  assert.match(chart, /onPointerDown=\{startResize\}\s+onDoubleClick=\{resetSide\}/);
  // A cut-off name shows in full on hover.
  assert.match(chart, /className="gantt-label" title=\{row\.title\} onClick=\{row\.onOpen\}/);
  const css = read("app/system/production/gantt.css");
  assert.match(css, /\.gantt-side::after \{\s*content: "";\s*position: absolute;\s*top: 0;\s*right: -4px;\s*bottom: 0;\s*width: 8px;\s*cursor: col-resize;/);
  assert.match(css, /\.gantt-resizer \{[^}]*touch-action: none;/);
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,6}\b/, "tokens only");
  const { translate } = load("app/system/i18n.ts");
  for (const key of ["Gantt.resizeColumn", "Gantt.resizeColumnHint"]) {
    for (const lang of ["EN", "TH", "JP"]) assert.notEqual(translate(key, lang), key, `${key} has no ${lang}`);
  }
});

test("the Gantt dates stay above the rows, the fill follows the whole plan, and the legend says what a colour means", () => {
  const css = read("app/system/production/gantt.css");
  // The sticky header sits above everything a row draws (bars, drop label, drop line, the column edge strip).
  const headZ = Number(/\.gantt-head \{[^}]*z-index: (\d+);/.exec(css)?.[1]);
  const rowLayers = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)]
    .filter(([, selector, body]) => /z-index:/.test(body) && !/gantt-head|gantt-resizer/.test(selector))
    .map(([, selector, body]) => [selector.trim(), Number(/z-index: (\d+)/.exec(body)[1])]);
  assert.ok(rowLayers.length >= 5, "the row layers were found");
  for (const [selector, z] of rowLayers) assert.ok(z < headZ, `${selector} (z-index ${z}) would draw over the dates (header ${headZ})`);
  // The old Resource-plan Gantt rules in globals.css styled these same class names and put the name column over the dates.
  assert.doesNotMatch(read("app/globals.css"), /^\.gantt/m);
  assert.match(read("app/system/production/GanttChart.tsx"), /<i style=\{\{ width: `\$\{doneWidth\}%` \}\} \/>/);
  // One health colour map for the badge, the health bar and the timeline's project bars.
  assert.match(
    read("app/system/production/ProjectPlanFields.tsx"),
    /export const PROJECT_HEALTH_TONE[^=]*= \{\r?\n\s+"On Track": "blue", "At Risk": "amber", Delayed: "red", "No plan": "slate", "On Hold": "slate", Completed: "green",/,
  );
  for (const file of ["app/system/production/CoreScreens.tsx", "app/system/production/ProjectPortfolioGantt.tsx"]) {
    const source = read(file);
    assert.match(source, /PROJECT_HEALTH_TONE\[/, file);
    assert.doesNotMatch(source, /HEALTH_TONE: Record/, `${file} keeps no colour map of its own`);
  }
  const { translate } = load("app/system/i18n.ts");
  for (const key of ["Gantt.legendTone", "Gantt.toneIdle", "ProjectHealth.On Track", "ProjectHealth.Completed"]) {
    for (const lang of ["EN", "TH", "JP"]) assert.notEqual(translate(key, lang), key, `${key} has no ${lang}`);
  }
  assert.equal(translate("ProjectHealth.On Track", "TH"), "ตามแผน");
});

test("the Plan folds every row at once and goes full screen over the page, with drawers and dialogs still on top", () => {
  const plan = read("app/system/production/PlanningPricingScreens.tsx");
  // The page's overlay, not the browser's full screen, which would hide the task drawer, dialogs and toasts.
  assert.match(plan, /const \{ ref: fullscreenRef, active: fullscreenActive, toggle: toggleFullscreen \} = useFullscreen<HTMLDivElement>\(\{ overlayOnly: true \}\);/);
  assert.match(plan, /<div ref=\{fullscreenRef\} className=\{`plan-gantt\$\{fullscreenActive \? " is-fullscreen" : ""\}`\} data-guide="plan\.gantt">/);
  assert.match(plan, /<div className="gantt-nav" data-guide="plan\.view">/);
  // By member folds every person at once; people start folded (owner 2026-12-09), the set holds the ones opened.
  assert.match(plan, /const collapseAll = \(\) => setMemberOpen\(new Set\(\)\);/);
  assert.match(plan, /const expandAll = \(\) => setMemberOpen\(new Set\(memberKeys\)\);/);
  const hook = read("app/system/use-fullscreen.ts");
  assert.match(hook, /if \(!overlayOnly && document\.fullscreenEnabled/);
  // Escape that closes a dialog, a drawer, an inline editor or a row drag leaves full screen alone.
  assert.match(hook, /event\.key === "Escape" && !event\.defaultPrevented && !document\.querySelector\(ESCAPE_TAKEN\)/);
  assert.match(hook, /const ESCAPE_TAKEN = "\.overlay, \.swal2-container, \.gantt\.moving-row";/);
  assert.match(read("app/system/production/my-work.css"), /\.plan-gantt\.is-fullscreen \{\s*position: fixed;\s*inset: 0;\s*z-index: 90;/);
  const { translate } = load("app/system/i18n.ts");
  // "Expand all" is its own English; a missing entry shows as the key in Thai and Japanese.
  for (const key of ["Expand all", "Gantt.collapseAll", "Gantt.fullScreen", "Gantt.exitFullScreen"]) {
    for (const lang of ["TH", "JP"]) assert.notEqual(translate(key, lang), key, `${key} has no ${lang}`);
  }
  assert.equal(translate("Expand all", "TH"), "กางทั้งหมด");
});

test("a project's Plan draws its delivery flag once, in the date header, with a plain line through the rows", () => {
  const chart = read("app/system/production/GanttChart.tsx");
  assert.match(chart, /const deliveryAt = ganttPoint\(deliveryTarget, range\);/);
  // One flag in the header, outside the row loop; each row only a line.
  const scale = chart.slice(chart.indexOf('<div className="gantt-scale">'), chart.indexOf("{rows.map((row) => {"));
  assert.match(scale, /\{deliveryAt !== null \? <i className="gantt-scale-target" style=\{\{ left: `\$\{deliveryAt\}%` \}\} aria-hidden="true" \/> : null\}/);
  assert.match(chart, /\{deliveryAt !== null \? <span className="gantt-target line" style=\{\{ left: `\$\{deliveryAt\}%` \}\} aria-hidden="true" \/> : null\}/);
  const css = read("app/system/production/gantt.css");
  assert.match(css, /\.gantt-target\.line::before \{\s*content: none;\s*\}/);
  assert.match(css, /\.gantt-scale-target::before \{\s*content: "";/);
  // The Plan hands the date to the chart, not to every row; the portfolio keeps one flag per project (each has its own date).
  const plan = read("app/system/production/PlanningPricingScreens.tsx");
  assert.match(plan, /label="Gantt\.planLabel"\s+deliveryTarget=\{target\}/);
  assert.doesNotMatch(plan, /, target, selected: drawerTaskId === task\.id/);
  assert.match(read("app/system/production/ProjectPortfolioGantt.tsx"), /^\s+target: item\.targetDelivery,$/m);
});

test("every new follow-up string has English, Thai and Japanese copy", () => {
  const { translate } = load("app/system/i18n.ts");
  const keys = [
    "Gantt.taskSearch",
    "Gantt.findTasks",
    "Gantt.clearSearch",
    "Gantt.searchResult",
    "Gantt.searchHidden",
    "Gantt.searchTruncated",
    "Portfolio.waitingForYou",
    "Portfolio.reviewRequest",
    "MyWork.noReportYet",
    "MyWork.inquiryWork",
    "MyWork.inquiryWorkHint",
    "ResourceTasks.acknowledge",
    "ResourceTasks.acknowledgeAll",
    "ResourceTasks.acknowledged",
    "ProjectDocs.withdraw",
    "ProjectDocs.withdrawTitle",
    "ProjectDocs.withdrawHint",
    "ProjectDocs.withdrawReason",
    "ProjectDocs.withdrawn",
  ];
  for (const key of keys) {
    for (const lang of ["EN", "TH", "JP"]) assert.notEqual(translate(key, lang), key, `${key} has no ${lang}`);
  }
  assert.match(translate("ResourceTasks.acknowledgeAll", "TH"), /\{n\}/);
  for (const lang of ["EN", "TH", "JP"]) {
    const text = translate("Gantt.searchResult", lang);
    assert.ok(text.includes("{tasks}") && text.includes("{projects}"), lang);
  }
});

test("a task history shows the change, drops the importer's text, and only a day request, its answer and a baseline keep a quoted reason", () => {
  const planning = read("app/system/production/PlanningPricingScreens.tsx");
  const helpers = ["historyReason", "historyNoteFields", "historyValue", "historyShown"]
    .map((name) => {
      // A definition may wrap onto a second line; it ends at the first line that ends with a semicolon.
      const line = planning.match(new RegExp(`^const ${name} = [\\s\\S]*?;$`, "m"))?.[0];
      assert.ok(line, name);
      return line;
    })
    .join("\n");
  const code = ts.transpileModule(`${helpers}\nreturn { historyReason, historyValue, historyShown };`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const { historyReason, historyValue, historyShown } = new Function(code)();
  const imported = "Imported from Overall Project Plan row 1054; source WBS 3.3; source status Delay";
  assert.equal(historyReason({ field: "status", comment: imported }), "");
  assert.equal(historyReason({ field: "percent_complete", comment: "Waiting for parts" }), "");
  assert.equal(historyReason({ field: "request", comment: "Supplier late" }), " · “Supplier late”");
  assert.equal(historyReason({ field: "request_answer", comment: "OK, two days" }), " · “OK, two days”");
  assert.equal(historyReason({ field: "baseline", comment: null }), "");
  assert.equal(historyValue("remark", imported), null);
  assert.equal(historyValue("remark", "Site closed"), "Site closed");
  assert.equal(historyValue("status", "Done"), "Done");
  assert.equal(historyValue("blocked_reason", imported), null);
  assert.equal(historyValue("blocked_reason", "Imported source status: Delay"), null);
  assert.equal(historyValue("blocked_reason", "No access to site"), "No access to site");
  // A row that only moved the importer's text is left out; a real reason still shows.
  assert.equal(historyShown({ field: "blocked_reason", fromValue: imported, toValue: null }), false);
  assert.equal(historyShown({ field: "blocked_reason", fromValue: "Imported source status: Delay", toValue: imported }), false);
  assert.equal(historyShown({ field: "blocked_reason", fromValue: null, toValue: "No access to site" }), true);
  assert.equal(historyShown({ field: "remark", fromValue: imported, toValue: "Cable on order" }), true);
  assert.equal(historyShown({ field: "status", fromValue: "Blocked", toValue: "In Progress" }), true);
  // The project history, the task drawer and My Updates all go through the helpers.
  assert.doesNotMatch(planning, /(?:update|entry)\.comment \? ` · “/);
  assert.equal(planning.match(/\{historyReason\((?:update|entry)\)\}/g)?.length, 3);
  assert.match(planning, /const visibleUpdates = updates\.filter\(historyShown\);/);
  assert.match(planning, /!taskById\.has\(update\.taskId\)\) && historyShown\(update\)\)\.slice\(0, 20\)/);
  assert.match(planning, /update\.taskId === task\.id && historyShown\(update\)\)/);
});
