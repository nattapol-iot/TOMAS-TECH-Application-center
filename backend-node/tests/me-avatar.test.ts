import assert from "node:assert/strict";
import test from "node:test";
import Fastify from "fastify";
import type { Database } from "../src/db.js";
import { createEmployeeAvatarReader } from "../src/master-data/avatar.js";
import { createMasterDataClient } from "../src/master-data/client.js";
import type { MasterData } from "../src/master-data/services.js";
import { registerBootstrapRoutes } from "../src/routes/bootstrap.js";
import type { CurrentUserService } from "../src/users.js";

const settings = { masterDataUrl: "https://master.test/", masterDataApiKey: "key" } as Parameters<typeof createMasterDataClient>[0];

test("master data client getBinary returns image bytes, null on 404 or non-image", async () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
  const client = createMasterDataClient(settings, (async (url: string | URL | Request) => {
    const href = String(url);
    if (href.endsWith("/ok/photo")) return new Response(jpeg, { status: 200, headers: { "content-type": "image/jpeg; charset=binary" } });
    if (href.endsWith("/text/photo")) return new Response("nope", { status: 200, headers: { "content-type": "text/plain" } });
    return new Response(null, { status: 404 });
  }) as typeof fetch);
  assert.ok(client?.getBinary);
  const ok = await client.getBinary("/api/v1/employees/by-lineworks-user-id/ok/photo");
  assert.equal(ok?.contentType, "image/jpeg");
  assert.deepEqual(ok?.bytes, Buffer.from(jpeg));
  assert.equal(await client.getBinary("/api/v1/employees/by-lineworks-user-id/missing/photo"), null);
  assert.equal(await client.getBinary("/api/v1/employees/by-lineworks-user-id/text/photo"), null);
});

test("employeeAvatar reader checks master_lineworks_id first, then falls back to directory lookup by email", async () => {
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0]);
  const calls: string[] = [];
  const client = createMasterDataClient(settings, (async (url: string | URL | Request) => {
    const href = String(url);
    calls.push(href);
    if (href.includes("/api/v1/employees?limit=500")) {
      return Response.json({
        total: 1,
        limit: 500,
        items: [
          {
            lineworks_user_id: "jirameth.w",
            microsoft_email: "Jirameth@tomastc.com",
            photo_url: "/api/v1/employees/by-lineworks-user-id/jirameth.w/photo?v=abc",
          },
        ],
      });
    }
    if (href.endsWith("/by-lineworks-user-id/jirameth.w/photo?v=abc")) {
      return new Response(bytes, { status: 200, headers: { "content-type": "image/jpeg" } });
    }
    return new Response(null, { status: 404 });
  }) as typeof fetch);
  assert.ok(client);
  const reader = createEmployeeAvatarReader(client);
  const first = await reader.forUser("jirameth@tomastc.com", null);
  assert.deepEqual(first?.bytes, bytes);
  const second = await reader.forUser("jirameth@tomastc.com", null);
  assert.deepEqual(second?.bytes, bytes);
  // Directory list is cached across calls.
  assert.equal(calls.filter((u) => u.includes("/employees?limit=500")).length, 1);
});

test("GET /api/v1/me/avatar serves the master-data photo for the signed-in user or 404", async () => {
  const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
  const seen: Array<{ email: string; id: string | null | undefined }> = [];
  let masterLineworksId: string | null = "lw-user-1";
  const db = {
    query: async () => ({ recordset: masterLineworksId ? [{ master_lineworks_id: masterLineworksId }] : [] }),
  } as unknown as Database;
  const users = {
    required: async () => ({ id: 7, entraObjectId: "sub-uuid", email: "a@tomastc.com", name: "A", role: "Admin", roles: ["Admin"], department: "Eng", isActive: true }),
  } as unknown as CurrentUserService;
  const masterData = {
    employeeAvatar: {
      forUser: async (email: string, id?: string | null) => {
        seen.push({ email, id });
        return email === "a@tomastc.com" ? { bytes, contentType: "image/jpeg" } : null;
      },
    },
  } as unknown as MasterData;

  const app = Fastify();
  registerBootstrapRoutes(app, db, users, masterData);

  const hit = await app.inject({ method: "GET", url: "/api/v1/me/avatar" });
  assert.equal(hit.statusCode, 200);
  assert.equal(hit.headers["content-type"], "image/jpeg");
  assert.deepEqual(hit.rawPayload, bytes);

  masterLineworksId = null;
  const fallback = await app.inject({ method: "GET", url: "/api/v1/me/avatar" });
  assert.equal(fallback.statusCode, 200);
  assert.deepEqual(seen, [
    { email: "a@tomastc.com", id: "lw-user-1" },
    { email: "a@tomastc.com", id: undefined },
  ]);

  const noMaster = Fastify();
  registerBootstrapRoutes(noMaster, db, users, null);
  assert.equal((await noMaster.inject({ method: "GET", url: "/api/v1/me/avatar" })).statusCode, 404);
});
