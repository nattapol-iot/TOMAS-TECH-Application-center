import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import sql from "mssql";
import type { Database } from "../src/db.js";
import type { AppConfig } from "../src/config.js";
import type { CurrentUserService } from "../src/users.js";
import { registerApprovalInboxRoutes } from "../src/routes/approval-inbox.js";
import { daysUntil, dedupeApprovals, dueBand, sortApprovals, type ApprovalItem } from "../src/approval-inbox-model.js";

/*
 * The route's gate and shape without a database: which sources it reads for which permissions, that a failing source is
 * reported while the others answer, and the order every list and count shares. The real SQL on real roles is proven by
 * scripts/Test-ApprovalInboxLocalDb.ps1 (tests/approval-inbox-integration.ts).
 */
type Answer = Record<string, unknown>[] | Error;
function fakeDatabase(held: string[], answers: { approvers?: Answer; estimates?: Answer; prs?: Answer; tasks?: Answer; days?: Answer; signs?: Answer }) {
  const asked: string[] = [];
  const database = {
    async query(statement: string, bind?: (request: sql.Request) => void) {
      const request = new sql.Request();
      bind?.(request);
      const which = statement.includes("user_effective_permissions WHERE user_id=@actor AND code IN")
        ? "permissions"
        : statement.includes("dbo.estimate_approvers")
          ? "approvers"
          : statement.includes("e.status=N'Engineering Review'")
            ? "estimates"
            : statement.includes("FROM dbo.mat_prs pr")
              ? "prs"
              : statement.includes("FROM dbo.resource_tasks t")
                ? "tasks"
                : statement.includes("FROM dbo.schedule_updates s")
                  ? "days"
                  : statement.includes("FROM dbo.sign_steps s")
                    ? "signs"
                    : "unknown";
      asked.push(which);
      if (which === "permissions") {
        assert.deepEqual(JSON.parse(String(request.parameters.codes?.value)).includes("signing.reject"), true);
        return { recordset: held.map((code) => ({ code })) };
      }
      const answer = answers[which as keyof typeof answers] ?? [];
      if (answer instanceof Error) throw answer;
      return { recordset: answer };
    },
  } as unknown as Database;
  return { database, asked };
}
const actor = { id: 7, name: "Somchai", email: "s@test", role: "Engineer", roles: ["Engineer"], department: "IoT Engineer Dept.", entraObjectId: "", isActive: true };
const users = {
  async required() {
    return actor;
  },
} as unknown as CurrentUserService;
const config = { businessTimeZone: "Asia/Bangkok" } as AppConfig;

async function read(database: Database) {
  const app = Fastify({ logger: false });
  registerApprovalInboxRoutes(app, config, database, users);
  try {
    const response = await app.inject({ method: "GET", url: "/api/v1/approvals/inbox" });
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  } finally {
    await app.close();
  }
}

test("someone who decides nothing gets four empty sources and no source query runs", async () => {
  const { database, asked } = fakeDatabase(["estimate.read", "signing.read"], { approvers: [{ id: 99, name: "Other", email: "" }] });
  const inbox = await read(database);
  assert.deepEqual(inbox.items, []);
  assert.deepEqual(inbox.sources, { estimate: "none", purchase: "none", plan: "none", sign: "none" });
  // estimate.read reads the approver list (not on it: none); signing.read without sign or reject reads nothing.
  assert.deepEqual(asked.sort(), ["approvers", "permissions"]);
  assert.match(inbox.today, /^\d{4}-\d{2}-\d{2}$/);
});

