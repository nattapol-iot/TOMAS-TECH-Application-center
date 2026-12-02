import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ESTIMATE_LOOK_VIEWS, estimatePrimaryAction, estimateStatusCell } from "../lib/estimate-look.ts";
import * as look from "../lib/estimate-look.ts";

const root = new URL("../", import.meta.url);
const source = (path) => readFile(new URL(path, root), "utf8");

// Owner 2026-11-27: "ยกเลิก V1 ออกและไม่มี V1,V2" -- the Estimating screens have one look, the Pegasus one.
test("the Estimating group has one look: no V1, no switch, no stored choice", async () => {
  assert.deepEqual([...ESTIMATE_LOOK_VIEWS], ["estimates", "price", "quotations", "missing", "module-templates", "labor-packages"]);
  // The look's preference helpers are gone, so nothing can read or write tomas-tech-estimate-look:<userId>.
  for (const name of ["ESTIMATE_LOOK_DEFAULT", "estimateLookKey", "parseEstimateLook"]) assert.equal(name in look, false, name);
  const [app, scope, screens, parts] = await Promise.all([
    source("app/system/ProductionApp.tsx"),
    source("app/system/production/EstimateLook.tsx"),
    source("app/system/production/EstimateScreens.tsx"),
    source("app/system/production/EstimateV2Parts.tsx"),
  ]);
  // Each of the six screens is wrapped in the one look, without a per-person argument.
  for (const view of ESTIMATE_LOOK_VIEWS) assert.match(app, new RegExp(`view === "${view}" \\? \\(?\\s*<EstimateLookScope>`), view);
  assert.doesNotMatch(app, /<EstimateLookScope userId=/);
  // The scope always draws .pge and never touches browser storage or offers a V1 / V2 control.
  assert.match(scope, /return <div className="pge">\{children\}<\/div>;/);
  assert.doesNotMatch(scope, /localStorage|sessionStorage|estimate-look:|role="radio"|est-look-|useEstimateLook/);
  assert.doesNotMatch(screens, /useEstimateLook|\bv2 \?|est-look-/);
  for (const text of [scope, screens, parts]) assert.doesNotMatch(text, /["'>]V1["'<]|["'>]V2["'<]/);
});

test("the header shows one filled button: the step that moves the estimate forward now", () => {
  const none = { approve: false, submit: false, exportErp: false, createRevision: false, requestRevision: false };
  assert.equal(estimatePrimaryAction(none), null);
  assert.equal(estimatePrimaryAction({ ...none, submit: true }), "submit");
  // A reviewer sees Approve and Request Revision; Approve is the filled one.
  assert.equal(estimatePrimaryAction({ ...none, approve: true, requestRevision: true }), "approve");
  // An approved estimate: sending it to the ERP comes before opening a new revision.
  assert.equal(estimatePrimaryAction({ ...none, exportErp: true, createRevision: true }), "export-erp");
  assert.equal(estimatePrimaryAction({ ...none, createRevision: true }), "create-revision");
  assert.equal(estimatePrimaryAction({ ...none, requestRevision: true }), "request-revision");
});

test("each summary cell counts what pressing it lists", () => {
  const counts = [
    { status: "Draft", count: 3, total: 300 },
    { status: "Approved", count: 2, total: 500 },
    { status: "Locked", count: 1, total: 100 },
  ];
  assert.deepEqual(estimateStatusCell(counts, "All status"), { count: 6, total: 900 });
  assert.deepEqual(estimateStatusCell(counts, "Draft"), { count: 3, total: 300 });
  // The list filters on the stored status, so Locked shows under All only.
  assert.deepEqual(estimateStatusCell(counts, "Approved"), { count: 2, total: 500 });
  assert.deepEqual(estimateStatusCell(counts, "Cancelled"), { count: 0, total: 0 });
  assert.deepEqual(estimateStatusCell([], "All status"), { count: 0, total: 0 });
});

/** Splits a selector list on the commas outside parentheses, so :is(a, b) stays whole. */
function selectorsOf(list) {
  const parts = [];
  let depth = 0,
    current = "";
  for (const char of list) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

test("the Pegasus stylesheet reaches no screen but the Estimating ones", async () => {
  const css = (await source("app/system/production/estimate-v2.css")).replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = [...css.matchAll(/([^{}]+)\{/g)].map((match) => match[1].trim()).filter((head) => !head.startsWith("@"));
  assert.ok(selectors.length > 100, "the stylesheet was read");
  const scoped = /^(\.pge\b|html\[data-est-look\]|\.page:has\(> \.pge\))/;
  for (const head of selectors) for (const selector of selectorsOf(head)) assert.match(selector, scoped, selector);
  // The switch's rules went with it.
  assert.doesNotMatch(css, /est-look-|data-est-look="v2"/);
});

test("list and workspace in the one look; the API summary feeds the status bar", async () => {
  const [screens, parts, client, route] = await Promise.all([
    source("app/system/production/EstimateScreens.tsx"),
    source("app/system/production/EstimateV2Parts.tsx"),
    source("app/system/api-client.ts"),
    source("backend-node/src/routes/estimates.ts"),
  ]);
  // List: the status bar is the status filter, status is the first column and the number is the link (no open arrow).
  assert.match(screens, /<EstimateStatusSummary\s+tabs=\{ESTIMATE_STATUS_TABS\}/);
  assert.match(screens, /<th className="est-status-col">/);
  assert.doesNotMatch(screens, /className="tabs est-status-tabs"|aria-label=\{`Open \$\{item\.number\}`\}/);
  assert.match(screens, /summary: true,/);
  assert.match(client, /statusSummary\?: EstimateStatusCount\[\]/);
  // Workspace (mockup B): one header with number, revision, state and the primary action; a strip with the total, a
  // breakdown behind one button, and separate blocking and advisory controls.
  assert.match(screens, /<EstimateHeaderV2\s+title=\{header\.projectName\}\s+code=\{/);
  assert.match(screens, /<EstimateWorkspaceStrip\s+total=\{formatMoney\(totals\.total\)\}/);
  assert.match(parts, /aria-expanded=\{open\} aria-controls=\{regionId\} data-guide="estimate\.breakdown"/);
  assert.match(parts, /<div id=\{regionId\} className="pge-strip-breakdown" hidden=\{!open\}>/);
  assert.match(screens, /className="est-issue red"\s+type="button"\s+data-guide="estimate\.blockers"/);
  assert.match(screens, /onClick=\{\(\) => openIssue\(firstBlocker, false\)\}/);
  assert.match(screens, /onClick=\{\(\) => openValidation\("advisory"\)\}/);
  // The guide marks of the workflow buttons stay.
  assert.match(screens, /guide: "estimate\.approve"/);
  assert.match(screens, /guide: "estimate\.submit"/);
  // Approval keeps the decision in the strip and the single export action in the header.
  assert.match(screens, /review=\{reviewNote\}/);
  assert.doesNotMatch(screens, /className="est-rail"|Submitting tells the approvers:/);
  assert.match(screens, /data-guide="estimate\.review"/);
  assert.match(screens, /approverNames=\{deciders\}/);
  assert.match(screens, /action === "submit" \? \(\s*<p className="est-review">/);
  assert.doesNotMatch(screens, /id: "validation"[^\n]*count:/);
  assert.doesNotMatch(screens, /est-handoff/);
  // The summary groups the list's own rows and filters, without the status filter.
  assert.equal(route.split("${ESTIMATE_LIST_FROM}").length - 1, 2);
  assert.match(route, /\$\{ESTIMATE_LIST_FROM\} AND \(@status IS NULL OR e\.status=@status\)\s+ORDER BY e\.updated_at DESC,e\.id DESC OFFSET @offset ROWS/);
  const from = route.slice(route.indexOf("const ESTIMATE_LIST_FROM"), route.indexOf("`;", route.indexOf("const ESTIMATE_LIST_FROM")));
  assert.doesNotMatch(from, /@status/);
  assert.match(from, /e\.deleted_at IS NULL AND e\.archived_at IS NULL/);
});

test("issue shortcuts land where the issue is fixed (QA 2026-11-27)", async () => {
  const [screens, labor] = await Promise.all([source("app/system/production/EstimateScreens.tsx"), source("app/system/production/EstimateLaborSheet.tsx")]);
  // Missing engineering man-hour: an engineering discipline of the Labor tab with a new activity row, never the first
  // discipline that happens to hold a line (Installation & service, before the fix).
  assert.match(screens, /if \(issue\.code === "engineering_manhour_required"\) \{\s+setLaborFocus\(\{ kind: "add", discipline: engineeringDiscipline\(\) \}\);/);
  assert.match(labor, /if \(request\.kind === "add"\) \{\s+if \(canAddManhour\) startQuickRow\(request\.discipline\);\s+else setOpenState\(request\.discipline\);/);
  // A line issue opens its line: cost lines unfold their module and are marked; labor lines open their discipline.
  assert.match(screens, /if \(cost\) setCostFocus\(`line:\$\{cost\.id\}`\);/);
  assert.match(screens, /data-cost-line=\{line\.id\}/);
  assert.match(labor, /data-labor-row=\{`manhour-\$\{line\.id\}`\}/);
  assert.match(labor, /data-labor-row=\{`expense-\$\{line\.id\}`\}/);
  // The Validation tab keeps opening the editor of a line this person may change.
  assert.match(screens, /onFix=\{\(issue\) => openIssue\(issue, true\)\}/);
});

test("the ERP summary keeps pending work visible and folds sent-sheet actions", async () => {
  const [screens, sheet] = await Promise.all([source("app/system/production/EstimateScreens.tsx"), source("app/system/production/EstimateErpSheet.tsx")]);
  assert.match(screens, /onClick: \(\) => erpExport\?\.run\(\)/);
  assert.match(sheet, /onExportChange\?\.\(\s*exportReady\s*\?\s*\(\) => \{\s*void latestExport\.current\(\);\s*\}\s*:\s*null/);
  assert.doesNotMatch(sheet, /onClick=\{\(\) => \{\s*void exportWorkbook\(\);/);
  assert.match(sheet, /summary\?\.erp\?\.enabled && \(approved \|\| erpSentRevision !== null \|\| earlierSheets\.length > 0\)/);
  assert.doesNotMatch(sheet, /Before you submit|Sent to the ERP when the estimate is approved/);
  const saveControls = sheet.slice(sheet.indexOf('className="info-strip amber est-erp-save"'));
  assert.match(saveControls, /"Discard"/);
  assert.match(saveControls, /void saveClassification\(\)/);
  assert.match(screens, /classificationDirty && !showErpSheet/);
  const [actions, pending] = sheet.split('<details className="est-erp-actions">')[1].split("</details>");
  assert.match(actions, /runErp\("refresh"\)/);
  assert.match(actions, /runErp\("resend"\)/);
  assert.match(pending, /erpNeedsSend \? \(\s*<button[\s\S]*?\s+void runErp\("send"\)/);
});
