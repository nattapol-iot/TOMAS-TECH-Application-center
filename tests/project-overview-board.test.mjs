/*
 * A project's Overview on one screen (owner 2026-12-09). These render the real ProjectOverviewBoard and check what the
 * person sees, including the bug the first build had: a person's two rows shared one line, and the words written after
 * the first bar ran over the second bar.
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

const { ProjectOverviewBoard, groupActivity, personRows } = load(path.resolve("app/system/production/ProjectOverviewBoard.tsx"));
const today = "2026-12-09";
const task = (id, parentId, fields) => ({
  id,
  parentId,
  wbs: "",
  kind: "task",
  isMilestone: false,
  pics: [],
  planManDays: 0,
  actualHours: 0,
  percentComplete: 0,
  planStart: null,
  planFinish: null,
  ...fields,
});
const mekkalar = { id: 45, name: "Mekkalar", email: "" };
const tasks = [
  task(1, null, { kind: "phase", name: "Requirement", planStart: "2026-09-15", planFinish: "2026-11-30" }),
  task(2, null, { kind: "phase", name: "Internal Final Test", planStart: "2026-11-09", planFinish: "2026-12-31" }),
  task(3, 1, { wbs: "2.1", name: "Get Requirement", planStart: "2026-09-15", planFinish: "2026-11-20", percentComplete: 75, pics: [mekkalar], planManDays: 53, actualHours: 320 }),
  task(4, 2, { wbs: "4.1.5", name: "Full Loop Testing", planStart: "2026-12-10", planFinish: "2026-12-24", pics: [mekkalar], planManDays: 12 }),
];
const render = (overrides = {}) =>
  renderToStaticMarkup(
    React.createElement(ProjectOverviewBoard, {
      today,
      status: { items: [], pm: "Soraya", lead: "Mekkalar" },
      people: [{ id: 45, name: "Mekkalar", role: "Lead", weekHours: 24 }],
      headings: [
        { id: 1, name: "Requirement", planStart: "2026-09-15", planFinish: "2026-11-30", progress: 58, late: true },
        { id: 2, name: "Internal Final Test", planStart: "2026-11-09", planFinish: "2026-12-31", progress: 13, late: false },
      ],
      tasks,
      target: "2027-05-07",
      payments: {
        steps: [
          { key: "AFTER_PO", label: "After PO", done: true },
          { key: "GO_LIVE", label: "Go live", done: false },
        ],
        onEdit: null,
      },
      week: [{ id: 45, name: "Mekkalar", role: "Lead", weekHours: 24 }],
      activity: [],
      counts: [{ key: "issues", label: "Issues", value: 2, onOpen: () => {} }],
      error: null,
      onPlan: () => {},
      onMembers: () => {},
      ...overrides,
    }),
  );
const rowsOf = (html) =>
  html
    .split('data-gantt-row="')
    .slice(1)
    .map((chunk) => ({ key: chunk.slice(0, chunk.indexOf('"')), html: chunk }));

test("each of a person's rows has a line of its own, so no row's words run over another's bar", () => {
  const html = render();
  const lines = rowsOf(html).filter((row) => row.key.startsWith("person:45:"));
  assert.equal(lines.length, 2, "two rows, two lines");
  for (const line of lines) {
    const own = line.html.slice(0, line.html.indexOf('data-gantt-row="') === -1 ? undefined : line.html.indexOf('data-gantt-row="'));
    assert.equal((own.match(/gantt-segment/g) ?? []).length, 1, `${line.key} draws one bar`);
  }
  assert.match(lines[0].html, /class="gantt-label-main">Mekkalar</, "the name is on the first line only");
  // used/plan days: 320 confirmed hours at 8 a day is 40 of 53 days.
  assert.match(html, /2\.1 Get Requirement · 75% · 40\/53/);
  // The later row has not started: drawn pale. The earlier one is past its finish, not done: outlined late.
  assert.match(lines[1].html, /gantt-phase faded/);
  assert.match(lines[0].html, /gantt-phase late/);
});

test("a heading late against its plan is outlined red; the status line, payments and counts are drawn", () => {
  const html = render();
  const heading = rowsOf(html).find((row) => row.key === "heading:1");
  assert.match(heading.html, /gantt-segment[^"]* late"/);
  assert.match(html, /<li class="done">/, "a paid stage is filled");
  assert.match(html, /PM<\/span> <b>Soraya<\/b>/);
  assert.match(html, /<span>Issues<\/span><strong>2<\/strong>/);
});

test("a person's rows: open ones by start first, then done ones from the last 30 days, at most the limit", () => {
  const rows = [
    task(10, null, { planStart: "2026-12-20", planFinish: "2026-12-30", percentComplete: 0 }),
    task(11, null, { planStart: "2026-11-01", planFinish: "2026-12-15", percentComplete: 40 }),
    task(12, null, { planStart: "2026-10-01", planFinish: "2026-12-01", percentComplete: 100 }),
    task(13, null, { planStart: "2026-06-01", planFinish: "2026-07-01", percentComplete: 100 }),
  ];
  assert.deepEqual(
    personRows(rows, today, 5).rows.map((row) => row.id),
    [11, 10, 12],
    "work long finished is left out",
  );
  const limited = personRows(rows, today, 2);
  assert.deepEqual([limited.rows.map((row) => row.id), limited.hidden], [[11, 10], 1]);
});

test("the latest changes are one line per person and task, newest first, with how many more", () => {
  const entries = [
    { id: 9, actor: "Phan", task: "Outsource", at: "2026-12-04T08:00:00Z" },
    { id: 8, actor: "Phan", task: "Outsource", at: "2026-12-04T07:00:00Z" },
    { id: 7, actor: "Mek", task: null, at: "2026-12-03T06:00:00Z" },
    { id: 6, actor: "Phan", task: "Outsource", at: "2026-12-02T06:00:00Z" },
  ];
  const groups = groupActivity(entries, (entry) => `change ${entry.id}`, "the plan");
  assert.deepEqual(
    groups.map((group) => [group.actor, group.task, group.text, group.more]),
    [
      ["Phan", "Outsource", "change 9", 2],
      ["Mek", "the plan", "change 7", 0],
    ],
  );
});
