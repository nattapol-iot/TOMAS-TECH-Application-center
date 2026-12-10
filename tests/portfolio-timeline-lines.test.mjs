/*
 * Projects > Timeline in the Card Schedule look (owner 2026-12-09): one short line per project, its bar coloured by
 * status with "name · %", the days past the due date hatched up to today with "N days late", and a Phases mode.
 *
 * These cases render the real GanttChart and read the real gantt.css, so they fail on what the person would see:
 * - the late tail must start on the due date and end on today, at the same place the bar's dates put it;
 * - a note must not be written on a row that draws nothing (it landed on "outside the range" in the first build);
 * - a compact line must still hold a labelled bar, and the hatched tail must sit inside the bar's height.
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

const { GanttChart } = load(path.resolve("app/system/production/GanttChart.tsx"));
const { ganttSpan, ganttPoint } = load(path.resolve("lib/gantt.ts"));
const { projectLate } = load(path.resolve("lib/project-portfolio.ts"));
const css = readFileSync(new URL("../app/system/production/gantt.css", import.meta.url), "utf8")
  .replace(/\r\n/g, "\n")
  .replace(/\/\*[\s\S]*?\*\//g, "");

const today = "2026-12-09";
/** A two-month window, a column a month, as GanttChart takes it. */
const range = {
  start: "2026-11-01",
  end: "2026-12-31",
  days: 61,
  columns: [
    { start: "2026-11-01", end: "2026-11-30", label: "Nov" },
    { start: "2026-12-01", end: "2026-12-31", label: "Dec" },
  ],
};
const render = (rows) => renderToStaticMarkup(React.createElement(GanttChart, { rows, range, today, sideHeader: "Gantt.projectColumn", label: "Gantt.portfolioLabel" }));
const leftOf = (html, className) => {
  const match = html.match(new RegExp(`class="${className}"[^>]*style="left:\\s*(?:calc\\()?([\\d.]+)%(?:[^;"]*)?;?\\s*(?:width:\\s*([\\d.]+)%)?`));
  return match ? { left: Number(match[1]), width: match[2] ? Number(match[2]) : null } : null;
};
const near = (actual, expected, message) => assert.ok(Math.abs(actual - expected) < 0.01, `${message}: ${actual} ≠ ${expected}`);

test("a project is late from its customer date, or its plan finish, to today; done, on hold and future ones are not", () => {
  assert.deepEqual(projectLate({ targetDelivery: "2026-11-24", planFinish: "2026-11-20", progress: 62, health: "Delayed" }, today), { from: "2026-11-24", days: 15 });
  assert.deepEqual(projectLate({ targetDelivery: null, planFinish: "2026-12-01", progress: "40.5", health: "At Risk" }, today), { from: "2026-12-01", days: 8 });
  assert.equal(projectLate({ targetDelivery: "2026-11-24", progress: 100, health: "On Track" }, today), null, "finished work is not late");
  assert.equal(projectLate({ targetDelivery: "2026-11-24", progress: 10, health: "On Hold" }, today), null);
  assert.equal(projectLate({ targetDelivery: "2026-12-09", progress: 10, health: "Delayed" }, today), null, "due today is not late yet");
  assert.equal(projectLate({ targetDelivery: "2027-01-10", progress: 10, health: "Delayed" }, today), null);
  assert.equal(projectLate({ targetDelivery: null, planFinish: null, progress: 0, health: "No plan" }, today), null);
});

