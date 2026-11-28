import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import sql from "mssql";
import { registerEstimatePriceSetRoutes, setNumber, setSourceCount, validateSetMembers } from "../src/routes/estimate-price-sets.js";
import { registerErrorHandler } from "../src/errors.js";
import type { Database } from "../src/db.js";
import type { CurrentUserService } from "../src/users.js";
const version = Buffer.from("0000000000000001", "hex");
const member = { id: 1, module: "Vision", category_code: "01", category: "Hardware", price_set_key: null, is_price_set: false, qty: 1, qty_per_set: null, owner_id: 7 };
test("set input rejects invalid quantities and mixed or nested membership", () => {
  for (const n of [0, -1, NaN, Infinity, 1.23456, 1000000001]) assert.throws(() => setNumber(n, "quantity"));
  assert.equal(setNumber(2, "quantity"), 2);
  validateSetMembers([member], [1]);
  for (const ids of [[], [1, 1], [2]]) assert.throws(() => validateSetMembers([member], ids));
  assert.throws(() => validateSetMembers([member, { ...member, id: 2, module: "Other" }], [1, 2]));
  assert.throws(() => validateSetMembers([{ ...member, price_set_key: "existing" }], [1]));
});
for (const scenario of ["create", "edit", "approved", "stale", "unassigned", "audit failure"])
  test("price set " + scenario, async (t) => {
    let committed = false,
      headers = 0,
      children = 0;
    const key = "11111111-1111-1111-1111-111111111111";
    t.mock.method(sql.Request.prototype, "query", async function (this: sql.Request, statement: string) {
      if (statement.includes("FROM dbo.estimates WITH"))
        return {
          recordset: [{ estimate_no: "EST-1", revision: 0, owner_id: 7, status: scenario === "approved" ? "Approved" : "Draft", row_version: scenario === "stale" ? Buffer.alloc(8) : version }],
        };
      if (statement.includes("FROM dbo.estimate_assignments")) return { recordset: [] };
      if (statement.includes("owner_valid")) return { recordset: [{ owner_valid: true, supplier_valid: true }] };
      if (statement.includes("SELECT * FROM dbo.cost_items WITH"))
        return {
          recordset:
            scenario === "edit"
              ? [
                  { ...member, price_set_key: key, qty: 2, qty_per_set: 1 },
                  { ...member, id: 2, price_set_key: key, is_price_set: true },
                ]
              : [member],
        };
      if (statement.includes("INSERT dbo.cost_items") && this.parameters.per_set) {
        assert.equal(this.parameters.total!.value, 6);
        assert.equal(this.parameters.code!.value, "NEW-ITEM");
        assert.match(statement, /is_price_set=1/);
        return { recordset: [] };
      }
      if (statement.includes("SET qty_per_set=@per_set")) {
        assert.equal(this.parameters.per_set!.value, 4);
        assert.equal(this.parameters.total!.value, 8);
        assert.match(statement, /price_set_key=@key AND is_price_set=0/);
        return { recordset: [] };
      }
      if (statement.includes("INSERT dbo.cost_items") || statement.includes("SET description=@name")) {
        headers++;
        assert.equal(this.parameters.price!.value, 620000);
        assert.equal(this.parameters.qty!.value, 2);
        assert.match(statement, /revision/);
        return { recordset: [] };
      }
      if (statement.includes("SET price_set_key=@key")) {
        children++;
        assert.match(statement, /unit_cost=0/);
        assert.ok(statement.includes((scenario === "edit" ? "qty_per_set" : "qty") + "*@qty"));
        return { recordset: [] };
      }
      if (statement.includes("SELECT * FROM dbo.cost_items")) return { recordset: [] };
      if (statement.includes("audit_log")) {
        if (scenario === "audit failure") throw Error("Audit unavailable");
        return { recordset: [] };
      }
      if (statement.includes("activity_events") || statement.includes("assert_estimate_totals")) return { recordset: [] };
      if (statement.includes("UPDATE dbo.estimates")) return { recordset: [{ row_version: version }] };
      throw Error("Unexpected SQL: " + statement);
    });
    const database = {
      async transaction(action: (transaction: object) => Promise<unknown>) {
        const result = await action({});
        committed = true;
        return result;
      },
    } as unknown as Database;
    const users = {
      async demandPermission() {},
      async required() {
        return { id: scenario === "unassigned" ? 8 : 7, role: "Engineer" };
      },
    } as unknown as CurrentUserService;
    const app = Fastify();
    registerErrorHandler(app);
    registerEstimatePriceSetRoutes(app, database, users);
    try {
      const response = await app.inject({
        method: "POST",
        url: "/api/v1/estimates/1/price-sets",
        payload: {
          estimateRowVersion: version.toString("base64"),
          lineIds: [1],
          ...(scenario === "edit"
            ? { components: [{ id: 1, quantityPerSet: 4, unit: "Pcs" }], newItems: [{ itemCode: "NEW-ITEM", description: "Additional component", quantityPerSet: 3, unit: "Pcs" }] }
            : {}),
          setKey: scenario === "edit" ? key : undefined,
          name: "Vision Set A",
          quantity: 2,
          unitCost: 620000,
          supplierId: 4,
          referenceNumber: "Q-123",
        },
      });
      assert.equal(response.statusCode, ["create", "edit"].includes(scenario) ? 200 : scenario === "unassigned" ? 403 : scenario === "audit failure" ? 500 : 409, response.body);
      assert.equal(committed, ["create", "edit"].includes(scenario));
      assert.equal(headers, committed || scenario === "audit failure" ? 1 : 0);
      assert.equal(children, headers);
    } finally {
      await app.close();
    }
  });

