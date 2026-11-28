import type { FastifyInstance, FastifyRequest } from "fastify";
import sql from "mssql";
import type { AppConfig } from "../config.js";
import type { Database } from "../db.js";
import { businessToday } from "../business-date.js";
import { dateOnly } from "../http.js";
import { ESTIMATE_APPROVERS_SQL, mapApprovers, mayDecideEstimate } from "../estimate-review.js";
import { leaderTeamOf, leaderTeamProjectSql } from "../leader-scope.js";
import { isProjectElevated } from "../project-scope.js";
import { hasRole } from "../user-roles.js";
import type { CurrentUser } from "../types.js";
import type { CurrentUserService } from "../users.js";
import { APPROVAL_KINDS, dedupeApprovals, sortApprovals, type ApprovalInbox, type ApprovalItem, type ApprovalKind, type ApprovalSourceState } from "../approval-inbox-model.js";
import { APPROVE_HELD, PR_SCOPE, WAITING_FOR_ACTOR, stepsOf } from "./purchase-requisitions.js";

type Row = Record<string, unknown>;
const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));
const optionalText = (value: unknown) => (value === null || value === undefined || value === "" ? null : String(value));
const stamp = (value: unknown): string | null => {
  if (value === null || value === undefined) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};
const day = (value: unknown) => (value === null || value === undefined ? null : dateOnly(value as Date | string));
const joined = (...parts: unknown[]) => parts.map(optionalText).filter(Boolean).join(" · ") || null;

/** The permissions the four sources read, held through any role (dbo.user_effective_permissions). */
const CODES = ["estimate.read", "procurement.read", "schedule.read", "schedule.plan", "project.read", "inquiry.read", "signing.read", "signing.sign", "signing.reject"] as const;

/*
 * Each source lists exactly what its own decision route lets this person decide now, with the same SQL or helper:
 * - estimate: POST /estimates/:id/approve and /request-revision (estimate.read, Engineering Review, mayDecideEstimate:
 *   one of the listed approvers, never on their own estimate unless Admin);
 * - purchase: the PR list's waitingForMe and the Approvals badge (procurement.read, PR_SCOPE, WAITING_FOR_ACTOR);
 * - plan: POST /resource-tasks/:id/approve|reject (schedule.read + schedule.plan, sourceAccess with planner=true and
 *   write=true), narrowed to the proposals GET /resource-tasks lists to them, since that list is where they are decided
 *   (a Leader of the project's team who is not on the project cannot open it there, so it is left out); and GET /schedule/day-requests/pending
 *   (the plan owners' day-request queue);
 * - sign: GET /signing/inbox waitingMe, narrowed by demandDocumentScope as the sign, return and reject routes are, for a
 *   holder of signing.sign or signing.reject.
 * A source that fails is reported as failed and the others still answer.
 */
export function registerApprovalInboxRoutes(app: FastifyInstance, config: AppConfig, database: Database, users: CurrentUserService): void {
  app.get("/api/v1/approvals/inbox", async (request): Promise<ApprovalInbox> => {
    const actor = await users.required(request);
    const held = new Set(
      (
        await database.query<{ code: string }>(`SELECT code FROM dbo.user_effective_permissions WHERE user_id=@actor AND code IN (SELECT value FROM OPENJSON(@codes));`, (q) =>
          q.input("actor", sql.BigInt, actor.id).input("codes", sql.NVarChar(sql.MAX), JSON.stringify(CODES)),
        )
      ).recordset.map((row) => row.code),
    );
    const sources = {} as Record<ApprovalKind, ApprovalSourceState>;
    const items: ApprovalItem[] = [];
    const readers: Record<ApprovalKind, (() => Promise<ApprovalItem[] | null>) | null> = {
      estimate: held.has("estimate.read") ? () => estimateItems(database, actor) : null,
      purchase: held.has("procurement.read") ? () => purchaseItems(database, actor) : null,
      plan: held.has("schedule.read") && held.has("schedule.plan") ? () => planItems(database, actor, held) : null,
      sign: held.has("signing.read") && (held.has("signing.sign") || held.has("signing.reject")) ? () => signItems(database, actor) : null,
    };
    const settled = await Promise.allSettled(APPROVAL_KINDS.map((kind) => readers[kind]?.() ?? Promise.resolve(null)));
    settled.forEach((outcome, index) => {
      const kind = APPROVAL_KINDS[index]!;
      if (outcome.status === "rejected") {
        sources[kind] = "failed";
        logFailure(request, kind, outcome.reason);
        return;
      }
      // null: the person decides nothing of this kind (no permission, or not a listed estimate approver).
      sources[kind] = outcome.value === null ? "none" : "ok";
      items.push(...(outcome.value ?? []));
    });
    return { asOf: new Date().toISOString(), today: businessToday(config.businessTimeZone), items: sortApprovals(dedupeApprovals(items)), sources };
  });
}

