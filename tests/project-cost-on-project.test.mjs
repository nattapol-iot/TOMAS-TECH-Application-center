// Owner 2026-12-09: "เราย้ายต้นทุนไปอยู่ภายในโปรเจ็คไหม มันดูซับซ้อนและสับสนแปลกๆ" — the all-projects cost page went first;
// then "เรายุบภาพรวมกับต้นทุนดีมั้ย เพราะเรามี Estimate cost อยู่แล้ว" and "ปุ่มของ CEO อะไรพวกนี้เอาออกไปได้เลย": the
// project page has no Cost tab and there is no CEO summary. Money is read on the Estimate and on the purchase request;
// the project page carries man-hours only. The project list still marks the projects over or near budget.
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const exists = (path) =>
  access(new URL(`../${path}`, import.meta.url)).then(
    () => true,
    () => false,
  );

test("no cost screen, no Cost tab and no CEO summary are left to draw", async () => {
  for (const gone of [
    "app/system/production/ProjectCostScreen.tsx",
    "app/system/tomas-ui/ProjectCostView.tsx",
    "app/system/production/CeoSummaryScreen.tsx",
    "app/system/tomas-ui/CeoSummary.tsx",
    "lib/ceo-summary.ts",
    "lib/ceo-workbook.ts",
  ])
    assert.equal(await exists(gone), false, `${gone} is deleted`);
  const [app, core, lazy, list, routes] = await Promise.all([
    source("app/system/ProductionApp.tsx"),
    source("app/system/production/CoreScreens.tsx"),
    source("app/system/production/LazyScreens.tsx"),
    source("app/system/tomas-ui/ProjectList.tsx"),
    source("backend-node/src/routes/projects.ts"),
  ]);
  assert.ok(app.includes('type ProjectTab = "portfolio" | "schedule" | "punchlist" | "page" | "create";'), "no ceo tab in the shell");
  assert.ok(core.includes('export const PROJECT_PAGE_TABS: readonly ProjectPageTab[] = ["overview", "plan", "issues", "documents"];'), "no Cost tab on a project");
  for (const text of [app, core, lazy, list]) assert.ok(!/CeoSummary|openCeoSummary|onCeoSummary|ProjectCostPanel|CEO\.open/.test(text), "nothing draws the CEO summary or the cost panel");
  // The API that fed them is gone too; the list's budget figures stay.
  assert.ok(!/"\/api\/v1\/projects\/:id\/cost"|"\/api\/v1\/projects\/:id\/ceo-note"|project_ceo_notes/.test(routes), "no cost detail or CEO note route");
  assert.ok(routes.includes('app.get("/api/v1/projects/cost-overview"'), "the list's budget figures stay");
});

test("saved links to the cost and CEO pages open the list or the project's Overview, not a project named 'cost'", async () => {
  const [app, core] = await Promise.all([source("app/system/ProductionApp.tsx"), source("app/system/production/CoreScreens.tsx")]);
  const parseScreenHash = (hash) => {
    const [view, ...path] = hash.replace(/^#\//, "").split("?")[0].split("/");
    return { view, path };
  };
  // Rebuild the shell's own functions from their source and run them on the addresses people have saved.
  const tabOfSource = app.slice(app.indexOf("const projectTabOf"), app.indexOf("type ProjectPagePlace"));
  const projectTabOf = new Function("parseScreenHash", tabOfSource.replace("const projectTabOf = (hash: string): ProjectTab =>", "return (hash) =>").replace(/;\s*$/, ""))(parseScreenHash);
  const tabs = JSON.parse(core.match(/export const PROJECT_PAGE_TABS: readonly ProjectPageTab\[\] = (\[[^\]]*\]);/)[1]);
  const pageOfSource = app.slice(app.indexOf("const projectPageOf"), app.indexOf("const projectPagePath"));
  const projectPageOf = new Function(
    "parseScreenHash",
    "projectTabOf",
    "PROJECT_PAGE_TABS",
    pageOfSource.replace("const projectPageOf = (hash: string): ProjectPagePlace | null =>", "return (hash) =>").replace("address.path[0]!", "address.path[0]").replace(/;\s*$/, ""),
  )(parseScreenHash, projectTabOf, tabs);

  for (const saved of ["#/projects/cost", "#/projects/cost/42", "#/projects/ceo", "#/projects/ceo/PJ250104"]) assert.equal(projectTabOf(saved), "portfolio", saved);
  assert.equal(projectTabOf("#/projects/plan/42"), "schedule");
  assert.equal(projectTabOf("#/projects"), "portfolio");
  // A project's old Cost tab link opens the project on its Overview.
  assert.deepEqual(projectPageOf("#/projects/PJ250104/cost"), { no: "PJ250104", tab: "overview" });
  assert.deepEqual(projectPageOf("#/projects/PJ250104/documents"), { no: "PJ250104", tab: "documents" });
});

test("the project list marks over / near budget for Leaders and above, and the mark opens the project", async () => {
  const [core, list, app] = await Promise.all([source("app/system/production/CoreScreens.tsx"), source("app/system/tomas-ui/ProjectList.tsx"), source("app/system/ProductionApp.tsx")]);
  const has = (text, part, why) => assert.ok(text.includes(part), why ?? part);
  // Only who may see cost asks for it (canViewProjectCost).
  has(app, "{...(seesProjectCost ? { seesCost: true } : {})}");
  has(core, "if (!seesCost || !overview?.loadedAt) return;");
  has(core, "setBudgetStates(budgetFlags(data.items))");
  has(core, 'over: { guide: "project.budget.over" }, near: { guide: "project.budget.near" }');
  has(core, "onOpen: openProjectPage ? () => openProjectPage(projectPageKey(item)) : null", "the badge opens the project's Overview");
  has(list, 'data-guide="project.budgetBadge" onClick={row.budget.onOpen}');
  // A budget chip and an attention chip replace each other, and Clear filters clears it.
  assert.ok(/setBudgetFlag\(flag\);\s*setChip\(flag \? null : \(key as PortfolioChip \| null\)\);/.test(core));
  assert.ok(/setChip\(null\);\s*setBudgetFlag\(null\);/.test(core));
});

test("the Overview counts purchase requests but opens no cost from them", async () => {
  const core = await source("app/system/production/CoreScreens.tsx");
  const overview = core.slice(core.indexOf("function ProjectOverviewTab"));
  // The Overview's count tiles (owner 2026-12-09): purchase requests are a number that opens nothing.
  const purchase = overview.slice(overview.indexOf('key: "purchase"'), overview.indexOf('key: "issues"'));
  assert.match(purchase, /onOpen: null \}/);
  assert.ok(!overview.slice(0, overview.indexOf("\n}\n")).includes("seesCost"));
});
