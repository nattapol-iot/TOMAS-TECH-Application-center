import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const source = async (path) => (await readFile(new URL(path, root), "utf8")).replace(/\r\n/g, "\n");

test("the project page's Overview is one screen: a status line, the plan with its people, and the side column (owner 2026-12-09)", async () => {
  const [core, board] = await Promise.all([source("app/system/production/CoreScreens.tsx"), source("app/system/production/ProjectOverviewBoard.tsx")]);
  const tab = core.slice(core.indexOf("function ProjectOverviewTab("), core.indexOf("// Deleting is offered only after the API"));
  assert.match(tab, /apiRequest<PageOverview>\(`\/api\/v1\/projects\/\$\{item\.id\}\/page-overview`\)/);
  assert.match(tab, /apiRequest<ProjectSchedule>\(`\/api\/v1\/projects\/\$\{item\.id\}\/schedule`\)/);
  for (const key of ["progress", "health", "delivery", "follow", "hours", "requests"]) assert.match(tab, new RegExp(`key: "${key}",`), key);
  // Purchase requests are counted, never priced, and open nothing (owner 2026-12-09).
  assert.match(tab, /key: "purchase",[^\n]*onOpen: null \}/);
  assert.match(tab, /onEdit \}\}/, "payments are ticked in Edit project, for writers only");
  const code = tab.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  assert.doesNotMatch(code, /amount|baht|THB|฿/i, "money is never shown here");
  for (const mark of ["projectPage.summary", "projectPage.boxes"]) assert.ok(board.includes(`data-guide="${mark}"`), mark);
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
