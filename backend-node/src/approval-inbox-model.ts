/*
 * The unified Approvals inbox (owner design 2026-11-28, "เมนูรออนุมัติ"): one row per document and the decision waiting on
 * the signed-in person, from the four places that already decide something: Estimate Cost review, the PR approval route,
 * plan change requests (Resource Plan task proposals and requests for more days) and signature steps. The inbox never
 * decides anything itself; every row opens its source, where the module's own rule, reason and audit trail apply.
 *
 * No server code is imported here, so the screen reads the same shapes and the same order.
 */

export const APPROVAL_KINDS = ["estimate", "purchase", "plan", "sign"] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];

/** ok: the source answered (an empty list is a real zero). failed: it could not be read. none: this person decides nothing there. */
export type ApprovalSourceState = "ok" | "failed" | "none";

/**
 * The stage a row waits at. estimate-review: an estimate in Engineering Review. pr-step: the PR's current approval step,
 * named in `stageName`. plan-change / new-task: a Resource Plan proposal on an approved task, or a new task. more-days: a
 * request for more days on a project task, `days` of them. sign: a signature step, `stepNo` of `stepCount`.
 */
export type ApprovalStage = "estimate-review" | "pr-step" | "plan-change" | "new-task" | "more-days" | "sign";

/** Where a row opens: the source screen and record, so the module's own decision, reason and confirmation apply. */
export type ApprovalLink =
  | { to: "estimate"; estimateId: number }
  | { to: "purchase"; prId: number }
  | { to: "task"; taskId: number }
  | { to: "days"; projectId: number; taskId: number }
  | { to: "sign"; documentId: number; stepId: number };

export type ApprovalItem = {
  /** Kind, record and step: one row per document and decision. */
  key: string;
  kind: ApprovalKind;
  number: string;
  title: string;
  /** Who asked: the estimate's submitter, the PR's requester, the proposer, the signing request's initiator. */
  requester: string;
  /** The project or inquiry it belongs to, when it has one. */
  context: string | null;
  /** When it was sent for the decision (UTC ISO); null when the source does not record it. */
  submittedAt: string | null;
  /** The source's own due date (yyyy-mm-dd); null when it has none, shown as such. */
  due: string | null;
  stage: ApprovalStage;
  stageName: string | null;
  days: number | null;
  stepNo: number | null;
  stepCount: number | null;
  link: ApprovalLink;
};

export type ApprovalInbox = {
  asOf: string;
  /** The business date the due dates are compared with. */
  today: string;
  items: ApprovalItem[];
  sources: Record<ApprovalKind, ApprovalSourceState>;
};

/** Overdue and due first, by due date; undated after them; then the longest waiting. Every list and count reads this order. */
export function sortApprovals(items: readonly ApprovalItem[]): ApprovalItem[] {
  const far = "9999-12-31";
  return [...items].sort((a, b) => (a.due ?? far).localeCompare(b.due ?? far) || (a.submittedAt ?? far).localeCompare(b.submittedAt ?? far) || a.key.localeCompare(b.key, "en"));
}

/** One row per kind, record and step, whichever query found it first. */
export function dedupeApprovals(items: readonly ApprovalItem[]): ApprovalItem[] {
  const seen = new Set<string>();
  return items.filter((item) => (seen.has(item.key) ? false : (seen.add(item.key), true)));
}

/** Whole days from `today` to `due` (both yyyy-mm-dd): negative when overdue, null without a due date. */
export function daysUntil(due: string | null, today: string): number | null {
  if (!due) return null;
  const at = (day: string) => Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));
  return Math.round((at(due.slice(0, 10)) - at(today.slice(0, 10))) / 86_400_000);
}

/** The urgency filters of the list: overdue, due today, within 7 days, and no due date. */
export type ApprovalDueBand = "overdue" | "today" | "week" | "later" | "none";
export function dueBand(due: string | null, today: string): ApprovalDueBand {
  const days = daysUntil(due, today);
  if (days === null) return "none";
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  return days <= 7 ? "week" : "later";
}
