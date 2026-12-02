import { apiRequest } from "./api-client";
import type { ApprovalInbox } from "../../backend-node/src/approval-inbox-model";

/*
 * The unified Approvals inbox (owner design 2026-11-28): GET /api/v1/approvals/inbox. The menu entry's count, the
 * Dashboard's entry and the screen read the same answer (lib/approval-inbox.ts summarizes it and names where rows open).
 */
export type { ApprovalInbox, ApprovalItem, ApprovalKind } from "../../backend-node/src/approval-inbox-model";
export { approvalAddress, summarizeApprovals, type ApprovalSummary } from "../../lib/approval-inbox";

export const loadApprovalInbox = () => apiRequest<ApprovalInbox>("/api/v1/approvals/inbox");
