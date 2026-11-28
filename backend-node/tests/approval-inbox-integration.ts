// Invoked only by scripts/Test-ApprovalInboxLocalDb.ps1 against its newly created instance (latest schema, seeded by
// database/tests/approval-inbox-seed.sql). It borrows the procurement bridge: the same guarded, Windows-integrated transport.
//
// What it proves, on real roles and permissions from the migrations:
// 1. each person's inbox holds exactly the decisions the fixture puts on them, by kind, and nothing for read-only people;
// 2. each kind equals the source's own queue for that person (the PR list's waitingForMe and the Approvals badge, the
//    plan owners' day-request queue, the Resource Plan task list's canPlan rows) or is the signing inbox narrowed by the
//    document scope the sign routes enforce, and the decision routes refuse what the inbox leaves out;
// 3. a change of approvers or roles shows on the next read, and a decided PR leaves the inbox.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import sql from "mssql";
import type { Database } from "../src/db.js";
import type { AppConfig } from "../src/config.js";
import { CurrentUserService } from "../src/users.js";
import { registerErrorHandler } from "../src/errors.js";
import { registerApprovalInboxRoutes } from "../src/routes/approval-inbox.js";
import { registerPurchaseRequisitionRoutes } from "../src/routes/purchase-requisitions.js";
import { registerScheduleRoutes } from "../src/routes/schedule.js";
import { registerResourceTaskRoutes } from "../src/routes/resource-tasks.js";
import { registerSigningRoutes } from "../src/routes/signing.js";
import { registerEstimateRoutes } from "../src/routes/estimates.js";
import type { ErpGateway } from "../src/erp-purchasing.js";
import type { ApprovalInbox } from "../src/approval-inbox-model.js";

if (!/^\(localdb\)\\IoTProcCI_[a-f0-9]{16}$/.test(process.env.PROCUREMENT_TEST_SERVER ?? "")) throw Error("Private approvals LocalDB instance required");
const bridge = spawn("pwsh", ["-NoProfile", "-File", fileURLToPath(new URL("./helpers/procurement-sql-bridge.ps1", import.meta.url))], { stdio: ["pipe", "pipe", "inherit"], windowsHide: true });
const lines = createInterface({ input: bridge.stdout });
type Result = { recordset: Record<string, unknown>[]; recordsets: Record<string, unknown>[][]; output: Record<string, unknown>; rowsAffected: number[] };
const queue: { resolve: (result: Result) => void; reject: (error: Error) => void }[] = [];
lines.on("line", (line) => {
  const pending = queue.shift();
  if (!pending) return;
  try {
    const result = JSON.parse(line, (_key, value) =>
      value && typeof value === "object" && "__binary" in value ? Buffer.from(value.__binary, "base64") : value && typeof value === "object" && "__date" in value ? new Date(value.__date) : value,
    );
    if (result.error) pending.reject(Error(result.error));
    else {
      const sets = result.recordsets ?? [];
      pending.resolve({ recordset: sets[0] ?? [], recordsets: sets, output: result.output ?? {}, rowsAffected: [sets[0]?.length ?? 0] });
    }
  } catch (error) {
    pending.reject(error as Error);
  }
});
bridge.on("exit", (code) => {
  for (const pending of queue.splice(0)) pending.reject(Error(`SQL bridge exited: ${code}`));
});
function run(statement: string, request?: sql.Request, procedure = false): Promise<Result> {
  const parameters = Object.fromEntries(
    Object.entries(request?.parameters ?? {}).map(([name, p]) => {
      const type = (typeof p.type === "function" ? p.type : p.type.type) as { name: string };
      const typeName = type.name;
      return [
        name,
        {
          type: typeName,
          length: p.length === sql.MAX ? -1 : (p.length ?? (typeName === "NVarChar" ? -1 : undefined)),
          output: p.io === 2,
          ...(Buffer.isBuffer(p.value) ? { binary: p.value.toString("base64") } : { value: p.value ?? null }),
        },
      ];
    }),
  );
  return new Promise((resolve, reject) => {
    queue.push({ resolve, reject });
    bridge.stdin.write(JSON.stringify({ sql: statement, parameters, procedure }) + "\n");
  });
}
// The bridge reports result sets, not affected rows; statements whose row count the routes read end with SELECT @@ROWCOUNT.
sql.Request.prototype.query = async function (this: sql.Request, statement: string) {
  const counted = /^\s*(UPDATE|INSERT|DELETE)\b/i.test(statement) && !/\bOUTPUT\b/i.test(statement);
  const result = await run(counted ? `${statement.replace(/;\s*$/, "")}; SELECT @@ROWCOUNT affected;` : statement, this);
  if (counted) {
    const affected = Number(result.recordsets.at(-1)?.[0]?.affected ?? 0);
    return { ...result, recordset: [], recordsets: [], rowsAffected: [affected] };
  }
  return result;
} as typeof sql.Request.prototype.query;
sql.Request.prototype.execute = function (this: sql.Request, procedure: string) {
  return run(procedure, this, true);
} as typeof sql.Request.prototype.execute;
const database = {
  async query(statement: string, bind?: (q: sql.Request) => void) {
    const q = new sql.Request();
    bind?.(q);
    return q.query(statement);
  },
  async transaction<T>(fn: (tx: sql.Transaction) => Promise<T>) {
    await run("BEGIN TRANSACTION");
    try {
      const result = await fn(new sql.Transaction());
      await run("COMMIT");
      return result;
    } catch (error) {
      await run("IF @@TRANCOUNT>0 ROLLBACK");
      throw error;
    }
  },
} as unknown as Database;

