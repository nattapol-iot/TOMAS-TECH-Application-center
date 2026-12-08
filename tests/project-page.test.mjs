import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const source = async (path) => (await readFile(new URL(path, root), "utf8")).replace(/\r\n/g, "\n");

test("the project page's Overview is the @tomas-tc/ui boxes: the figures row and the eight boxes, and one way on to the plan (task doc 5.3)", async () => {
  const [core, kit] = await Promise.all([source("app/system/production/CoreScreens.tsx"), source("app/system/tomas-ui/ProjectOverviewBoxes.tsx")]);
  const tab = core.slice(core.indexOf("function ProjectOverviewTab("), core.indexOf("// Deleting is offered only after the API"));
  assert.match(core, /const ProjectOverviewBoxes = lazy\(\(\) => import\("\.\.\/tomas-ui\/ProjectOverviewBoxes"\)/);
  assert.match(tab, /apiRequest<PageOverview>\(`\/api\/v1\/projects\/\$\{item\.id\}\/page-overview`\)/);
  for (const key of ["dates", "headings", "hours", "purchase", "team", "documents", "payments", "activity"]) assert.match(tab, new RegExp(`key: "${key}",`), key);
  for (const key of ["progress", "slip", "follow", "hours", "milestone", "requests"]) assert.match(tab, new RegExp(`key: "${key}",`), key);
  // Purchase requests open the Cost tab only for those who see it; payments open Edit project only for writers.
  assert.match(tab, /onOpen: seesCost \? \(\) => onTab\("cost"\) : null,/);
  assert.match(tab, /onOpen: onEdit,/);
  /*
   * Key dates, Hours by discipline and Latest activity all carried the same "View the plan" button as the plan's own
   * box, with the Plan tab one click above them: four buttons to one place. The plan box keeps it, the other three
   * report what the plan holds and say so (owner 2026-12-08).
   */
  assert.strictEqual((tab.match(/onOpen: toPlan,/g) ?? []).length, 1, "only one box opens the plan");
  const headings = tab.slice(tab.indexOf('key: "headings",'), tab.indexOf('key: "dates",'));
  assert.match(headings, /onOpen: toPlan,/, "and it is the box the plan's own progress is in");
  // Money is never shown here.
  const code = tab.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  assert.doesNotMatch(code, /amount|baht|THB|฿/i);
  // A box is a kit Card keyed by data-box, never a class its own content uses (a box once became .po-dates).
  assert.match(kit, /<Card key=\{box\.key\} className=\{`gap-3 py-4\$\{box\.wide \? " md:col-span-2" : ""\}`\} data-box=\{box\.key\}>/);
  // Three columns at most and the plan box across two of them: five columns cut the heading names and their dates in half.
  assert.match(kit, /className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3" data-guide="projectPage\.boxes"/);
  // Every box's button names where it goes, and carries the box it leads from, because several lead to the plan.
  assert.match(kit, /aria-label=\{`\$\{box\.openLabel\} · \$\{box\.title\}`\}/);
  assert.doesNotMatch(tab, /openLabel: uiText\("ProjectPage\.open\.short"\)/);
  for (const mark of ["projectPage.summary", "projectPage.boxes"]) assert.ok(kit.includes(`data-guide="${mark}"`), mark);
});

test("the Cost tab: views, four figures that open them, the man-day curve, by task and by person (task doc 6.1)", async () => {
  const screen = await source("app/system/production/ProjectCostScreen.tsx");
  assert.match(screen, /const COST_VIEWS: CostView\[\] = \["overview", "tasks", "people", "bought"\];/);
  assert.match(screen, /<ProjectCostPage \{\.\.\.useProjectCostDetail\(projectId\)\} \/>/);
  // Drawn on @tomas-tc/ui (owner 2026-11-25); the breakdown by Module stays the app's, under the bought view.
  const kit = await source("app/system/tomas-ui/ProjectCostView.tsx");
  assert.match(screen, /const ProjectCostView = lazy\(\(\) => import\("\.\.\/tomas-ui\/ProjectCostView"\)/);
  assert.match(screen, /\{view === "bought" \? <ProjectCostBody \{\.\.\.cost\} \/> : null\}/);
  for (const mark of ["cost.views", "cost.cells"]) assert.ok(kit.includes(`data-guide="${mark}"`), mark);
  assert.ok(kit.includes(`guide="cost.purchaseCurve"`), "the bought curve's box carries its guide mark");
  // The confirmed line stops at today; the plan runs on.
  assert.match(kit, /if \(point\.week <= curve\.today\) doneUpTo = index;/);
  // Labor money shows only to those the model lets see it.
  assert.match(screen, /\.\.\.\(access\.laborMoney \? \[t\("Cost\.colPlannedCost"\)\] : \[\]\)/);
  const copy = await source("app/system/production/project-cost-copy.ts");
  for (const key of ["Cost.view.overview", "Cost.view.tasks", "Cost.view.people", "Cost.view.bought", "Cost.curveTitle", "Cost.noHours"]) assert.ok(copy.includes(`"${key}"`), key);
});

test("Create project as a page: head, source choice and the right-hand column on @tomas-tc/ui (task doc 5.4)", async () => {
  const core = await source("app/system/production/CoreScreens.tsx");
  const kit = await source("app/system/tomas-ui/ProjectCreateParts.tsx");
  for (const part of ["ProjectCreateHead", "ProjectCreateSource", "ProjectCreateAside"])
    assert.ok(core.includes(`const ${part} = lazy(() => import("../tomas-ui/ProjectCreateParts")`), `${part} loads with the page`);
  // The page and the dialog press the same Create, held back by the same missing fields.
  assert.match(core, /const createDisabled = busy \|\| loadingOptions \|\| missingFields\.length > 0 \|\| planIssues\.length > 0 \|\| datesInvalid;/);
  assert.match(core, /<ProjectCreateAside[\s\S]*?disabled=\{createDisabled\}[\s\S]*?onCreate=\{\(\) => void submit\(\)\}/);
  assert.match(core, /data-guide="project\.save"\s+disabled=\{createDisabled\}/, "the dialog keeps its own Create");
  for (const mark of ["projectCreate.aside", "project.save"]) assert.ok(kit.includes(`data-guide="${mark}"`), mark);
  assert.ok(kit.includes(`guide="project.source"`), "the source choice keeps its guide mark");
  assert.match(core, /<div className="project-create-page" data-guide="projectCreate\.page">/);
});
