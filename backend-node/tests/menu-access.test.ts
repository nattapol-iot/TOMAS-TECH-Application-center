import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import sql from "mssql";
import type { Database } from "../src/db.js";
import { ApiError, registerErrorHandler } from "../src/errors.js";
import { menuAccessAllows, menuAudienceMatches } from "../src/menu-access-model.js";
import { registerBootstrapRoutes } from "../src/routes/bootstrap.js";
import { menuAudienceInput, registerMenuAccessRoutes } from "../src/routes/menu-access.js";
import type { CurrentUserService } from "../src/users.js";

test("a menu accepts listed teams and levels together, with empty lists allowing any value", () => {
  const rule = { teams: ["Application Engineer Dept.", "IoT"], levels: ["L2", "L3"] };
  assert.equal(menuAudienceMatches(rule, " Application Engineer Dept.", "l2 "), true);
  assert.equal(menuAudienceMatches(rule, "IoT", "L3"), true);
  assert.equal(menuAudienceMatches(rule, "Sales", "L2"), false);
  assert.equal(menuAudienceMatches(rule, "IoT", "L1"), false);
  assert.equal(menuAudienceMatches(rule, "IoT", null), false);
  assert.equal(menuAudienceMatches({ teams: [], levels: ["L2"] }, null, "L2"), true);
  assert.equal(menuAudienceMatches({ teams: ["IoT"], levels: [] }, "IoT", null), true);
  assert.equal(menuAudienceMatches({ teams: [], levels: [] }, null, null), true);
});

test("restrictions apply to the owning menu and direct links, with Dashboard and account recovery protected", () => {
  const restricted = ["projects", "crm-opportunities", "inquiries", "monitor", "dashboard", "user-accounts"];
  for (const view of ["projects", "project-timeline", "crm-opportunities", "crm-pipeline", "sales-intake", "command-center", "fleet"]) {
    assert.equal(menuAccessAllows(view, restricted), false, view);
  }
  for (const view of ["dashboard", "user-accounts", "profile", "purchase"]) assert.equal(menuAccessAllows(view, restricted), true, view);
  assert.equal(menuAccessAllows("projects", undefined), true);
});

test("menu rules store only known audience values and require a row version on updates", () => {
  const options = { teams: ["IoT"], levels: ["L3"] };
  assert.deepEqual(menuAudienceInput({ teams: ["iot", "IoT"], levels: ["l3"], rowVersion: null }, options), {
    teams: ["IoT"],
    levels: ["L3"],
    rowVersion: null,
  });
  assert.throws(() => menuAudienceInput({ teams: ["Other"], levels: [], rowVersion: null }, options), /Unknown/);
  assert.throws(() => menuAudienceInput({ teams: [], levels: [], rowVersion: "invalid" }, options), /row version/i);
});

test("only Access Admin can list and change menu rules and protected menus cannot be targeted", async () => {
  let manage = false;
  const database = {} as Database;
  const users = {
    async demandPermission(_request: unknown, permission: string) {
      assert.equal(permission, "admin.manage_roles");
      if (!manage) throw new ApiError(403, "permission_denied", "Denied");
    },
    async required() {
      return { id: 7 };
    },
  } as unknown as CurrentUserService;
  const app = Fastify();
  registerErrorHandler(app);
  registerMenuAccessRoutes(app, database, users, ["dashboard", "projects", "user-accounts"]);
  try {
    assert.equal((await app.inject("/api/v1/admin/menu-access")).statusCode, 403);
    const put = (view: string) => app.inject({ method: "PUT", url: `/api/v1/admin/menu-access/${view}`, payload: { teams: [], levels: [], rowVersion: null } });
    assert.equal((await put("projects")).statusCode, 403);
    manage = true;
    for (const view of ["dashboard", "user-accounts", "missing"]) assert.equal((await put(view)).statusCode, 400, view);
  } finally {
    await app.close();
  }
});

test("a stale menu edit cannot update the audience or write an audit event", async (t) => {
  const version = Buffer.from("0000000000000002", "hex");
  const statements: string[] = [];
  t.mock.method(sql.Request.prototype, "query", async (statement: string) => {
    statements.push(statement);
    return { recordset: [{ id: 1, view_key: "projects", teams_json: "[]", levels_json: "[]", row_version: version }] };
  });
  const database = {
    async query() {
      return { recordset: [{ team: "IoT", level: "L3" }] };
    },
    async transaction(action: (transaction: object) => Promise<unknown>) {
      return action({});
    },
  } as unknown as Database;
  const users = {
    async demandPermission() {},
    async required() {
      return { id: 7 };
    },
  } as unknown as CurrentUserService;
  const app = Fastify();
  registerErrorHandler(app);
  registerMenuAccessRoutes(app, database, users, ["projects"]);
  try {
    const result = await app.inject({ method: "PUT", url: "/api/v1/admin/menu-access/projects", payload: { teams: ["IoT"], levels: ["L3"], rowVersion: null } });
    assert.equal(result.statusCode, 409);
    assert.equal(result.json().code, "menu_access_conflict");
    assert.equal(statements.length, 1);
    assert.match(statements[0]!, /UPDLOCK, HOLDLOCK/);
  } finally {
    await app.close();
  }
});

test("bootstrap returns only the menu exclusions for the user and leaves role permissions intact", async () => {
  const makeRule = (view: string, teams: string[], levels: string[]) => ({
    id: 1,
    view_key: view,
    teams_json: JSON.stringify(teams),
    levels_json: JSON.stringify(levels),
    row_version: Buffer.alloc(8),
  });
  const database = {
    async query() {
      return {
        recordsets: [
          [{ employee_active: true, employee_level: "L2", menu_team: "IoT" }],
          [],
          [],
          [],
          [{ code: "project.read" }],
          [],
          [makeRule("projects", ["IoT"], ["L3"]), makeRule("download", ["Sales"], []), makeRule("dashboard", ["Sales"], []), makeRule("estimates", ["IoT"], ["L2"])],
        ],
      };
    },
  } as unknown as Database;
  const users = {
    async required() {
      return { id: 7, department: "IoT" };
    },
  } as unknown as CurrentUserService;
  const app = Fastify();
  registerErrorHandler(app);
  registerBootstrapRoutes(app, database, users, null);
  try {
    const response = await app.inject("/api/v1/bootstrap");
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json().restrictedMenuViews, ["projects"]);
    assert.deepEqual(response.json().permissions, ["project.read"]);
    assert.equal("rules" in response.json(), false);
  } finally {
    await app.close();
  }
});
