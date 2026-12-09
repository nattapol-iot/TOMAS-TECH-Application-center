/*
 * Projects > Plan > Person-days (owner 2026-12-09): a card per person, plan days typed, used days from the hours
 * confirmed in My Work. These render the real component and check what the person reads and what is saved.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript-api";

const require = createRequire(import.meta.url);
const modules = new Map();
function load(filename) {
  if (modules.has(filename)) return modules.get(filename).exports;
  const loaded = { exports: {} };
  modules.set(filename, loaded);
  const code = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const localRequire = (specifier) => {
    if (specifier.endsWith(".css")) return {};
    if (!specifier.startsWith(".")) return require(specifier);
    const base = path.resolve(path.dirname(filename), specifier);
    const file = [".ts", ".tsx"].map((extension) => base + extension).find((candidate) => existsSync(candidate));
    if (!file) throw new Error(`cannot resolve ${specifier} from ${filename}`);
    return load(file);
  };
  new Function("require", "module", "exports", code)(localRequire, loaded, loaded.exports);
  return loaded.exports;
}

const days = load(path.resolve("lib/plan-person-days.ts"));
const today = "2026-12-09";
const mek = { id: 45, name: "Mekkalar", email: "" };
const pit = { id: 46, name: "Pitakpong", email: "" };
const task = (id, fields) => ({
  id,
  parentId: 1,
  sortOrder: id,
  wbs: "",
  depth: 1,
  kind: "task",
  name: `Row ${id}`,
  isMilestone: false,
  visibility: "Internal",
  planStart: "2026-11-01",
  planFinish: "2026-12-31",
  planDays: 10,
  startMode: "manual",
  predecessorId: null,
  lagDays: 0,
  pics: [],
  picExternal: "",
  planManDays: 0,
  actualHours: 0,
  percentComplete: 0,
  rowVersion: `v${id}`,
  children: [],
  ...fields,
});
const tasks = [
  task(1, {
    parentId: null,
    kind: "phase",
    wbs: "2",
    name: "Requirement",
    children: [
      task(2, { wbs: "2.1", name: "Get Requirement", pics: [mek], planManDays: 53, actualHours: 320, percentComplete: 75 }),
      task(3, { wbs: "2.2", name: "Mock Up", pics: [mek], planManDays: 48, actualHours: 416, percentComplete: 100, planFinish: "2026-11-23" }),
      task(4, { wbs: "3.1", name: "API", pics: [mek, pit], planManDays: 22, actualHours: 128, percentComplete: 72, planStart: "2026-11-02" }),
      task(5, { wbs: "2.3", name: "Spec", pics: [pit], planManDays: 10, percentComplete: 20, planFinish: "2026-11-30" }),
      task(6, { wbs: "4.1.4", name: "Outsource Test", laborSource: "Outsourced", laborSupplier: "ABC Co.", peopleByDay: [2, 2, 0], planManDays: 4 }),
    ],
  }),
];

test("a card per person; used days come from confirmed hours at 8 a day, past the plan is over", () => {
  const cards = days.personDayCards(tasks, today);
  assert.deepEqual(
    cards.map((card) => [card.name, card.rows.map((row) => row.task.wbs)]),
    [
      ["Mekkalar", ["2.1", "2.2", "3.1"]],
      ["Pitakpong", ["2.3", "3.1"]],
    ],
    "outsourced rows and headings are left out; rows by start",
  );
  const mock = cards[0].rows.find((row) => row.task.wbs === "2.2");
  assert.deepEqual([mock.plan, mock.used, mock.over], [48, 52, 4]);
  const spec = cards[1].rows.find((row) => row.task.wbs === "2.3");
  assert.equal(spec.late, true, "not done and past its finish");
  // A shared row counts half for each of its two people in the card's total.
  assert.equal(cards[1].plan, 11 + 10);
  assert.deepEqual(
    days.outsourceRows(tasks).map((row) => [row.supplier, row.people, row.days, row.plan]),
    [["ABC Co.", 2, 2, 4]],
  );
  // A row the plan lists twice is one line on the card.
  assert.equal(days.personDayCards([...tasks, tasks[0].children[0]], today)[0].rows.length, 3);
  for (const [text, value] of [
    ["12", 12],
    ["1,5", 1.5],
    ["", null],
    ["-1", null],
    ["x", null],
  ])
    assert.equal(days.parsePlanDays(text), value, text);
});

test("the cards show plan, used and the over-plan red line; the outsource card reads people × days", () => {
  const { PlanPersonDays } = load(path.resolve("app/system/production/PlanPersonDays.tsx"));
  const html = renderToStaticMarkup(
    React.createElement(PlanPersonDays, {
      schedule: { projectId: 7, scheduleVersion: "s1", tasks, holidays: [], manHours: { budgetManDays: 186 } },
      canEdit: true,
      meId: 45,
      today,
      notify: () => {},
      onReload: async () => {},
      onOpenTask: () => {},
      onDaily: () => {},
      ensureMembers: async () => {},
    }),
  );
  const cards = html.split('class="ppd-card').slice(1);
  assert.equal(cards.length, 3, "two people and the outsource card");
  assert.match(cards[0], /data-person="45"/);
  // 2.2 Mock Up: 52 used of 48 planned, drawn red with its bar full and "4 days over".
  const over = cards[0].slice(cards[0].indexOf('<tr class="over">'));
  assert.match(over, /Mock Up/);
  assert.match(over, /<td class="num red">52<\/td>/);
  assert.match(over, /width:100%/);
  assert.match(cards[0], /value="53"/, "the plan days are an input to someone who may plan");
  assert.match(cards[0], /data-guide="plan\.addWork"/);
  assert.match(cards[2], /ABC Co\./);
  assert.match(cards[2], />2 × 2</);
  assert.match(html, /data-guide="plan\.personDays"/);
});

test("the plan days save the whole row as the Sheet does, only the man-days changed", async () => {
  const { PlanPersonDays } = load(path.resolve("app/system/production/PlanPersonDays.tsx"));
  const source = readFileSync(path.resolve("app/system/production/PlanPersonDays.tsx"), "utf8");
  assert.match(source, /apiRequest\(`\/api\/v1\/schedule\/tasks\/\$\{task\.id\}`, \{ method: "PUT"/);
  // Every field the server's PUT requires is carried from the row as it is (see PlanSheet.tsx's PUT body).
  for (const field of [
    "scheduleVersion",
    "rowVersion",
    "parentId",
    "sortOrder",
    "kind",
    "name",
    "isMilestone",
    "visibility",
    "planStart",
    "planDays",
    "startMode",
    "predecessorId",
    "lagDays",
    "extraLinks",
    "picUserIds",
    "picExternal",
    "planManDays",
  ])
    assert.match(source, new RegExp(`\\n    ${field}[,:]`), field);
  assert.ok(PlanPersonDays);
});

test("the card's table never squeezes: fixed columns leave the task name room, and the card scrolls instead", () => {
  const css = readFileSync(path.resolve("app/system/production/plan-person-days.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const width = (selector) => Number(new RegExp(`${selector.replace(/[.()]/g, "\\$&")} \\{\\s*width: (\\d+)px;\\s*\\}`).exec(css)?.[1]);
  const fixed = [2, 3, 4, 5, 6].map((n) => width(`.ppd-card th:nth-child(${n})`));
  assert.ok(fixed.every(Number.isFinite), "every column but the name has a width");
  const tableMin = Number(/\.ppd-card table \{[^}]*min-width: (\d+)px/.exec(css)?.[1]);
  assert.ok(tableMin - fixed.reduce((a, b) => a + b, 0) >= 150, "at its narrowest the name column keeps 150 px");
  assert.match(css, /\.ppd-card \{[^}]*overflow-x: auto/, "a narrow window scrolls the card, not the page");
  // At 1366 px the plan panel is about 1100 px wide: the table fits without scrolling.
  assert.ok(tableMin <= 1000);
});