test("each source answers for its own permission; rows map to links and stages, overdue first", async () => {
  const { database, asked } = fakeDatabase(["estimate.read", "procurement.read", "schedule.read", "schedule.plan", "project.read", "signing.read", "signing.sign"], {
    approvers: [{ id: 7, name: "Somchai", email: "" }],
    estimates: [
      {
        id: 1,
        estimate_no: "EST-1",
        project_name: "Line",
        owner_id: 8,
        owner_name: "Owner",
        revision: 2,
        due_date: "2099-01-01",
        inquiry_no: "INQ-1",
        customer_name: "ACME",
        submitted_at: null,
        submitted_by: null,
      },
      // The approver's own estimate: mayDecideEstimate leaves it out for anyone but an Admin.
      { id: 2, estimate_no: "EST-2", project_name: "Mine", owner_id: 7, owner_name: "Somchai", revision: 0, due_date: "2000-01-01", inquiry_no: "INQ-2", customer_name: "ACME" },
    ],
    prs: [
      {
        id: 5,
        pr_no: "PR-5",
        project_no: "P-1",
        project_name: "Plant",
        requested_by_name: "Req",
        required_date: new Date("2000-02-01T00:00:00Z"),
        submitted_at: new Date("2026-11-01T00:00:00Z"),
        step_id: 9,
        step_name: "Final Approval",
        unit_label: null,
      },
    ],
    tasks: [
      { id: 3, title: "Commissioning", state: "Approved", created_at: "2026-10-01T00:00:00Z", updated_at: "2026-11-02T00:00:00Z", proposed_by_name: "Eng", reference: "P-1", source_title: "Plant" },
    ],
    days: [{ id: 4, project_id: 11, project_no: "P-1", project_name: "Plant", task_id: 12, task_name: "Wiring", request_days: 3, occurred_at: "2026-11-03T00:00:00Z", actor_name: "Eng" }],
    signs: [
      {
        step_id: 6,
        step_no: 2,
        step_count: 3,
        due_date: null,
        request_due: "2099-03-01",
        created_at: "2026-11-04T00:00:00Z",
        document_id: 13,
        doc_no: "DOC-1",
        title: "Drawing",
        revision_label: "B",
        project_no: null,
        project_name: null,
        initiator_name: "PM",
      },
    ],
  });
  const inbox = await read(database);
  assert.deepEqual(inbox.sources, { estimate: "ok", purchase: "ok", plan: "ok", sign: "ok" });
  assert.deepEqual(asked.filter((which) => which !== "permissions").sort(), ["approvers", "days", "estimates", "prs", "signs", "tasks"]);
  assert.deepEqual(
    inbox.items.map((item: ApprovalItem) => [item.key, item.stage, item.due]),
    [
      ["purchase:5:s9", "pr-step", "2000-02-01"],
      ["estimate:1:r2", "estimate-review", "2099-01-01"],
      ["sign:6", "sign", "2099-03-01"],
      ["plan:task:3", "plan-change", null],
      ["plan:days:4", "more-days", null],
    ],
  );
  const [pr, estimate, sign, task, days] = inbox.items as ApprovalItem[];
  assert.deepEqual(pr!.link, { to: "purchase", prId: 5 });
  assert.equal(pr!.stageName, "Final Approval");
  assert.equal(pr!.title, "Plant", "a PR without a Unit is titled by its project");
  assert.deepEqual(estimate!.link, { to: "estimate", estimateId: 1 });
  assert.equal(estimate!.number, "EST-1 · R2");
  assert.equal(estimate!.requester, "Owner", "no Submitted audit row: the owner asked");
  assert.equal(estimate!.context, "INQ-1 · ACME");
  assert.deepEqual(sign!.link, { to: "sign", documentId: 13, stepId: 6 });
  assert.deepEqual([sign!.stepNo, sign!.stepCount, sign!.number, sign!.context], [2, 3, "DOC-1 · B", null]);
  assert.deepEqual(task!.link, { to: "task", taskId: 3 });
  assert.equal(task!.submittedAt, "2026-11-02T00:00:00.000Z", "a proposal on an approved task was sent when it was last updated");
  assert.deepEqual(days!.link, { to: "days", projectId: 11, taskId: 12 });
  assert.equal(days!.days, 3);
});

test("a source that fails is reported as failed and the others still answer", async () => {
  const { database } = fakeDatabase(["procurement.read", "signing.read", "signing.reject"], {
    prs: new Error("timeout"),
    signs: [
      {
        step_id: 6,
        step_no: 1,
        step_count: 1,
        due_date: "2099-01-01",
        request_due: null,
        created_at: null,
        document_id: 13,
        doc_no: "DOC-1",
        title: "Drawing",
        revision_label: null,
        initiator_name: "PM",
      },
    ],
  });
  const inbox = await read(database);
  assert.deepEqual(inbox.sources, { estimate: "none", purchase: "failed", plan: "none", sign: "ok" });
  assert.deepEqual(
    inbox.items.map((item: ApprovalItem) => item.key),
    ["sign:6"],
  );
});

test("plan rows need schedule.read and schedule.plan; project and inquiry sources follow project.read and inquiry.read", async () => {
  const { database, asked } = fakeDatabase(["schedule.read"], {});
  assert.equal((await read(database)).sources.plan, "none");
  assert.ok(!asked.includes("tasks"));
  let bound: Record<string, unknown> = {};
  const planner = {
    async query(statement: string, bind?: (request: sql.Request) => void) {
      const request = new sql.Request();
      bind?.(request);
      if (statement.includes("user_effective_permissions WHERE user_id=@actor AND code IN")) return { recordset: ["schedule.read", "schedule.plan", "inquiry.read"].map((code) => ({ code })) };
      if (statement.includes("FROM dbo.resource_tasks t")) bound = Object.fromEntries(Object.entries(request.parameters).map(([name, p]) => [name, p.value]));
      return { recordset: [] };
    },
  } as unknown as Database;
  assert.equal((await read(planner)).sources.plan, "ok");
  assert.deepEqual([bound.project, bound.inquiry, bound.planner, bound.leader_team], [false, true, false, ""]);
});

test("one order for every list and count: due date, undated after, then the longest waiting", () => {
  const item = (key: string, due: string | null, submittedAt: string | null) => ({ key, due, submittedAt }) as ApprovalItem;
  const sorted = sortApprovals([item("c", null, "2026-11-02"), item("b", "2026-11-30", null), item("a", "2026-11-01", null), item("d", null, "2026-11-01"), item("e", null, null)]);
  assert.deepEqual(
    sorted.map((entry) => entry.key),
    ["a", "b", "d", "c", "e"],
  );
  assert.deepEqual(
    dedupeApprovals([item("a", null, null), item("a", "2026-01-01", null), item("b", null, null)]).map((entry) => [entry.key, entry.due]),
    [
      ["a", null],
      ["b", null],
    ],
  );
  assert.equal(daysUntil("2026-11-27", "2026-11-28"), -1);
  assert.equal(daysUntil(null, "2026-11-28"), null);
  assert.deepEqual(
    ["2026-11-27", "2026-11-28", "2026-12-05", "2026-12-06", null].map((due) => dueBand(due, "2026-11-28")),
    ["overdue", "today", "week", "later", "none"],
  );
});
