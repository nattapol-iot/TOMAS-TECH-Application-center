import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import type { Database } from "../src/db.js";
import type { CurrentUserService } from "../src/users.js";
import { registerModuleTemplateRoutes } from "../src/routes/module-templates.js";
import { registerEstimateCostWriteRoutes } from "../src/routes/estimate-cost-write.js";

test("template pagination totals use the same search filter as the rows", async () => {
  const app = Fastify();
  const statements: string[] = [];
  const database = {
    query: async (statement: string) => {
      statements.push(statement);
      return { recordset: statement.includes("SELECT COUNT(*) AS total") ? [{ total: 0 }] : [] };
    },
  } as unknown as Database;
  const users = { demandPermission: async () => {} } as unknown as CurrentUserService;
  registerModuleTemplateRoutes(app, database, users);
  try {
    const response = await app.inject({ method: "GET", url: "/api/v1/module-templates?search=no-match&pageSize=50" });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().total, 0);
    assert.equal(statements.length, 2);
    for (const statement of statements) assert.ok(statement.includes("@search = N'' OR t.code LIKE"));
  } finally {
    await app.close();
  }
});

test("template JSON identifiers accept frontend numbers and reject invalid values before SQL", async () => {
  const app = Fastify();
  let transactions = 0;
  const database = {
    transaction: async () => {
      transactions++;
      return { reachedTransaction: true };
    },
  } as unknown as Database;
  const users = { required: async () => ({ id: 1 }), demandPermission: async () => {} } as unknown as CurrentUserService;
  registerModuleTemplateRoutes(app, database, users);
  registerEstimateCostWriteRoutes(app, database, users);
  try {
    const cases = [
      { url: "/api/v1/estimates/1/apply-template", payload: { estimateRowVersion: "AAAAAAAAAAE=", templateId: 2, module: "Panel", modules: 3, ownerId: 1 } },
      { url: "/api/v1/module-templates/from-estimate", payload: { estimateId: 1, module: "Panel", categoryCode: "01", code: "PANEL", name: "Panel" } },
      {
        url: "/api/v1/module-templates",
        payload: { categoryCode: "01", code: "PANEL", name: "Panel", lines: [{ categoryCode: "01", itemCode: "X", description: "Hardware", supplierId: 1, quantityPerModule: 1, unit: "pcs" }] },
      },
    ];
    for (const item of cases) {
      const before = transactions;
      const response = await app.inject({ method: "POST", ...item });
      assert.equal(response.statusCode, 201, response.body);
      assert.equal(transactions, before + 1);
    }
    for (const templateId of [0, -1, 1.5, "2", null]) {
      const response = await app.inject({ method: "POST", url: cases[0]!.url, payload: { ...cases[0]!.payload, templateId } });
      assert.equal(response.statusCode, 400);
    }
    assert.equal(transactions, 3);
  } finally {
    await app.close();
  }
});

test("a template's labor package is optional, must be a positive id, and is checked before it is stored", async () => {
  const app = Fastify();
  const statements: string[] = [];
  const request = {
    input() {
      return this;
    },
    async query(statement: string) {
      statements.push(statement);
      if (statement.includes("FROM dbo.labor_packages WHERE id = @id")) return { recordset: [{ status: "Retired" }] };
      return { recordset: [{ id: 9 }] };
    },
  };
  const sqlModule = await import("mssql");
  const original = sqlModule.default.Request;
  (sqlModule.default as unknown as { Request: unknown }).Request = function () {
    return request;
  };
  const database = { transaction: async (work: (transaction: unknown) => Promise<unknown>) => work({}) } as unknown as Database;
  const users = { required: async () => ({ id: 1 }), demandPermission: async () => {} } as unknown as CurrentUserService;
  registerModuleTemplateRoutes(app, database, users);
  const payload = { categoryCode: "01", code: "PANEL", name: "Panel", lines: [{ categoryCode: "01", itemCode: "X", description: "Hardware", quantityPerModule: 1, unit: "pcs" }] };
  try {
    for (const laborPackageId of [0, -3, 1.5, "abc"]) {
      const response = await app.inject({ method: "POST", url: "/api/v1/module-templates", payload: { ...payload, laborPackageId } });
      assert.equal(response.statusCode, 400, String(laborPackageId));
    }
    const retired = await app.inject({ method: "POST", url: "/api/v1/module-templates", payload: { ...payload, laborPackageId: 4 } });
    assert.equal(retired.statusCode, 400);
    assert.match(retired.body, /retired labor package/);
    assert.ok(!statements.some((statement) => statement.includes("INSERT INTO dbo.module_templates")), "nothing is stored for a retired package");
  } finally {
    (sqlModule.default as unknown as { Request: unknown }).Request = original;
    await app.close();
  }
});

test("templates read and write their labor package link (migration 143)", async () => {
  const { readFile } = await import("node:fs/promises");
  const route = await readFile(new URL("../src/routes/module-templates.ts", import.meta.url), "utf8");
  assert.match(route, /LEFT JOIN dbo\.labor_packages lp ON lp\.id = t\.labor_package_id/);
  assert.match(route, /INSERT INTO dbo\.module_templates\(code,name,category_code,project_type,description,status,labor_package_id,created_by,updated_by\)/);
  assert.match(route, /status=@status,labor_package_id=@labor_package_id,revision=revision\+1/);
  const migration = await readFile(new URL("../../database/migrations/143_module_template_labor_package.sql", import.meta.url), "utf8");
  assert.match(migration, /ALTER TABLE dbo\.module_templates ADD labor_package_id bigint NULL/);
  assert.match(migration, /REFERENCES dbo\.labor_packages\(id\)/);
});
