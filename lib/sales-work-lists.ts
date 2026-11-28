/*
 * The rules the Site Visit list and My Assignments read a row with (sales lean 2026-11-28), kept apart from the screens
 * so they can be tested: what happens next on a visit, the one action a coordinator takes on a row, and the one group an
 * engineer's assignment shows under.
 */

/** The statuses a coordinator still prepares in: the visit's page offers Assign engineer, Reschedule and Record confirmation. */
export const VISIT_PREPARING = ["Tentative", "Pending Engineer Confirmation", "Pending Customer Confirmation", "Confirmed", "On Hold", "Reschedule Requested"] as const;

export type VisitRow = { status: string; engineerNames: string; engineerConfirmed: boolean; customerConfirmed: boolean };

/** What happens next on a visit, as the last part of a Sales.visitNext.* copy key. */
export function visitNextStep(visit: VisitRow): string {
  if (visit.status === "Tentative") return visit.engineerNames ? "confirm" : "assign";
  const steps: Record<string, string> = {
    "Pending Engineer Confirmation": "engineer",
    "Pending Customer Confirmation": "customer",
    Confirmed: "ready",
    "In Progress": "onsite",
    "Report Pending": "report",
    "Report Under Review": "review",
    Completed: "close",
    "On Hold": "hold",
    "Reschedule Requested": "reschedule",
    Cancelled: "cancelled",
    "Customer No-show": "noshow",
    Closed: "closed",
  };
  return steps[visit.status] ?? "open";
}

/**
 * The one action a coordinator (visit.schedule) takes on a row in preparation: Assign engineer while nobody is on it, then
 * Schedule & confirm while a confirmation is missing; none otherwise (the visit number still opens it).
 */
export function visitRowAction(visit: VisitRow, canSchedule: boolean): "assignment" | "schedule" | null {
  if (!canSchedule || !(VISIT_PREPARING as readonly string[]).includes(visit.status)) return null;
  if (!visit.engineerNames) return "assignment";
  if (!visit.engineerConfirmed || !visit.customerConfirmed) return "schedule";
  return null;
}

export type AssignmentGroup = "answer" | "today" | "report" | "upcoming" | "other";
export const ASSIGNMENT_GROUPS: readonly AssignmentGroup[] = ["answer", "today", "report", "upcoming", "other"];
export type AssignmentRow = { assignmentStatus: string; scheduledStart: string | null; reportSlaState: string };

/**
 * The one group an assignment shows under, the most pressing first: waiting for the engineer's answer, on site today, a
 * report still to send, coming up, everything else. `day` turns a moment into the business day (YYYY-MM-DD).
 */
export function assignmentGroup(row: AssignmentRow, today: string, day: (moment: string) => string): AssignmentGroup {
  if (row.assignmentStatus === "Proposed") return "answer";
  const scheduled = row.scheduledStart ? day(row.scheduledStart) : "";
  if (row.assignmentStatus === "Accepted" && scheduled === today) return "today";
  if (["overdue", "due_soon", "on_track"].includes(row.reportSlaState)) return "report";
  if (row.assignmentStatus === "Accepted" && scheduled > today) return "upcoming";
  return "other";
}
