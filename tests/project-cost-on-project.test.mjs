// Owner 2026-12-09: "เราย้ายต้นทุนไปอยู่ภายในโปรเจ็คไหม มันดูซับซ้อนและสับสนแปลกๆ" — the all-projects cost page is gone.
// Cost is read on each project's own Cost tab; the project list marks and filters the projects over or near budget.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Projects has no all-projects cost tab, and its old address opens the list", async () => {
  const app = await source("app/system/ProductionApp.tsx");
  assert.doesNotMatch(app, /ProjectCostScreen/, "the all-projects cost screen is not drawn anywhere");
  assert.doesNotMatch(app, /label: "Projects\.tabCost"/, "no Cost tab beside Overview, Plan and Punchlist");
  assert.match(app, /type ProjectTab = "portfolio" \| "schedule" \| "punchlist" \| "page" \| "create" \| "ceo";/);
  const lazy = await source("app/system/production/LazyScreens.tsx");
  assert.doesNotMatch(lazy, /ProjectCostScreen/);
  const screen = await source("app/system/production/ProjectCostScreen.tsx");
  assert.doesNotMatch(screen, /export function ProjectCostScreen/);
  assert.match(screen, /export function ProjectCostPanel/, "the project page's Cost tab stays");
});

test("an old #/projects/cost link is read as the list, not as a project numbered 'cost'", async () => {
  const app = await source("app/system/ProductionApp.tsx");
  const tabOf = app.slice(app.indexOf("const projectTabOf"), app.indexOf("type ProjectPagePlace"));
  // Rebuild the function from its source and run it on the addresses people have saved.
  const body = tabOf.replace("const projectTabOf = (hash: string): ProjectTab =>", "return (hash) =>");
  const parseScreenHash = (hash) => {
    const [view, ...path] = hash.replace(/^#\//, "").split("?")[0].split("/");
    return { view, path };
  };
  const projectTabOf = new Function("parseScreenHash", body.replace(/;\s*$/, ""))(parseScreenHash);
  assert.equal(projectTabOf("#/projects/cost"), "portfolio");
  assert.equal(projectTabOf("#/projects/cost/42"), "portfolio");
  assert.equal(projectTabOf("#/projects/plan/42"), "schedule");
  assert.equal(projectTabOf("#/projects/PJ250104/cost"), "page", "a project's own Cost tab still opens");
  assert.equal(projectTabOf("#/projects"), "portfolio");
});

test("the project list marks over / near budget for Leaders and above, and the mark opens the project's Cost tab", async () => {
  const [core, list, app] = await Promise.all([source("app/system/production/CoreScreens.tsx"), source("app/system/tomas-ui/ProjectList.tsx"), source("app/system/ProductionApp.tsx")]);
  // Only who may see cost asks for it: the shell passes seesCost with the CEO summary, both from canViewProjectCost.
  assert.match(app, /seesProjectCost \? \{ openCeoSummary: \(\) => openCeoSummary\(\), seesCost: true \} : \{\}/);
  assert.match(core, /if \(!seesCost \|\| !overview\?\.loadedAt\) return;/);
  assert.match(core, /setBudgetStates\(budgetFlags\(data\.items\)\)/);
  // The chips and the badge.
  assert.match(core, /over: \{ guide: "project\.budget\.over" \}, near: \{ guide: "project\.budget\.near" \}/);
  assert.match(core, /onOpen: openProjectPage \? \(\) => openProjectPage\(projectPageKey\(item\), "cost"\) : null/);
  assert.match(list, /data-guide="project\.budgetBadge" onClick=\{row\.budget\.onOpen\}/);
  // A budget chip and an attention chip replace each other, and Clear filters clears it.
  assert.match(core, /setBudgetFlag\(flag\);\s*setChip\(flag \? null : \(key as PortfolioChip \| null\)\);/);
  assert.match(core, /setChip\(null\);\s*setBudgetFlag\(null\);/);
});

test("a project's Cost tab says when the Estimate has no labor hours, and no share runs past 999%", async () => {
  const screen = await source("app/system/production/ProjectCostScreen.tsx");
  assert.match(screen, /const noHoursBudget = !labor\.budgetManDays;/);
  assert.match(screen, /note: t\(noHoursBudget \? "Cost\.noHoursBudget" : "Cost\.cellManDays"\)/);
  const copy = await source("app/system/production/project-cost-copy.ts");
  assert.match(copy, /"Cost\.noHoursBudget", "No labor hours in the Estimate", "ไม่มีงบชั่วโมงใน Estimate"/);
  // The share as the screen writes it, run on the figures the owner saw.
  const from = screen.indexOf("const sharePercent");
  const code = screen.slice(from, screen.indexOf("\n};", from) + 3).replace("const sharePercent = (budget: number | null, used: number | null) =>", "return (budget, used) =>");
  const sharePercent = new Function(code)();
  assert.equal(sharePercent(8, 13552), ">999%", "PJ250104: 13,552 planned hours against 8 in the Estimate");
  assert.equal(sharePercent(576, 596.48), "104%");
  assert.equal(sharePercent(null, 10), undefined);
  assert.equal(sharePercent(0, 10), undefined);
});