for (const failsAudit of [false, true])
  test("detach component resets price with audit, failure=" + failsAudit, async (t) => {
    let committed = false,
      detached = false;
    const key = "11111111-1111-1111-1111-111111111111";
    t.mock.method(sql.Request.prototype, "query", async function (this: sql.Request, statement: string) {
      if (statement.includes("FROM dbo.estimates WITH")) return { recordset: [{ estimate_no: "EST-1", revision: 0, owner_id: 7, status: "Draft", row_version: version }] };
      if (statement.includes("SELECT * FROM dbo.cost_items")) return { recordset: [{ ...member, price_set_key: key }] };
      if (statement.includes("SET price_set_key=NULL")) {
        detached = true;
        assert.match(statement, /unit_cost=0/);
        assert.match(statement, /header.price_set_key=@key/);
        assert.match(statement, /NOT EXISTS/);
        assert.equal(this.parameters.key!.value, key);
        return { recordset: [] };
      }
      if (statement.includes("audit_log")) {
        if (failsAudit) throw Error("Audit failed");
        return { recordset: [] };
      }
      if (statement.includes("activity_events") || statement.includes("assert_estimate_totals")) return { recordset: [] };
      if (statement.includes("UPDATE dbo.estimates")) return { recordset: [{ row_version: version }] };
      throw Error("Unexpected SQL " + statement);
    });
    const database = {
      async transaction(action: (transaction: object) => Promise<unknown>) {
        const result = await action({});
        committed = true;
        return result;
      },
    } as unknown as Database;
    const users = {
      async demandPermission() {},
      async required() {
        return { id: 7, role: "Engineer" };
      },
    } as unknown as CurrentUserService;
    const app = Fastify();
    registerErrorHandler(app);
    registerEstimatePriceSetRoutes(app, database, users);
    try {
      const response = await app.inject({ method: "POST", url: "/api/v1/estimates/1/price-set-detach", payload: { lineId: 1, estimateRowVersion: version.toString("base64") } });
      assert.equal(response.statusCode, failsAudit ? 500 : 200);
      assert.ok(detached);
      assert.equal(committed, !failsAudit);
    } finally {
      await app.close();
    }
  });