function logFailure(request: FastifyRequest, kind: ApprovalKind, reason: unknown) {
  request.log.error({ err: reason, source: kind }, "Approvals inbox: a source could not be read");
}

/** Estimates in Engineering Review this person may approve or send back; null when they are not an estimate approver. */
async function estimateItems(database: Database, actor: CurrentUser): Promise<ApprovalItem[] | null> {
  const approvers = mapApprovers((await database.query<{ id: number | string; name: string; email: string | null }>(ESTIMATE_APPROVERS_SQL)).recordset);
  if (!approvers.some((approver) => approver.id === actor.id)) return null;
  const rows = (
    await database.query<Row>(`
      SELECT e.id,e.estimate_no,e.project_name,e.owner_id,owner.name owner_name,e.revision,e.due_date,i.inquiry_no,c.name customer_name,
        submitted.occurred_at submitted_at,submitted.actor_name submitted_by
      FROM dbo.estimates e INNER JOIN dbo.inquiries i ON i.id=e.inquiry_id INNER JOIN dbo.customers c ON c.id=e.customer_id
      INNER JOIN dbo.users owner ON owner.id=e.owner_id
      OUTER APPLY(SELECT TOP(1) a.occurred_at,su.name actor_name FROM dbo.audit_log a INNER JOIN dbo.users su ON su.id=a.actor_id
        WHERE a.entity_type=N'Estimate' AND a.entity_id=e.id AND a.action=N'Submitted' AND TRY_CONVERT(int,JSON_VALUE(a.after_json,'$.revision'))=e.revision
        ORDER BY a.id DESC) submitted
      WHERE e.status=N'Engineering Review' AND e.deleted_at IS NULL AND e.archived_at IS NULL
        AND i.deleted_at IS NULL AND i.archived_at IS NULL AND i.status<>N'Cancelled';`)
  ).recordset;
  return rows
    .filter((row) => mayDecideEstimate(actor, Number(row.owner_id), approvers))
    .map((row) => ({
      key: `estimate:${Number(row.id)}:r${Number(row.revision)}`,
      kind: "estimate",
      number: `${text(row.estimate_no)} · R${Number(row.revision)}`,
      title: text(row.project_name),
      requester: text(row.submitted_by) || text(row.owner_name),
      context: joined(row.inquiry_no, row.customer_name),
      submittedAt: stamp(row.submitted_at),
      due: day(row.due_date),
      stage: "estimate-review",
      stageName: null,
      days: null,
      stepNo: null,
      stepCount: null,
      link: { to: "estimate", estimateId: Number(row.id) },
    }));
}

/** PRs whose current step waits for this person: the same rule as the PR list's waitingForMe and the Approvals badge. */
async function purchaseItems(database: Database, actor: CurrentUser): Promise<ApprovalItem[]> {
  const rows = (
    await database.query<Row>(
      `${APPROVE_HELD}
      SELECT pr.id,pr.pr_no,p.project_no,p.name project_name,ru.name requested_by_name,pr.required_date,pr.submitted_at,cs.id step_id,cs.name step_name,
        (SELECT pu.discipline+N' · '+CASE WHEN pu.drawing_no=N'' THEN N'' ELSE pu.drawing_no+N' ' END+pu.unit_name FROM dbo.project_purchase_units pu WHERE pu.id=pr.unit_id) unit_label
      FROM dbo.mat_prs pr INNER JOIN dbo.projects p ON p.id=pr.project_id INNER JOIN dbo.users ru ON ru.id=pr.requested_by
      ${stepsOf()}
      WHERE pr.deleted_at IS NULL AND ${PR_SCOPE} AND ${WAITING_FOR_ACTOR};`,
      (q) => q.input("actor", sql.BigInt, actor.id).input("elevated", sql.Bit, isProjectElevated(actor)),
    )
  ).recordset;
  return rows.map((row) => ({
    key: `purchase:${Number(row.id)}:s${Number(row.step_id)}`,
    kind: "purchase",
    number: text(row.pr_no),
    title: text(row.unit_label) || text(row.project_name),
    requester: text(row.requested_by_name),
    context: joined(row.project_no, row.project_name),
    submittedAt: stamp(row.submitted_at),
    due: day(row.required_date),
    stage: "pr-step",
    stageName: optionalText(row.step_name),
    days: null,
    stepNo: null,
    stepCount: null,
    link: { to: "purchase", prId: Number(row.id) },
  }));
}

