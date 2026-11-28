import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { seesApprovalInbox } from "../app/system/approvers.ts";
import { approvalAddress, summarizeApprovals } from "../lib/approval-inbox.ts";
import { guidesFor } from "../app/system/production/guide-catalog.ts";

/*
 * The unified Approvals inbox (owner design 2026-11-28, "เมนูรออนุมัติ"): who sees the entry, where its rows open, and the
 * shell, dashboard and screen wiring. Which rows each person gets is proven on real roles by scripts/Test-ApprovalInboxLocalDb.ps1.
 */
const root = new URL("../", import.meta.url);
const source = (path) => readFile(new URL(path, root), "utf8");

// The approval permissions each role holds after the migrations (read from a fresh schema-139 database, 2026-11-28).
const ROLE_PERMISSIONS = {
  Admin: ["estimate.approve", "estimate.read", "procurement.approve", "procurement.read", "schedule.plan", "schedule.read", "signing.read"],
  Engineer: ["estimate.read", "procurement.read", "schedule.progress", "schedule.read", "signing.read", "signing.sign"],
  "Engineering Coordinator": ["estimate.read", "schedule.progress", "schedule.read"],
  "Engineering Manager": ["estimate.approve", "estimate.read", "procurement.approve", "procurement.read", "schedule.plan", "schedule.read", "signing.read", "signing.sign", "signing.reject"],
  Leader: ["estimate.read", "procurement.approve", "procurement.read", "schedule.plan", "schedule.read", "signing.read", "signing.sign"],
  Management: ["estimate.read", "procurement.read", "schedule.read", "signing.read", "signing.sign"],
  "Project Manager": ["estimate.read", "procurement.approve", "procurement.read", "schedule.plan", "schedule.read", "signing.read", "signing.sign"],
  Purchasing: ["estimate.read", "procurement.approve", "procurement.read", "signing.read", "signing.sign"],
  "Sales Engineer": ["estimate.read", "signing.read"],
  "Sales Manager": ["estimate.read"],
  Viewer: ["estimate.read", "procurement.read", "schedule.read", "signing.read"],
  Warehouse: ["procurement.read", "signing.read"],
};

test("the Approvals entry shows to whoever decides something it lists, never to read-only accounts", () => {
  const sees = Object.fromEntries(Object.entries(ROLE_PERMISSIONS).map(([role, permissions]) => [role, seesApprovalInbox({ permissions, approverOf: { purchases: false, estimates: false } })]));
  assert.deepEqual(sees, {
    Admin: true,
    Engineer: true, // signs documents
    "Engineering Coordinator": false,
    "Engineering Manager": true,
    Leader: true,
    Management: true, // signs documents
    "Project Manager": true,
    Purchasing: true,
    "Sales Engineer": false,
    "Sales Manager": false,
    Viewer: false,
    Warehouse: false,
  });
  // Named approvers decide without the approve permission (migrations 097, 101, 116): a coordinator named on the PR route,
  // or listed as an estimate approver, sees the entry.
  assert.equal(seesApprovalInbox({ permissions: ROLE_PERMISSIONS["Engineering Coordinator"], approverOf: { purchases: true, estimates: false } }), true);
  assert.equal(seesApprovalInbox({ permissions: ROLE_PERMISSIONS["Sales Manager"], approverOf: { purchases: false, estimates: true } }), true);
  // The guide follows the entry: a signer by permission, everyone else who sees the entry by duty.
  assert.ok(guidesFor(ROLE_PERMISSIONS.Engineer).some((guide) => guide.id === "approval-inbox"));
  assert.ok(!guidesFor(ROLE_PERMISSIONS.Viewer).some((guide) => guide.id === "approval-inbox"));
  assert.ok(guidesFor(ROLE_PERMISSIONS.Admin, ["approval-inbox"]).some((guide) => guide.id === "approval-inbox"));
});

test("each row opens its source screen on the record, so the module's own decision applies and Back returns here", () => {
  assert.equal(approvalAddress({ to: "estimate", estimateId: 42 }), "#/estimates/42");
  assert.equal(approvalAddress({ to: "purchase", prId: 7 }), "#/purchase?open=7");
  assert.equal(approvalAddress({ to: "task", taskId: 9 }), "#/resources/tasks?open=9&state=Approval");
  assert.equal(approvalAddress({ to: "days", projectId: 3, taskId: 77 }), "#/projects/plan/3/task/77");
  assert.equal(approvalAddress({ to: "sign", documentId: 5, stepId: 11 }), "#/signing?open=5&step=11");
});

test("Resource Plan can open a linked proposal outside the current page", async () => {
  const workspace = await source("app/system/production/ResourceTaskWorkspace.tsx");
  assert.match(workspace, /filter === "Approval" && !picked && !listedTask/);
  assert.match(workspace, /apiRequest<ResourceTask>\(`\/api\/v1\/resource-tasks\/\$\{missingApprovalId\}\/approval`\)/);
  assert.match(workspace, /const selected = picked \?\? listedTask \?\? approval\?\.task \?\? null/);
});

test("the badge and the dashboard entry count the same answer the list shows", () => {
  const item = (key, due) => ({ key, due });
  assert.deepEqual(
    summarizeApprovals({
      today: "2026-11-28",
      items: [item("a", "2026-11-27"), item("b", "2026-11-28"), item("c", null), item("d", "2020-01-01")],
      sources: { estimate: "ok", purchase: "failed", plan: "none", sign: "ok" },
    }),
    { total: 4, overdue: 2, failed: ["purchase"] },
  );
});

