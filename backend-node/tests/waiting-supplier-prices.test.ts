import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import type { Database } from "../src/db.js";
import type { CurrentUserService } from "../src/users.js";
import { registerPricingRoutes } from "../src/routes/pricing.js";

/* Waiting Supplier Price hung while it opened every estimate's workspace (2026-12-09). The list is now one request. */
test("waiting supplier prices come back in one query, scoped to current-revision lines with a supplier", async () => {
  const app = Fastify();
  const statements: string[] = [];
  const permissions: string[] = [];
  const database = {
    query: async (statement: string) => {
      statements.push(statement);
      return {
        recordsets: [
          [
            {
              id: 7,
              estimate_id: 3,
              estimate_no: "EST-3",
              estimate_status: "Draft",
              project_name: "Line A",
              customer_name: "ACME",
              item_code: "PLC-1",
              description: "PLC",
              brand: "B",
              model: "M",
              supplier_id: 4,
              supplier_name: "Supplier",
              qty: "2",
              unit: "pcs",
              unit_cost: "0",
              line_total: "0",
              price_source: "Manual",
              reference_no: null,
              price_date: null,
              owner_name: "Owner",
              status: "Draft",
            },
          ],
          [{ estimate_count: 12 }],
        ],
      };
    },
  } as unknown as Database;
  const users = {
    demandPermission: async (_request: unknown, code: string) => {
      permissions.push(code);
    },
  } as unknown as CurrentUserService;
  registerPricingRoutes(app, database, users);
  try {
    const response = await app.inject({ method: "GET", url: "/api/v1/pricing/waiting-supplier-prices" });
    assert.equal(response.statusCode, 200, response.body);
    assert.deepEqual(permissions, ["estimate.read"]);
    assert.equal(statements.length, 1);
    const [statement] = statements;
    assert.match(statement!, /e\.revision = ci\.revision/);
    assert.match(statement!, /ci\.supplier_id IS NOT NULL/);
    assert.match(statement!, /ci\.unit_cost <= 0 OR ci\.price_date IS NULL OR ci\.price_date < DATEADD\(day, -179/);
    assert.match(statement!, /e\.archived_at IS NULL/);
    const body = response.json();
    assert.equal(body.estimateCount, 12);
    assert.deepEqual(body.items[0], {
      id: 7,
      estimateId: 3,
      estimateNo: "EST-3",
      estimateStatus: "Draft",
      projectName: "Line A",
      customerName: "ACME",
      itemCode: "PLC-1",
      description: "PLC",
      brand: "B",
      model: "M",
      supplierId: 4,
      supplierName: "Supplier",
      quantity: 2,
      unit: "pcs",
      unitCost: 0,
      lineTotal: 0,
      priceSource: "Manual",
      referenceNumber: null,
      priceDate: null,
      ownerName: "Owner",
      lineStatus: "Draft",
    });
  } finally {
    await app.close();
  }
});

test("the Price Library reads every priced estimate line in one query, supplier optional", async () => {
  const app = Fastify();
  const statements: string[] = [];
  const database = {
    query: async (statement: string) => {
      statements.push(statement);
      return {
        recordsets: [
          [
            {
              id: 8,
              estimate_id: 3,
              estimate_no: "EST-3",
              estimate_status: "Draft",
              project_name: "Line A",
              customer_name: "ACME",
              item_code: "CBL",
              description: "Cable",
              brand: "",
              model: "",
              supplier_id: null,
              supplier_name: null,
              qty: 1,
              unit: "m",
              unit_cost: "15.5",
              line_total: "15.5",
              price_source: "Manual",
              reference_no: "Q-1",
              price_date: "2026-11-01",
              owner_name: "Owner",
              status: "Draft",
            },
          ],
          [{ estimate_count: 5 }],
        ],
      };
    },
  } as unknown as Database;
  const users = { demandPermission: async () => {} } as unknown as CurrentUserService;
  registerPricingRoutes(app, database, users);
  try {
    const response = await app.inject({ method: "GET", url: "/api/v1/pricing/estimate-prices" });
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(statements.length, 1);
    assert.match(statements[0]!, /AND ci\.unit_cost > 0/);
    assert.doesNotMatch(statements[0]!, /ci\.supplier_id IS NOT NULL/);
    const body = response.json();
    assert.equal(body.estimateCount, 5);
    assert.equal(body.items[0].supplierId, null);
    assert.equal(body.items[0].unitCost, 15.5);
    assert.equal(body.items[0].priceDate, "2026-11-01");
  } finally {
    await app.close();
  }
});
