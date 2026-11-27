import assert from "node:assert/strict";
import test from "node:test";
import { estimateBusinessDate, estimateEngineeringDiscipline, estimateIssueGroups, estimateIssueTab, estimateNextAction } from "../lib/estimate-ux.ts";

const nextAction = (overrides = {}) =>
  estimateNextAction({
    criticalCount: 0,
    warningCount: 0,
    costItemCount: 3,
    manhourLineCount: 2,
    canEditCostItems: true,
    canEditManhour: true,
    canSubmit: false,
    canApprove: false,
    status: "Engineering Input",
    ...overrides,
  });

test("estimate-level missing engineering effort opens manhour instead of cost items", () => {
  assert.equal(estimateIssueTab({ code: "engineering_manhour_required", entityType: "Estimate" }), "manhour");
  assert.equal(estimateIssueTab({ code: "empty_estimate", entityType: "Estimate" }), "cost");
});
// QA 2026-11-27: the server counts only Engineering-cost man-hour, so the shortcut never opens Installation & service.
test("missing engineering man-hour lands in an engineering discipline, never Installation", () => {
  // Only site travel under Installation: before the fix the Labor tab opened Installation & service.
  assert.equal(estimateEngineeringDiscipline({ usedDisciplines: ["Installation"] }), "Electrical");
  assert.equal(estimateEngineeringDiscipline({ usedDisciplines: [] }), "Electrical");
  assert.equal(estimateEngineeringDiscipline({ usedDisciplines: [null, "Installation", "Software"] }), "Software");
  assert.equal(estimateEngineeringDiscipline({ usedDisciplines: ["Mechanical", "Electrical"] }), "Electrical");
  // An engineer on assigned sections gets their own section, whatever else is on the estimate.
  assert.equal(estimateEngineeringDiscipline({ ownSections: ["04 Mechanical"], usedDisciplines: ["Electrical"] }), "Mechanical");
  assert.equal(estimateEngineeringDiscipline({ ownSections: ["02"], usedDisciplines: [] }), "Software");
  assert.equal(estimateEngineeringDiscipline({ ownSections: ["99 Unknown"], usedDisciplines: ["Mechanical"] }), "Mechanical");
  // No assignment of their own: the usual rule.
  assert.equal(estimateEngineeringDiscipline({ ownSections: [], usedDisciplines: ["Installation"] }), "Electrical");
});

test("blocking and advisory issues are split on the server's own severity, order kept", () => {
  const issues = [
    { code: "a", severity: "Warning" },
    { code: "b", severity: "Error" },
    { code: "c", severity: " error " },
    { code: "d", severity: "Info" },
  ];
  const { blocking, advisory } = estimateIssueGroups(issues);
  assert.deepEqual(
    blocking.map((issue) => issue.code),
    ["b", "c"],
  );
  assert.deepEqual(
    advisory.map((issue) => issue.code),
    ["a", "d"],
  );
  assert.deepEqual(estimateIssueGroups([]), { blocking: [], advisory: [] });
});

test("line issues route to their owning tab and unknown issues stay in validation", () => {
  for (const [entityType, tab] of [
    ["CostItem", "cost"],
    ["ManhourLine", "manhour"],
    ["ExpenseLine", "manhour"],
    ["OtherCostLine", "other"],
    ["Estimate", "validation"],
  ]) {
    assert.equal(estimateIssueTab({ code: "future_validation_rule", entityType }), tab);
  }
});

test("estimate next action prioritizes blockers and missing cost inputs", () => {
  assert.deepEqual(nextAction({ criticalCount: 2, warningCount: 5, costItemCount: 0, manhourLineCount: 0 }), { kind: "resolve-blockers", tab: "validation" });
  assert.deepEqual(nextAction({ costItemCount: 0, manhourLineCount: 0 }), { kind: "add-cost", tab: "cost" });
  assert.deepEqual(nextAction({ manhourLineCount: 0 }), { kind: "add-effort", tab: "manhour" });
});

test("estimate next action uses workflow capability before advisory warnings", () => {
  assert.deepEqual(nextAction({ warningCount: 8, canSubmit: true }), { kind: "submit-review", tab: "review" });
  assert.deepEqual(nextAction({ warningCount: 8, canApprove: true }), { kind: "approve", tab: "review" });
  assert.deepEqual(nextAction({ warningCount: 8 }), { kind: "review-warnings", tab: "validation" });
});

test("an estimate sent back points at the reviewer's note before anything else", () => {
  // A reviewer's instruction outranks every rule the system noticed on its own,
  // including the submit prompt that used to be identical to a clean draft's.
  assert.deepEqual(nextAction({ status: "Revision Required", canSubmit: true }), { kind: "address-revision", tab: "revision" });
  assert.deepEqual(nextAction({ status: "Revision Required", warningCount: 9, canSubmit: true }), { kind: "address-revision", tab: "revision" });
  assert.deepEqual(nextAction({ status: "Revision Required", costItemCount: 0, manhourLineCount: 0 }), { kind: "address-revision", tab: "revision" });
  // Blockers still win: they stop the submission outright.
  assert.deepEqual(nextAction({ status: "Revision Required", criticalCount: 1 }), { kind: "resolve-blockers", tab: "validation" });
});

test("read-only estimates do not direct users to add missing lines", () => {
  assert.deepEqual(nextAction({ costItemCount: 0, manhourLineCount: 0, canEditCostItems: false, canEditManhour: false }), { kind: "review-summary", tab: "summary" });
});

test("ERP export date follows the Bangkok business day", () => {
  assert.equal(estimateBusinessDate(new Date("2026-09-10T18:30:00.000Z")), "2026-09-11");
});