test("the shell: the entry beside the Dashboard, its rule and count, the screen, and the old procurement screen kept", async () => {
  const [shell, lazy, screen, core, executive, bootstrap, activity, labels, material] = await Promise.all([
    source("app/system/ProductionApp.tsx"),
    source("app/system/production/LazyScreens.tsx"),
    source("app/system/tomas-ui/ApprovalInbox.tsx"),
    source("app/system/production/CoreScreens.tsx"),
    source("app/system/production/ExecutiveDashboard.tsx"),
    source("backend-node/src/routes/bootstrap.ts"),
    source("backend-node/src/routes/activity.ts"),
    source("app/system/activity-client.ts"),
    source("app/system/production/MaterialScreens.tsx"),
  ]);
  assert.match(shell, /\{ view: "dashboard", label: "Dashboard", icon: "grid" \},\s*\/\/[^\n]*\n\s*\{ view: "approval-inbox", label: "Nav\.approvals", icon: "checkCircle", approvalInbox: true \},/);
  assert.match(shell, /\(!item\.approvalInbox \|\| seesApprovalInbox\(access\)\)/);
  assert.match(shell, /if \(!bootstrap \|\| !seesApprovalInbox\(bootstrap\) \|\| view === "approval-inbox"\) return;/);
  assert.match(shell, /\{view === "approval-inbox" \? <ApprovalInbox bootstrap=\{bootstrap\} onSummary=\{setApprovalSummary\} \/> : null\}/);
  assert.match(shell, /item\.view === "approval-inbox"\s*\? \(approvalSummary\?\.total \?\? 0\)/);
  // The procurement screen and its link stay, under the name Purchase approvals, with its own badge and rule.
  assert.match(shell, /\{ view: "approvals", label: "Purchase approvals", icon: "checkCircle", permission: "procurement\.approve", orPurchaseApprover: true \}/);
  assert.match(shell, /\{view === "approvals" \? <ProductionApprovals \{\.\.\.moduleProps\} \/> : null\}/);
  assert.match(material, /title=\{uiText\("Purchase approvals"\)\}/);
  // A lazy screen on the kit; it is a list of links and decides nothing itself (no write call, no bulk approval).
  assert.match(lazy, /export const ApprovalInbox = dynamic\(\(\) => import\("\.\.\/tomas-ui\/ApprovalInbox"\)\.then\(\(m\) => m\.ApprovalInbox\), screen\);/);
  assert.doesNotMatch(screen, /apiRequest|method: "POST"|\/decide|\/approve/);
  assert.match(screen, /<a\s+href=\{approvalAddress\(item\.link\)\}/);
  assert.match(screen, /useLinkedState<"all" \| ApprovalKind>\("kind", "all", KIND_LINK, \{ remember: false \}\)/);
  assert.match(screen, /useLinkedState<"all" \| "overdue">\("due", "all", DUE_LINK, \{ remember: false \}\)/);
  for (const mark of ["approvals.summary", "approvals.kinds", "approvals.list", "approvals.note", "approvals.queue"]) assert.ok(screen.includes(`"${mark}"`), mark);
  // The Dashboard: one Approvals entry with the menu's name and count, on the personal and the management dashboards.
  assert.match(core, /label: "Nav\.approvals",\s*detail: "Approvals\.cardDetail",\s*count: approvalCount,/);
  assert.match(core, /view: "approval-inbox",\s*visible: approvals !== null,/);
  assert.doesNotMatch(core, /bootstrap\.counts\.approvals|waitingForMe=true/);
  assert.match(executive, /href="#\/approval-inbox" data-guide="exec\.approvals"/);
  assert.match(executive, /view === "management" && approvals \?/);
  assert.doesNotMatch(executive, /const actionRows|className="exec-decisions"/);
  // A menu entry the person may star, a module the activity presence accepts, and its label there.
  assert.match(bootstrap, /export const MENU_VIEWS: readonly string\[\] = \[\s*"dashboard",\s*"approval-inbox",/);
  assert.match(activity, /"approval-inbox",/);
  assert.match(labels, /"approval-inbox": "Nav\.approvals",/);
});

test("the API: one route reading each source with the source's own rule", async () => {
  const [route, app, pr] = await Promise.all([source("backend-node/src/routes/approval-inbox.ts"), source("backend-node/src/app.ts"), source("backend-node/src/routes/purchase-requisitions.ts")]);
  assert.match(app, /registerApprovalInboxRoutes\(app, config, database, users\);/);
  assert.match(route, /app\.get\("\/api\/v1\/approvals\/inbox"/);
  // The PR rule is the PR list's own (waitingForMe and the Purchase approvals badge), shared, not copied.
  assert.match(pr, /export const WAITING_FOR_ACTOR = /);
  assert.match(route, /WHERE pr\.deleted_at IS NULL AND \$\{PR_SCOPE\} AND \$\{WAITING_FOR_ACTOR\};/);
  // Estimates: the listed approvers and their own-estimate rule, the same helper the approve route calls.
  assert.match(route, /\.filter\(\(row\) => mayDecideEstimate\(actor, Number\(row\.owner_id\), approvers\)\)/);
  // A source that fails is reported; the others still answer.
  assert.match(route, /await Promise\.allSettled\(/);
  assert.match(route, /sources\[kind\] = "failed";/);
});