test("a late project's line: its bar, the hatched tail from the due date to today, and 'N days late' after today", () => {
  const late = projectLate({ targetDelivery: "2026-11-24", progress: 62, health: "Delayed" }, today);
  const html = render([
    {
      key: "project:1",
      depth: 0,
      kind: "project",
      compact: true,
      label: "SIAM CEMENT · PJ260210",
      title: "PJ260210",
      tone: "red",
      start: "2026-11-02",
      finish: "2026-11-24",
      oneLane: true,
      segments: [{ key: "bar:1", start: "2026-11-02", finish: "2026-11-24", tone: "red", label: "Conveyor upgrade · 62%", color: "var(--red)", ink: "#fff", title: "bar" }],
      alerts: [{ key: "late:1", start: late.from, finish: today, tone: "overdue", title: "15 days late" }],
      note: { at: today, text: "15 days late", tone: "red" },
    },
  ]);
  assert.match(html, /class="gantt-row project compact/, "the project is one short line");
  assert.doesNotMatch(html, /gantt-label-foot|<small>/, "no second or third line under the name");
  assert.match(html, /<span>Conveyor upgrade · 62%<\/span>/, "name and % are written on the bar");

  const tail = leftOf(html, "gantt-alert overdue");
  assert.ok(tail, "the overdue tail is drawn");
  const expected = ganttSpan("2026-11-24", today, range);
  near(tail.left, expected.left, "the tail starts on the due date");
  near(tail.width, expected.width, "the tail ends on today");
  const bar = leftOf(html, "gantt-bar gantt-segment red gantt-phase");
  near(bar.left + bar.width, ganttSpan("2026-11-02", "2026-11-24", range).left + ganttSpan("2026-11-02", "2026-11-24", range).width, "the bar ends where the plan does");
  assert.ok(Math.abs(tail.left - (bar.left + bar.width)) < 100 / 61 + 0.01, "the tail joins the bar's end (within a day)");

  const note = html.match(/class="gantt-note red" style="left:calc\(([\d.]+)% \+ 6px\)">15 days late</);
  assert.ok(note, "the note is written in red");
  near(Number(note[1]), ganttPoint(today, range), "the note starts at today, after the tail");
});

test("a row that draws nothing in the window writes no note over its 'outside the range' text", () => {
  const html = render([
    {
      key: "project:2",
      depth: 0,
      kind: "project",
      compact: true,
      label: "HONDA · PJ260216",
      title: "PJ260216",
      tone: "blue",
      start: "2026-11-05",
      finish: "2026-11-20",
      oneLane: true,
      // Phases that all fell before the window, while the plan's finish is inside it.
      segments: [{ key: "p:1", start: "2026-08-01", finish: "2026-09-01", tone: "blue", label: "Design", title: "Design" }],
      note: { at: "2026-11-20", text: "100%" },
    },
  ]);
  assert.match(html, /class="gantt-undated"/);
  assert.doesNotMatch(html, /gantt-note/, "nothing drawn, so no note");
});

test("phases not reached yet are drawn pale; reached ones are not", () => {
  const html = render([
    {
      key: "project:3",
      depth: 0,
      kind: "project",
      compact: true,
      label: "DENSO",
      title: "DENSO",
      tone: "amber",
      start: "2026-11-01",
      finish: "2026-12-31",
      oneLane: true,
      segments: [
        { key: "a", start: "2026-11-01", finish: "2026-11-30", tone: "blue", label: "Design", color: "#6366f1", ink: "#fff", title: "Design" },
        { key: "b", start: "2026-12-15", finish: "2026-12-31", tone: "blue", label: "Install", color: "#16a34a", ink: "#fff", title: "Install", faded: true },
      ],
    },
  ]);
  assert.equal((html.match(/gantt-phase faded/g) ?? []).length, 1);
  assert.match(html, /gantt-phase faded[^"]*" style="[^"]*background:#16a34a/, "the future phase is the pale one");
});

/** One declaration of a rule, read from gantt.css (the last rule with exactly this selector wins, as in the browser). */
const declaration = (selector, property) => {
  const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((block) =>
    block[1]
      .trim()
      .split(/\s*,\s*/)
      .includes(selector),
  );
  const value = blocks
    .map((block) => block[2].match(new RegExp(`(?:^|;|\\n)\\s*${property}:\\s*([^;]+);`))?.[1])
    .filter(Boolean)
    .at(-1);
  assert.ok(value, `${selector} { ${property} } is in gantt.css`);
  return value.trim();
};
const px = (value) => {
  const match = value.match(/^([\d.]+)px$/);
  assert.ok(match, `${value} is in px`);
  return Number(match[1]);
};

test("a compact line still holds its labelled bar, and the late tail sits inside the bar's height", () => {
  const row = px(declaration(".gantt-row.compact", "min-height"));
  const bar = px(declaration(".gantt-bar.gantt-segment.gantt-phase", "height"));
  const tail = px(declaration(".gantt-alert.overdue", "height"));
  // GanttChart centres a labelled one-lane bar at calc(50% - 9px): it needs its height plus a few px above and below.
  assert.ok(row >= bar + 8, `a ${row}px line fits a ${bar}px bar with room`);
  assert.ok(row < px(declaration(".gantt-row.tall", "min-height")), "the line is shorter than the old project card");
  assert.ok(tail < bar, "the hatched tail is thinner than the bar it continues");
  assert.equal(declaration(".gantt-alert.overdue", "top"), `calc(50% - ${tail / 2}px)`, "the tail is centred on the bar's middle");
});