/** Resource Plan proposals this person may approve or return, and the requests for more days they answer. */
async function planItems(database: Database, actor: CurrentUser, held: ReadonlySet<string>): Promise<ApprovalItem[]> {
  const leaderTeam = leaderTeamOf(actor);
  const tasks = (
    await database.query<Row>(
      `SELECT t.id,t.title,t.state,t.created_at,t.updated_at,proposer.name proposed_by_name,
        COALESCE(p.project_no,i.inquiry_no) reference,COALESCE(p.name,i.project_name) source_title
      FROM dbo.resource_tasks t INNER JOIN dbo.users proposer ON proposer.id=t.proposed_by
      LEFT JOIN dbo.projects p ON p.id=t.project_id LEFT JOIN dbo.inquiries i ON i.id=t.inquiry_id
      WHERE t.pending_plan IS NOT NULL AND t.state<>N'Closed'
        AND ((t.project_id IS NOT NULL AND @project=1 AND p.deleted_at IS NULL AND p.status NOT IN(N'Closed',N'Cancelled',N'Rejected')
            AND (@planner=1 OR p.manager_id=@actor OR ${leaderTeamProjectSql("p")})
            -- ...and on Team overview > Tasks, where it is decided: that list shows a project's tasks to its own people only.
            AND (@planner=1 OR p.manager_id=@actor OR p.lead_engineer_id=@actor OR EXISTS(SELECT 1 FROM dbo.project_members m WHERE m.project_id=p.id AND m.user_id=@actor)))
          OR (t.project_id IS NULL AND t.inquiry_id IS NOT NULL AND @inquiry=1 AND i.deleted_at IS NULL AND i.status NOT IN(N'Closed',N'Cancelled',N'Rejected')
            AND (@planner=1 OR i.estimate_owner_id=@actor)));`,
      (q) =>
        q
          .input("actor", sql.BigInt, actor.id)
          // resource-task-service.ts elevated(): Admin and Engineering Manager plan every source.
          .input("planner", sql.Bit, hasRole(actor, "Admin", "Engineering Manager"))
          .input("leader_team", sql.NVarChar(40), leaderTeam)
          .input("project", sql.Bit, held.has("project.read"))
          .input("inquiry", sql.Bit, held.has("inquiry.read")),
    )
  ).recordset;
  const days = (
    await database.query<Row>(
      `SELECT s.id,s.project_id,p.project_no,p.name project_name,s.task_id,t.name task_name,s.request_days,s.occurred_at,u.name actor_name
      FROM dbo.schedule_updates s
      INNER JOIN dbo.projects p ON p.id=s.project_id AND p.deleted_at IS NULL AND p.status<>N'Closed'
      INNER JOIN dbo.schedule_tasks t ON t.id=s.task_id AND t.deleted_at IS NULL
      INNER JOIN dbo.users u ON u.id=s.actor_id
      WHERE s.field=N'request' AND s.request_days>0 AND s.answer IS NULL
        AND (p.manager_id=@actor OR ${leaderTeamProjectSql("p")} OR (@answer_all=1 AND (@elevated=1 OR p.lead_engineer_id=@actor
          OR EXISTS(SELECT 1 FROM dbo.project_members m WHERE m.project_id=p.id AND m.user_id=@actor))));`,
      (q) =>
        q
          .input("actor", sql.BigInt, actor.id)
          .input("answer_all", sql.Bit, hasRole(actor, "Engineering Manager", "Admin"))
          .input("elevated", sql.Bit, isProjectElevated(actor))
          .input("leader_team", sql.NVarChar(40), leaderTeam),
    )
  ).recordset;
  return [
    ...tasks.map((row): ApprovalItem => ({
      key: `plan:task:${Number(row.id)}`,
      kind: "plan",
      number: `TASK-${Number(row.id)}`,
      title: text(row.title),
      requester: text(row.proposed_by_name),
      context: joined(row.reference, row.source_title),
      // A proposal sets updated_at; a task that has never been approved was proposed when it was created.
      submittedAt: stamp(text(row.state) === "Approved" ? row.updated_at : row.created_at),
      due: null,
      stage: text(row.state) === "Approved" ? "plan-change" : "new-task",
      stageName: null,
      days: null,
      stepNo: null,
      stepCount: null,
      link: { to: "task", taskId: Number(row.id) },
    })),
    ...days.map((row): ApprovalItem => ({
      key: `plan:days:${Number(row.id)}`,
      kind: "plan",
      number: `T-${Number(row.task_id)}/R-${Number(row.id)}`,
      title: text(row.task_name),
      requester: text(row.actor_name),
      context: joined(row.project_no, row.project_name),
      submittedAt: stamp(row.occurred_at),
      due: null,
      stage: "more-days",
      stageName: null,
      days: Number(row.request_days),
      stepNo: null,
      stepCount: null,
      link: { to: "days", projectId: Number(row.project_id), taskId: Number(row.task_id) },
    })),
  ];
}

