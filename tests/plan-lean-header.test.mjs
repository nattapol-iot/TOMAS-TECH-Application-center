import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

// Projects > Plan, the lean header (owner, 2026-11-18): three bands above the Gantt instead of seven, nothing removed.
const root = new URL("../", import.meta.url);
const source = async (path) => (await readFile(new URL(path, root), "utf8")).replace(/\r\n/g, "\n");
const count = (text, needle) => text.split(needle).length - 1;

test("the Plan opens on one row: a project box that searches, the plan in brief and More", async () => {
  const plan = await source("app/system/production/PlanningPricingScreens.tsx");
  assert.equal(count(plan, '<PageHeader eyebrow="PROJECT CONTROL"'), 1, "the page title stays only on the no-permission notice");
  assert.match(
    plan,
    /<div className="plan-project-picker" data-guide="plan\.project" style=\{lockedProject \? \{ display: "none" \} : undefined\}>\s*<SearchSelect\s+value=\{selectedId === null \? "" : String\(selectedId\)\}/,
  );
  assert.doesNotMatch(plan, /projectQuery|filteredProjects/, "the separate search box is gone");
  assert.match(plan, /<span className="plan-brief" aria-label=\{uiText\("Plan\.summary"\)\}>/);
  assert.doesNotMatch(plan, /className="plan-summary"/);
  assert.match(plan, /<Panel flush>\n\s*\{rows\.length \|\| sheetView \? \(?\s*<div ref=\{fullscreenRef\}/, "the panel no longer repeats the project's name");
  // Rows are added on the Sheet itself; the old Add heading button of the Team Plan Gantt is gone (2026-11-25).
  assert.doesNotMatch(plan, /data-guide="plan\.add"/);
  // Plan tools is gone (owner 2026-12-09): Excel and Refresh left, Create baseline went to Project actions.
  assert.doesNotMatch(plan, /<RowDisclosure|guide="plan\.more"|moreActions/);
});

test("Create baseline is in Project actions and the Plan opens its dialog; Expand sits on the line", async () => {
  const plan = await source("app/system/production/PlanningPricingScreens.tsx");
  const core = await source("app/system/production/CoreScreens.tsx");
  assert.match(core, /key: "baseline",\s*label: "Create baseline",\s*icon: "gitBranch" as const,\s*onSelect: \(\) => \{\s*requestPlanBaseline\(item\.id\);\s*onTab\("plan"\);/);
  // Taken before the screen's permission guard returns, so the hook runs on every render.
  assert.match(plan, /if \(!loadedPlan \|\| !takePlanBaseline\(loadedPlan\.projectId\)\) return;\s*if \(mayBaseline\) setBaselineOpen\(true\);\s*else notify/);
  assert.ok(plan.indexOf("takePlanBaseline(loadedPlan") < plan.indexOf("  if (!allowed)\n"), "the request hook sits above the early return");
  assert.match(plan, /const canBaseline = Boolean\(activeSchedule\?\.canBaseline && rows\.length\);/, "a baseline is offered only to those who may take one");
  assert.match(plan, /\{canBaseline && !lockedProject && !fullscreenActive \? \(?\s*<button[^>]*data-guide="plan\.baseline"/, "the standalone Plan keeps it as a button");
  assert.match(plan, /planDrawn && !fullscreenActive \? \(?\s*<button[^>]*data-guide="plan\.expand"/);
  assert.match(plan, /onClick=\{\(\) => void toggleFullscreen\(\)\}>\s*<Icon name="maximize" \/>\s*\{uiText\("Plan\.expand"\)\}/);
  // Expanded is remembered per person: restored once the plan is drawn, saved only after that, so the first render's
  // "not expanded" never overwrites what the person left.
  assert.match(plan, /const planExpandedStorageKey = \(userId: number\) => `tomas-tech-plan-expanded:\$\{userId\}`;/);
  assert.match(
    plan,
    /if \(expandRestored\.current \|\| !planDrawn\) return;\s*expandRestored\.current = true;\s*if \(readStored\(expandedKey\) === "1" && !fullscreenActive\) void toggleFullscreen\(\);/,
  );
  assert.match(plan, /if \(expandRestored\.current\) writeStored\(expandedKey, fullscreenActive \? "1" : "0"\);/);
  // The Gantt covers the page in full screen, More included, so the way back stays on the Gantt.
  assert.match(plan, /\{fullscreenActive \? \(?\s*<button\s+type="button"\s+className="btn ghost sm"\s+title=\{uiText\("Plan\.expandExit"\)\}/);
  assert.match(core, /export function RowDisclosure\(/);
});

test("the controls keep to one row: one range list, one fold button, and a colour key that opens on request", async () => {
  const plan = await source("app/system/production/PlanningPricingScreens.tsx");
  assert.match(plan, /<GanttToolbar\s+zoom=\{zoom\}\s+allowFit\s+compact\s+onZoom=/);
  assert.match(plan, /onClick=\{anyFolded \? expandAll : collapseAll\}\s*>/);
  assert.equal(count(plan, 'uiText("Gantt.collapseAll")'), 0, "the label flips inside one button");
  assert.match(plan, /uiText\(anyFolded \? "Expand all" : "Gantt\.collapseAll"\)/);
  assert.match(plan, /const \[legendOpen, setLegendOpen\] = useState\(\(\) => typeof window !== "undefined" && readLegendOpen\(\)\);/);
  assert.match(plan, /\{peopleView \|\| sheetView \|\| !legendOpen \? null : \(?\s*<GanttLegend baseline=/);
  assert.match(plan, /aria-expanded=\{legendOpen\} onClick=\{toggleLegend\}/);
  const gantt = await source("app/system/production/GanttChart.tsx");
  assert.match(gantt, /compact \? \(?\s*<label className="select-field gantt-zoom-select">\s*<select value=\{zoom\} aria-label=\{t\("Gantt\.zoom"\)\}/);
  assert.match(gantt, /:\s*\(?\s*<div className="chip-select" role="group" aria-label=\{t\("Gantt\.zoom"\)\}>/, "other Gantts keep a button per range");
});

test("the new words are in three languages and the guide says where things went", async () => {
  const copy = await source("app/system/production/crm-copy.ts");
  assert.match(copy, /\["Plan\.more", "More", "เพิ่มเติม", "その他"\]/);
  assert.match(copy, /\["Plan\.legendToggle", "Colour key", "คำอธิบายสี", "色の説明"\]/);
  const i18n = await source("app/system/i18n.ts");
  assert.match(i18n, /"Plan\.levelDays": \{ en: "Person-days", th: "ตารางคน-วัน", jp: "人日表" \}/);
  const guide = await source("app/system/production/guide-catalog.ts");
  assert.doesNotMatch(guide, /เครื่องมือแผนงาน|Plan tools|計画ツール/, "no guide still sends people to Plan tools");
  const step = guide.slice(guide.indexOf('target: "plan.level"'), guide.indexOf('target: "plan.level"') + 2600);
  assert.match(step, /'สร้างแผนตั้งต้น' อยู่ในเมนู 'จัดการโครงการ'/);
  assert.match(step, /Create baseline is in Project actions/);
  assert.match(step, /「プロジェクト操作」にあります/);
  // Expand left Plan tools for a button of its own, and has a step of its own in three languages.
  const expand = guide.slice(guide.indexOf('target: "plan.expand"'), guide.indexOf('target: "plan.expand"') + 1400);
  assert.match(expand, /กด 'ขยาย'[\s\S]*ย่อกลับ \(Esc\)/);
  assert.match(expand, /Press Expand[\s\S]*Collapse \(Esc\)/);
  assert.match(expand, /「拡大」[\s\S]*元に戻す \(Esc\)/);
});
