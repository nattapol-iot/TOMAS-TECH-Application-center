import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

/*
 * Migration 145 (owner 2026-12-11): SCY (132) takes ERP customer 1381 / CUS-0459 and the duplicate 4237 goes. It must touch
 * nothing unless both records are exactly as found, and the duplicate carries no work.
 */
const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const migration = read("database/migrations/145_siam_chuyo_erp_relink.sql");

test("migration 145 is guarded, ordered and in the fresh deploy", () => {
  assert.ok(read("database/scripts/020_deploy_fresh_database.sql").includes(":r database/migrations/144_pr_line_no_quotation.sql\n:r database/migrations/145_siam_chuyo_erp_relink.sql"));
  for (const guard of [
    "id = @keep AND erp_customer_id = N'1022' AND deleted_at IS NULL",
    "id = @duplicate AND erp_customer_id = @erpKey AND deleted_at IS NULL",
    "customer_id = @erpKey AND is_active = 1",
    "dbo.inquiries WHERE customer_id = @duplicate OR end_user_customer_id = @duplicate",
    "dbo.estimates WHERE customer_id = @duplicate",
    "dbo.projects WHERE customer_id = @duplicate OR end_user_customer_id = @duplicate",
    "dbo.crm_opportunities WHERE customer_id = @duplicate",
    "dbo.customer_sites WHERE customer_id = @duplicate",
  ])
    assert.ok(migration.includes(guard), guard);
  // The duplicate lets go of the unique ERP link before SCY takes it.
  assert.ok(migration.indexOf("WHERE id = @duplicate;") < migration.indexOf("WHERE c.id = @keep;"));
  assert.match(migration, /INSERT INTO dbo\.schema_versions\(version, name\) VALUES \(145, N'Siam Chuyo ERP relink'\)/);
  assert.ok(read("database/rollback/145_siam_chuyo_erp_relink.rollback.sql").includes("DELETE FROM dbo.schema_versions WHERE version = 145;"));
});