for (const scenario of ["normal", "header", "component", "fraction", "indivisible", "stale", "locked", "audit-failure"])
  test("inline quantity " + scenario, async (t) => {
    const key = "11111111-1111-1111-1111-111111111111";
    let committed = false;
    let writes = 0;
    const isMember = ["component", "indivisible"].includes(scenario),
      isHeader = scenario === "header";
    const target = { ...member, price_set_key: isMember || isHeader ? key : null, is_price_set: isHeader, row_version: scenario === "stale" ? Buffer.alloc(8) : version, qty: 2 };
    t.mock.method(sql.Request.prototype, "query", async function (this: sql.Request, statement: string) {
      if (statement.includes("FROM dbo.estimates WITH"))
        return { recordset: [{ estimate_no: "EST-1", revision: 0, owner_id: 7, status: scenario === "locked" ? "Locked" : "Draft", row_version: version }] };
      if (statement.includes("SELECT * FROM dbo.cost_items WITH") && statement.includes("id=@line")) return { recordset: [target] };
      if (statement.includes("SELECT * FROM dbo.cost_items WITH"))
        return {
          recordset: [
            { ...member, id: 2, price_set_key: key, is_price_set: true, qty: 2 },
            { ...member, price_set_key: key, is_price_set: false, qty: 6, qty_per_set: 3 },
          ],
        };
      if (statement.includes("SET qty=qty_per_set*@qty")) {
        writes++;
        assert.equal(this.parameters.qty!.value, 4);
        return { recordset: [] };
      }
      if (statement.includes("SET qty=@qty")) {
        writes++;
        assert.equal(this.parameters.qty!.value, 4);
        assert.equal(this.parameters.unit!.value, "Set");
        assert.equal(this.parameters.per_set!.value, isMember ? 2 : null);
        assert.doesNotMatch(statement, /unit_cost=/);
        return { recordset: [] };
      }
      if (statement.includes("SELECT * FROM dbo.cost_items")) return { recordset: [] };
      if (statement.includes("audit_log")) {
        if (scenario === "audit-failure") throw Error("Audit unavailable");
        return { recordset: [] };
      }
      if (statement.includes("activity_events") || statement.includes("assert_estimate_totals")) return { recordset: [] };
      if (statement.includes("UPDATE dbo.estimates")) return { recordset: [{ row_version: version }] };
      throw Error("Unexpected SQL " + statement);
    });
    const database = {
      async transaction(action: (tx: object) => Promise<unknown>) {
        const result = await action({});
        committed = true;
        return result;
      },
    } as unknown as Database;
    const users = {
      async demandPermission() {},
      async required() {
        return { id: 7, role: "Engineer" };
      },
    } as unknown as CurrentUserService;
    const app = Fastify();
    registerErrorHandler(app);
    registerEstimatePriceSetRoutes(app, database, users);
    try {
      const response = await app.inject({
        method: "PUT",
        url: "/api/v1/estimates/1/cost-items/1/quantity",
        payload: {
          estimateRowVersion: version.toString("base64"),
          lineRowVersion: version.toString("base64"),
          quantity: scenario === "fraction" ? 1.0001 : scenario === "indivisible" ? 3 : 4,
          unit: "Set",
        },
      });
      const success = ["normal", "header", "component"].includes(scenario);
      assert.equal(response.statusCode, success ? 200 : scenario === "audit-failure" ? 500 : ["stale", "locked"].includes(scenario) ? 409 : 400, response.body);
      assert.equal(committed, success);
      if (success) assert.equal(writes, isHeader ? 2 : 1);
    } finally {
      await app.close();
    }
  });
/* UX audit 2026-11-28: items from more than one supplier + quotation reference (an empty one counts) are not overwritten
   by a set save unless the page says the person confirmed the supplier and reference of the set. */