// The PR routes need an ERP and mail; a decision here is a rejection, so neither is reached, and both refuse loudly if it is.
const gateway: ErpGateway = {
  async call() {
    throw Error("The approvals test does not send anything to the ERP.");
  },
};
const email = {
  async sendPurchaseRequisitionApproval() {
    return { status: "sent" as const, recipients: [] };
  },
  async sendPurchaseRequisitionDecision() {
    return { status: "sent" as const, recipients: [] };
  },
};
const config = { businessTimeZone: "Asia/Bangkok", documentStorage: { root: "unused" }, corsOrigins: [] } as unknown as AppConfig;
const users = new CurrentUserService(database);
const app = Fastify({ forceCloseConnections: true, routerOptions: { ignoreTrailingSlash: true } });
registerErrorHandler(app);
// Each request signs in by email, as Team Test does, so the roles and approver lists are read again on every request.
app.addHook("onRequest", async (request) => {
  const name = request.headers["x-test-actor"];
  if (typeof name === "string") request.identity = { mode: "TeamTest", value: `approval-ci-${name}@test.invalid`, partitionKey: "approval-ci" };
});
app.addHook("onError", async (_request, _reply, error) => {
  if (!error.statusCode || error.statusCode >= 500) console.error("Approvals test route error:", error.message);
});
registerApprovalInboxRoutes(app, config, database, users);
registerPurchaseRequisitionRoutes(app, config, database, users, { gateway, appBaseUrl: "https://eng.test" }, email as never);
registerScheduleRoutes(app, database, users, "Asia/Bangkok");
registerResourceTaskRoutes(app, database, users);
registerSigningRoutes(app, config, database, users);
registerEstimateRoutes(app, config, database, users);