/** Signature steps waiting for this person or a role they hold, on documents the step routes let them open. */
async function signItems(database: Database, actor: CurrentUser): Promise<ApprovalItem[]> {
  const rows = (
    await database.query<Row>(
      `SELECT s.id step_id,s.step_no,total.step_count,s.due_date,rq.created_at,rq.due_date request_due,d.id document_id,d.doc_no,d.title,f.revision_label,
        p.project_no,p.name project_name,initiator.name initiator_name
      FROM dbo.sign_steps s
      INNER JOIN dbo.sign_requests rq ON rq.id=s.request_id
      INNER JOIN dbo.signable_documents d ON d.id=rq.document_id
      INNER JOIN dbo.document_files f ON f.id=rq.document_file_id
      INNER JOIN dbo.users initiator ON initiator.id=rq.initiator_id
      LEFT JOIN dbo.projects p ON p.id=d.project_id
      CROSS APPLY(SELECT COUNT(*) step_count FROM dbo.sign_steps a2 WHERE a2.request_id=rq.id) total
      WHERE s.state=N'PENDING' AND rq.state IN(N'PENDING_SIGN',N'PARTIALLY_SIGNED') AND s.required_mark<>N'PAPER'
        AND (s.assignee_user_id=@actor OR (s.assignee_user_id IS NULL AND s.assignee_role_id IN(SELECT role_id FROM dbo.user_effective_roles WHERE user_id=@actor)))
        AND ((d.project_id IS NOT NULL AND p.deleted_at IS NULL AND (@elevated=1 OR p.manager_id=@actor OR p.lead_engineer_id=@actor
              OR EXISTS(SELECT 1 FROM dbo.project_members m WHERE m.project_id=p.id AND m.user_id=@actor) OR ${leaderTeamProjectSql("p")}))
          OR (d.project_id IS NULL AND (@elevated=1 OR d.owner_id=@actor OR EXISTS(SELECT 1 FROM dbo.sign_requests r2 INNER JOIN dbo.sign_steps s2 ON s2.request_id=r2.id
              WHERE r2.document_id=d.id AND (r2.initiator_id=@actor OR s2.assignee_user_id=@actor OR s2.decided_by=@actor)))));`,
      (q) => q.input("actor", sql.BigInt, actor.id).input("elevated", sql.Bit, isProjectElevated(actor)).input("leader_team", sql.NVarChar(40), leaderTeamOf(actor)),
    )
  ).recordset;
  return rows.map((row) => ({
    key: `sign:${Number(row.step_id)}`,
    kind: "sign",
    number: joined(row.doc_no, row.revision_label) ?? text(row.doc_no),
    title: text(row.title),
    requester: text(row.initiator_name),
    context: joined(row.project_no, row.project_name),
    submittedAt: stamp(row.created_at),
    due: day(row.due_date ?? row.request_due),
    stage: "sign",
    stageName: null,
    days: null,
    stepNo: Number(row.step_no),
    stepCount: Number(row.step_count),
    link: { to: "sign", documentId: Number(row.document_id), stepId: Number(row.step_id) },
  }));
}
