import { screenHash, viewHash } from "./remembered-view";
import { APPROVAL_KINDS, dueBand, type ApprovalInbox, type ApprovalKind, type ApprovalLink } from "../backend-node/src/approval-inbox-model";

/*
 * The screen side of the unified Approvals inbox (owner design 2026-11-28): what the menu badge and the Dashboard entry
 * show, and where a row opens. Rows open their source screen by its own address, so Back returns to the inbox with its
 * filters and the source keeps its decision rule, reason and confirmation. No browser or API code, so tests read it as is.
 */

/** What the menu badge and the dashboard entry show: the count, how many are overdue, and which sources did not answer. */
export type ApprovalSummary = { total: number; overdue: number; failed: ApprovalKind[] };
export function summarizeApprovals(inbox: ApprovalInbox): ApprovalSummary {
  return {
    total: inbox.items.length,
    overdue: inbox.items.filter((item) => dueBand(item.due, inbox.today) === "overdue").length,
    failed: APPROVAL_KINDS.filter((kind) => inbox.sources[kind] === "failed"),
  };
}

/** The source screen's own address for a row: the record, and the step or filter that shows the decision. */
export function approvalAddress(link: ApprovalLink): string {
  switch (link.to) {
    case "estimate":
      return viewHash("estimates", link.estimateId);
    case "purchase":
      return screenHash("purchase", [], { open: String(link.prId) });
    case "task":
      // Team overview > Tasks, filtered to proposals waiting for approval, with the task open.
      return screenHash("resources", ["tasks"], { open: String(link.taskId), state: "Approval" });
    case "days":
      // The project's plan on the task; the request is answered there.
      return screenHash("projects", ["plan", link.projectId, "task", link.taskId]);
    case "sign":
      return screenHash("signing", [], { open: String(link.documentId), step: String(link.stepId) });
  }
}