type Json = Record<string, unknown> & { [key: string]: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
async function call(method: "GET" | "POST", url: string, actor: string, body?: unknown, status = 200): Promise<Json> {
  const response = await app.inject({ method, url: `/api/v1${url}`, headers: { "x-test-actor": actor }, ...(body ? { payload: body as object } : {}) });
  assert.equal(response.statusCode, status, `${method} ${url} as ${actor}: ${response.body}`);
  return response.json() as Json;
}
const inbox = async (actor: string) => (await call("GET", "/approvals/inbox", actor)) as unknown as ApprovalInbox;
const numbers = (box: ApprovalInbox, kind?: string) => box.items.filter((item) => !kind || item.kind === kind).map((item) => item.number.split(" · ")[0] ?? item.number);
const id = async (statement: string) => Number((await run(statement)).recordset[0]!.id);
const evidence: string[] = [];
const record = (line: string) => {
  evidence.push(line);
  console.log(line);
};

try {
  const PEOPLE = ["EstApprover", "OwnerApprover", "AdminApprover", "EM", "PM", "PMOther", "LeaderIoT", "LeaderMech", "Requester", "FinalApprover", "Viewer", "SalesEng"];
  // 1. Who sees what. Sources: none = decides nothing of that kind; ok = answered (an empty list is a real zero).
  const EXPECTED: Record<string, { estimate: string[] | null; purchase: string[] | null; plan: string[] | null; sign: string[] | null }> = {
    EstApprover: { estimate: ["AE-OTHER", "AE-OWN", "AE-ADM"], purchase: [], plan: null, sign: [] },
    OwnerApprover: { estimate: ["AE-OTHER", "AE-ADM"], purchase: [], plan: null, sign: [] },
    AdminApprover: { estimate: ["AE-OTHER", "AE-OWN", "AE-ADM"], purchase: [], plan: ["TASK-A", "TASK-B", "DAYS-A", "DAYS-B"], sign: null },
    EM: { estimate: null, purchase: [], plan: ["TASK-A", "TASK-B", "DAYS-A", "DAYS-B"], sign: ["ADOC-EM"] },
    PM: { estimate: null, purchase: ["APR-ROLE"], plan: ["TASK-A", "DAYS-A"], sign: [] },
    PMOther: { estimate: null, purchase: ["APR-ROLE", "APR-OWNROLE"], plan: ["TASK-B", "DAYS-B"], sign: [] },
    LeaderIoT: { estimate: null, purchase: [], plan: ["TASK-A", "DAYS-A"], sign: [] },
    LeaderMech: { estimate: null, purchase: [], plan: ["DAYS-B"], sign: [] },
    Requester: { estimate: null, purchase: [], plan: null, sign: ["ADOC-A"] },
    FinalApprover: { estimate: null, purchase: ["APR-NAMED", "APR-OWNFINAL"], plan: null, sign: [] },
    Viewer: { estimate: null, purchase: [], plan: null, sign: null },
    SalesEng: { estimate: null, purchase: null, plan: null, sign: null },
  };
  const taskA = await id(`SELECT id FROM dbo.resource_tasks WHERE title=N'TEST ONLY commissioning AP-A'`);
  const taskB = await id(`SELECT id FROM dbo.resource_tasks WHERE title=N'TEST ONLY survey AI-B'`);
  const daysA = await id(`SELECT id FROM dbo.schedule_updates WHERE comment=N'parts late'`);
  const daysB = await id(`SELECT id FROM dbo.schedule_updates WHERE comment=N'frame late'`);
  // Plan rows are named by their record so the table above reads as the fixture does.
  const planName = (number: string) =>
    number === `TASK-${taskA}` ? "TASK-A" : number === `TASK-${taskB}` ? "TASK-B" : number.endsWith(`/R-${daysA}`) ? "DAYS-A" : number.endsWith(`/R-${daysB}`) ? "DAYS-B" : number;
  const sorted = (values: string[]) => [...values].sort();
  for (const person of PEOPLE) {
    const box = await inbox(person);
    const want = EXPECTED[person]!;
    for (const kind of ["estimate", "purchase", "plan", "sign"] as const) {
      const expected = want[kind];
      assert.equal(box.sources[kind], expected === null ? "none" : "ok", `${person} ${kind} source`);
      const got = numbers(box, kind).map(kind === "plan" ? planName : (value) => value);
      assert.deepEqual(sorted(got), sorted(expected ?? []), `${person} ${kind}`);
    }
    // One row per document and decision.
    assert.equal(new Set(box.items.map((item) => item.key)).size, box.items.length, `${person} keys`);
    record(
      `PASS role fixture · ${person}: ${box.items.length} item(s) · ${Object.entries(box.sources)
        .map(([k, v]) => `${k}=${v}`)
        .join(" ")}`,
    );
  }

  // Order: overdue first (AE-OTHER due 2020-01-05), then by due date, undated last by how long they have waited.
  const admin = await inbox("AdminApprover");
  assert.deepEqual(
    admin.items.map((item) => (item.kind === "plan" ? planName(item.number) : (item.number.split(" · ")[0] ?? item.number))),
    ["AE-OTHER", "AE-OWN", "AE-ADM", "TASK-A", "TASK-B", "DAYS-A", "DAYS-B"],
  );
  const other = admin.items.find((item) => item.number.startsWith("AE-OTHER"))!;
  assert.equal(other.requester, "Requester", "the submitter from the audit trail");
  assert.equal(other.submittedAt, "2026-11-20T03:00:00.000Z");
  assert.equal(other.due, "2020-01-05");
  assert.equal(other.link.to, "estimate");
  assert.equal(other.stage, "estimate-review");
  assert.match(admin.today, /^\d{4}-\d{2}-\d{2}$/);
  const days = admin.items.find((item) => planName(item.number) === "DAYS-A")!;
  assert.equal(days.stage, "more-days");
  assert.equal(days.days, 3);
  assert.equal(days.due, null, "a day request has no due date of its own");
  assert.equal(admin.items.find((item) => planName(item.number) === "TASK-A")!.stage, "plan-change");
  assert.equal(admin.items.find((item) => planName(item.number) === "TASK-B")!.stage, "new-task");
  const sign = (await inbox("Requester")).items[0]!;
  assert.equal(sign.stage, "sign");
  assert.deepEqual([sign.stepNo, sign.stepCount, sign.due], [1, 1, "2099-03-01"]);
  record("PASS order, requester, submitted and due dates, stages and links");

  const leaderTask = await call("GET", `/resource-tasks/${taskA}/approval`, "LeaderIoT");
  assert.equal(leaderTask.id, taskA, "same-team Leader opens the exact pending proposal without project membership");
  await call("GET", `/resource-tasks/${taskA}/approval`, "LeaderMech", undefined, 403);
  await call("GET", `/resource-tasks/${taskB}/approval`, "LeaderMech", undefined, 403);
  record("PASS Resource Plan deep link: same-team Leader opens it; other-team Leader is refused");

  // 2. Parity with each source's own queue, for everyone who has that source.
  for (const person of PEOPLE) {
    const box = await inbox(person);
    if (box.sources.purchase === "ok") {
      const list = (await call("GET", "/purchase-requisitions/?waitingForMe=true", person)) as unknown as Json[];
      assert.deepEqual(sorted(numbers(box, "purchase")), sorted(list.map((pr) => String(pr.number))), `${person}: PR waitingForMe`);
      const badge = await call("GET", "/procurement/approvals/attention", person);
      assert.equal(badge.waiting, numbers(box, "purchase").length, `${person}: Approvals badge`);
    }
    if (box.sources.plan === "ok") {
      const pending = (await call("GET", "/schedule/day-requests/pending", person)) as unknown as Json[];
      const inboxDays = box.items.filter((item) => item.stage === "more-days").map((item) => Number(item.key.split(":")[2]));
      assert.deepEqual(sorted(inboxDays.map(String)), sorted(pending.map((row) => String(row.id))), `${person}: day-request queue`);
      const tasks = (await call("GET", "/resource-tasks?filter=Approval&pageSize=100", person)).items as Json[];
      const decidable = tasks.filter((task) => task.canPlan && task.pendingPlan).map((task) => String(task.id));
      const inboxTasks = box.items.filter((item) => item.link.to === "task").map((item) => String(item.link.to === "task" ? item.link.taskId : 0));
      assert.deepEqual(sorted(inboxTasks), sorted(decidable), `${person}: Resource Plan proposals they may decide`);
    }
    if (box.sources.sign === "ok") {
      const signing = await call("GET", "/signing/inbox", person);
      const listed = (signing.waitingMe as Json[]).map((step) => String(step.stepId));
      const mine = box.items.filter((item) => item.link.to === "sign").map((item) => String(item.link.to === "sign" ? item.link.stepId : 0));
      for (const step of mine) assert.ok(listed.includes(step), `${person}: sign step ${step} is in the signing inbox`);
      // What the inbox leaves out is a step the sign routes refuse: the document is outside this person's projects.
      for (const step of listed.filter((value) => !mine.includes(value))) {
        const rowVersion = ((await run(`SELECT row_version FROM dbo.sign_steps WHERE id=${Number(step)}`)).recordset[0]!.row_version as Buffer).toString("base64");
        const refused = await call("POST", `/signing/steps/${step}/return`, person, { reason: "approvals inbox parity check", rowVersion }, 403);
        record(`PASS ${person}: sign step ${step} left out, and POST /signing/steps/${step}/return answers 403 ${JSON.stringify(refused).slice(0, 120)}`);
      }
    }
  }
  record("PASS parity: PR waitingForMe + Approvals badge, day-request queue, Resource Plan canPlan proposals, signing inbox ∩ document scope");

  // The estimate routes refuse what the inbox leaves out: an owner's own estimate, and an approve holder who is not listed.
  const estimateRow = async (no: string) => {
    const row = (await run(`SELECT id,row_version FROM dbo.estimates WHERE estimate_no=N'${no}'`)).recordset[0]!;
    return { id: Number(row.id), rowVersion: (row.row_version as Buffer).toString("base64") };
  };
  const own = await estimateRow("AE-OWN");
  const ownRefused = await call("POST", `/estimates/${own.id}/approve`, "OwnerApprover", { rowVersion: own.rowVersion }, 403);
  assert.match(JSON.stringify(ownRefused), /self_approval_forbidden/);
  const notListed = await estimateRow("AE-OTHER");
  const emRefused = await call("POST", `/estimates/${notListed.id}/approve`, "EM", { rowVersion: notListed.rowVersion }, 403);
  assert.match(JSON.stringify(emRefused), /estimate_approver_required/);
  record("PASS POST /estimates/:id/approve answers 403 self_approval_forbidden (owner) and estimate_approver_required (EM, not listed)");

  // 3. Changes show on the next read. Off the approvers list: no estimates. Back on: they return.
  const estApprover = await id(`SELECT id FROM dbo.users WHERE email=N'approval-ci-EstApprover@test.invalid'`);
  await run(`DELETE dbo.estimate_approvers WHERE user_id=${estApprover}`);
  const removed = await inbox("EstApprover");
  assert.equal(removed.sources.estimate, "none");
  assert.equal(numbers(removed, "estimate").length, 0);
  await run(`INSERT dbo.estimate_approvers(user_id,sort_order) VALUES(${estApprover},1)`);
  assert.equal(numbers(await inbox("EstApprover"), "estimate").length, 3);
  // An additional role counts at once: LeaderMech given Engineering Manager answers every day request, plans every source
  // and signs the EM-role step; revoked, back to their own team's request.
  const leaderMech = await id(`SELECT id FROM dbo.users WHERE email=N'approval-ci-LeaderMech@test.invalid'`);
  await run(`INSERT dbo.user_business_roles(user_id,role_id,granted_by,reason) SELECT ${leaderMech},id,${estApprover},N'approvals inbox test' FROM dbo.roles WHERE code=N'Engineering Manager'`);
  const granted = await inbox("LeaderMech");
  assert.deepEqual(sorted(numbers(granted, "plan").map(planName)), ["DAYS-A", "DAYS-B", "TASK-A", "TASK-B"]);
  assert.deepEqual(numbers(granted, "sign"), ["ADOC-EM"]);
  await run(`UPDATE dbo.user_business_roles SET revoked_at=SYSUTCDATETIME() WHERE user_id=${leaderMech}`);
  const revoked = await inbox("LeaderMech");
  assert.deepEqual(numbers(revoked, "plan").map(planName), ["DAYS-B"]);
  assert.deepEqual(numbers(revoked, "sign"), []);
  record("PASS approver list and additional role changes show on the next read (no cache)");

  // A decided PR leaves the inbox: FinalApprover rejects APR-NAMED through the PR route itself.
  const named = await id(`SELECT id FROM dbo.mat_prs WHERE pr_no=N'APR-NAMED'`);
  await call("POST", `/purchase-requisitions/${named}/decide`, "FinalApprover", { decision: "Reject", comment: "approvals inbox test" });
  assert.deepEqual(numbers(await inbox("FinalApprover"), "purchase"), ["APR-OWNFINAL"]);
  // ...and an estimate that leaves review leaves it too.
  await run(`UPDATE dbo.estimates SET status=N'Approved' WHERE estimate_no=N'AE-ADM'`);
  assert.deepEqual(sorted(numbers(await inbox("EstApprover"), "estimate")), ["AE-OTHER", "AE-OWN"]);
  record("PASS a rejected PR and an approved estimate leave the inbox");

  // A source that fails is reported and the rest still answer: the signing tables are hidden from this session for one read.
  await run(`EXEC sp_rename N'dbo.sign_steps', N'sign_steps_hidden'`);
  try {
    const partial = await inbox("EM");
    assert.equal(partial.sources.sign, "failed");
    assert.equal(partial.sources.plan, "ok");
    assert.ok(partial.items.length > 0 && partial.items.every((item) => item.kind !== "sign"));
  } finally {
    await run(`EXEC sp_rename N'dbo.sign_steps_hidden', N'sign_steps'`);
  }
  assert.equal((await inbox("EM")).sources.sign, "ok");
  record("PASS a failing source is reported as failed while the others answer");

  console.log(`PASS approvals inbox on the LocalDB role fixture (${evidence.length} checks).`);
} finally {
  await app.close();
  bridge.stdin.end();
}