test("price set source count treats an empty supplier or reference as its own source", () => {
  assert.equal(
    setSourceCount([
      { supplier_id: 4, reference_no: "Q-1" },
      { supplier_id: 4, reference_no: " Q-1 " },
    ]),
    1,
  );
  assert.equal(
    setSourceCount([
      { supplier_id: 4, reference_no: "Q-1" },
      { supplier_id: 5, reference_no: "Q-1" },
    ]),
    2,
  );
  assert.equal(
    setSourceCount([
      { supplier_id: 4, reference_no: "Q-1" },
      { supplier_id: 4, reference_no: "" },
    ]),
    2,
  );
  assert.equal(
    setSourceCount([
      { supplier_id: 4, reference_no: "Q-1" },
      { supplier_id: null, reference_no: "Q-1" },
    ]),
    2,
  );
  assert.equal(
    setSourceCount([
      { supplier_id: null, reference_no: null },
      { supplier_id: null, reference_no: "" },
    ]),
    1,
  );
});
for (const scenario of ["mixed unconfirmed", "mixed confirmed", "same unconfirmed", "missing unconfirmed", "edit mixed unconfirmed"])
  test("price set sources " + scenario, async (t) => {
    let committed = false,
      written = false;
    const key = "11111111-1111-1111-1111-111111111111";
    const rows =
      scenario === "edit mixed unconfirmed"
        ? [
            { ...member, price_set_key: key, supplier_id: 4, reference_no: "Q-123", qty_per_set: 1 },
            { ...member, id: 2, price_set_key: key, supplier_id: 9, reference_no: "", qty_per_set: 1 },
            { ...member, id: 3, price_set_key: key, is_price_set: true },
          ]
        : scenario.startsWith("mixed")
          ? [
              { ...member, supplier_id: 4, reference_no: "Q-123" },
              { ...member, id: 2, supplier_id: 9, reference_no: null },
            ]
          : scenario.startsWith("missing")
            ? [
                { ...member, supplier_id: null, reference_no: null },
                { ...member, id: 2, supplier_id: null, reference_no: "" },
              ]
            : [
                { ...member, supplier_id: 4, reference_no: "Q-123" },
                { ...member, id: 2, supplier_id: 4, reference_no: "Q-123" },
              ];
    t.mock.method(sql.Request.prototype, "query", async function (this: sql.Request, statement: string) {
      if (statement.includes("FROM dbo.estimates WITH")) return { recordset: [{ estimate_no: "EST-1", revision: 0, owner_id: 7, status: "Draft", row_version: version }] };
      if (statement.includes("FROM dbo.estimate_assignments")) return { recordset: [] };
      if (statement.includes("owner_valid")) return { recordset: [{ owner_valid: true, supplier_valid: true }] };
      if (statement.includes("SELECT * FROM dbo.cost_items WITH")) return { recordset: rows };
      if (statement.includes("INSERT dbo.cost_items") || statement.includes("SET price_set_key=@key") || statement.includes("SET description=@name")) {
        written = true;
        return { recordset: [] };
      }
      if (statement.includes("SELECT * FROM dbo.cost_items")) return { recordset: [] };
      if (statement.includes("audit_log") || statement.includes("activity_events") || statement.includes("assert_estimate_totals")) return { recordset: [] };
      if (statement.includes("UPDATE dbo.estimates")) return { recordset: [{ row_version: version }] };
      throw Error("Unexpected SQL: " + statement);
    });
    const database = {
      async transaction(action: (transaction: object) => Promise<unknown>) {
        const result = await action({});
        committed = true;
        return result;
      },
    } as unknown as Database;
    const users = {
      async demandPermission() {},
      async required() {
        return { id: 7, role: "Engineer" };
      },
    } as unknown as CurrentUserService;
    const app = Fastify();
    registerErrorHandler(app);
    registerEstimatePriceSetRoutes(app, database, users);
    try {
      const response = await app.inject({
        method: "POST",
        url: "/api/v1/estimates/1/price-sets",
        payload: {
          estimateRowVersion: version.toString("base64"),
          lineIds: [1, 2],
          ...(scenario.startsWith("edit") ? { setKey: key } : {}),
          name: "Vision Set A",
          quantity: 1,
          unitCost: 1000,
          supplierId: 4,
          referenceNumber: "Q-123",
          ...(scenario === "mixed confirmed" ? { confirmSourceChange: true } : {}),
        },
      });
      const refused = scenario.includes("mixed unconfirmed");
      assert.equal(response.statusCode, refused ? 409 : 200, response.body);
      if (refused) assert.equal(JSON.parse(response.body).code, "price_set_source_unconfirmed");
      assert.equal(committed, !refused);
      assert.equal(written, !refused);
    } finally {
      await app.close();
    }
  });
