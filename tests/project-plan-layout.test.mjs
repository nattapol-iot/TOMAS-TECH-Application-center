/*
 * Projects > Plan collapsed to an empty page (PJ260218, 2026-12-08): the rows were in the DOM, and every box from
 * .project-page down to .plan-sheet measured 0 (.plan-sheet was left at its 1 px top border).
 *
 * Cause: the desktop sheet is laid out as one scroll surface — the window holds the page and only the sheet's rows
 * scroll — and that is built by giving every box between the page and the sheet `flex: 1 1 0`. The Projects frame
 * ".pg-skin.pg-screen.project-v2" (ProjectScope.tsx) was not in the rule's selector list, so it sized itself to its
 * content; its only child reports a flex base size of 0, so the frame measured 0 and passed 0 on down.
 *
 * This test does not look for a class name. It builds the box chain the screens really render (each link proven
 * against its source file), reads the rule out of plan-sheet.css, matches the real selectors against that chain, and
 * runs the flex pass that collapsed. A box dropped out of the chain, or a frame added around the page later, makes the
 * pass return 0 and fails here. The last case checks the pass itself still reports the original collapse, so a change
 * that quietly makes it always pass cannot hide behind it.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const source = async (path) => (await readFile(new URL(path, root), "utf8")).replace(/\r\n/g, "\n");

/* ------------------------------------------------------------------ a very small DOM, selector engine and flex pass */

/** The chain is one box per level, so a node is its classes plus its child. */
const buildChain = (levels) => {
  const nodes = levels.map((level) => ({ ...level, classes: level.classes.split(" "), children: [], parent: null }));
  nodes.forEach((node, index) => {
    if (index === 0) return;
    node.parent = nodes[index - 1];
    nodes[index - 1].children.push(node);
  });
  return nodes;
};

const descendants = (node) => node.children.flatMap((child) => [child, ...descendants(child)]);
const ancestors = (node) => (node.parent ? [node.parent, ...ancestors(node.parent)] : []);

/** `.a.b`, `*`, and `:has(...)`; enough for the selectors this rule is written with. */
const parseCompound = (text) => {
  const has = [];
  const rest = text.replace(/:has\(([^()]*)\)/g, (_, inner) => {
    has.push(inner.trim());
    return "";
  });
  return { classes: [...rest.matchAll(/\.([A-Za-z0-9_-]+)/g)].map((match) => match[1]), has };
};

/** A selector as its compounds and the combinator before each: `.page > .x .y` → [.page, > .x, (space) .y]. */
const parseSelector = (selector) => {
  const steps = [];
  let combinator = " ";
  let buffer = "";
  let depth = 0;
  const push = () => {
    if (buffer.trim()) steps.push({ combinator, compound: parseCompound(buffer.trim()) });
    buffer = "";
  };
  for (const character of selector.trim()) {
    if (character === "(") depth += 1;
    if (character === ")") depth -= 1;
    if (depth === 0 && (character === " " || character === ">")) {
      if (character === ">") {
        push();
        combinator = ">";
      } else if (buffer.trim()) {
        push();
        combinator = " ";
      }
      continue;
    }
    buffer += character;
  }
  push();
  return steps;
};

const matchesCompound = (node, compound) =>
  compound.classes.every((name) => node.classes.includes(name)) &&
  // The chain is a single line of boxes, so "somewhere below me" is all `:has()` has to decide here.
  compound.has.every((inner) => descendants(node).some((candidate) => matches(candidate, inner)));

function matches(node, selector) {
  const steps = parseSelector(selector);
  let current = node;
  if (!matchesCompound(current, steps[steps.length - 1].compound)) return false;
  // steps[index].combinator is the one written before that compound, so it is what ties it to the compound before it.
  for (let index = steps.length - 1; index > 0; index -= 1) {
    const before = steps[index - 1].compound;
    if (steps[index].combinator === ">") {
      current = current.parent;
      if (!current || !matchesCompound(current, before)) return false;
    } else {
      const found = ancestors(current).find((candidate) => matchesCompound(candidate, before));
      if (!found) return false;
      current = found;
    }
  }
  return true;
}

/** Every rule of one `@media` block, as selectors plus declarations. */
const mediaRules = (css, query) => {
  const start = css.indexOf(query);
  assert.notStrictEqual(start, -1, `the media query ${query} is gone from plan-sheet.css`);
  let depth = 0;
  let end = start;
  for (let index = css.indexOf("{", start); index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    if (css[index] === "}") depth -= 1;
    if (depth === 0) {
      end = index;
      break;
    }
  }
  const body = css.slice(css.indexOf("{", start) + 1, end);
  return [...body.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({
    selectors: match[1]
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean),
    declarations: Object.fromEntries(
      match[2]
        .split(";")
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => [part.slice(0, part.indexOf(":")).trim(), part.slice(part.indexOf(":") + 1).trim()]),
    ),
  }));
};

const computed = (node, rules) => {
  const style = {};
  for (const rule of rules) if (rule.selectors.some((selector) => matches(node, selector))) Object.assign(style, rule.declarations);
  return style;
};

/**
 * The flex pass that collapsed, in the one direction that matters: down the column.
 * - a box that fills (`flex: 1 1 0` under a flex column of known height) takes the height left to it;
 * - a box that does not fill sizes to its content, and a child laid out from `flex-basis: 0` offers it nothing;
 * - the leaf is the scroll area: it keeps at least its `min-height`.
 */
const layout = (chain, rules, viewport, rootStyle = {}) => {
  const styles = chain.map((node) => ({ ...(node.root ? rootStyle : {}), ...computed(node, rules) }));
  /** Laid out from a base size of 0: it takes the height it is given, and offers nothing back to a box that asks. */
  const fromZero = (index) => /^1 1 0/.test(styles[index]?.flex ?? "");
  const heights = new Map();
  let available = viewport;
  for (const [index, node] of chain.entries()) {
    const style = styles[index];
    const parent = styles[index - 1];
    if (node.root) {
      heights.set(node.name, viewport);
      style.definite = true;
      continue;
    }
    const inAColumn = parent.display === "flex" && parent["flex-direction"] === "column";
    if (fromZero(index) && inAColumn && parent.definite) {
      available = Math.max(0, available - (node.reserve ?? 0));
      heights.set(node.name, available);
      style.definite = true;
    } else if (fromZero(index)) {
      // A base size of 0 under a box that sizes itself to its content: there is nothing to lay out.
      heights.set(node.name, 0);
      style.definite = true;
      available = 0;
    } else {
      // Sizes to its content, so what its child offers is all it can measure.
      const floor = Number.parseInt(style["min-height"] ?? "0", 10) || 0;
      const content = fromZero(index + 1) ? 0 : available;
      available = Math.max(content, floor);
      heights.set(node.name, available);
      style.definite = content === 0;
    }
  }
  return heights;
};

/* ------------------------------------------------------- the chain the Projects screens really build, link by link */

/** What globals.css gives .main, checked in the first case below. */
const MAIN_STYLE = { display: "flex", "flex-direction": "column" };

/*
 * reserve is what each box spends on something other than the rows, measured on the live page (1700x990, 2026-12-08).
 * It is the budget: a band added above or below the plan is a reserve going up, and ROWS_FLOOR below then fails, so the
 * height has to come out of something else rather than out of the rows.
 */
const PLAN_CHAIN = [
  { name: ".main", classes: "main", root: true },
  { name: ".page", classes: "page", reserve: 112 },
  { name: "the Projects frame", classes: "pg-skin pg-screen project-v2", reserve: 24 },
  { name: ".project-page", classes: "project-page", reserve: 12 },
  { name: ".project-page-body", classes: "project-page-body", reserve: 147 },
  { name: ".panel", classes: "panel", reserve: 120 },
  { name: ".panel-body", classes: "panel-body flush", reserve: 2 },
  { name: ".plan-gantt", classes: "plan-gantt", reserve: 12 },
  { name: ".plan-sheet", classes: "plan-sheet", reserve: 124 },
  { name: ".ps-scroll", classes: "ps-scroll" },
];
/*
 * 553 px of the window goes to something other than the rows, and these are its real parts, each read off the live
 * page (PJ260173 > Plan, 1328x937, 2026-12-08): the top bar and the page's padding, the Projects frame, the project's
 * head and tabs, the man-hour and history bands around the panel, and the sheet's own tools, header and status line.
 * A band added anywhere along the chain is one of these numbers going up, and the floor below then fails: the height
 * has to come out of something else rather than out of the rows.
 */
/* 900 - 553, less the 26 px row that would be half-shown: about eleven rows, which is what the live page gives. */
const ROWS_FLOOR = 340;

/*
 * The same sheet on the Projects > All plans tab, where ProductionApp.tsx draws it under ".project-body" instead of a
 * project's own ".project-page". The rule used to name ".project-page", so this page got no scroll surface: it scrolled
 * as a whole and the header went with it. Reserves read off the live page (#/projects/plan/75, 1328x937, 2026-12-08),
 * with the page's padding taken at the 24 px this rule sets.
 */
const ALL_PLANS_CHAIN = [
  { name: ".main", classes: "main", root: true },
  { name: ".page", classes: "page", reserve: 112 },
  { name: "the Projects frame", classes: "pg-skin pg-screen project-v2", reserve: 24 },
  { name: ".project-body", classes: "project-body", reserve: 49 },
  { name: ".panel", classes: "panel", reserve: 162 },
  { name: ".panel-body", classes: "panel-body flush", reserve: 2 },
  { name: ".plan-gantt", classes: "plan-gantt", reserve: 12 },
  { name: ".plan-sheet", classes: "plan-sheet", reserve: 125 },
  { name: ".ps-scroll", classes: "ps-scroll" },
];
const ALL_PLANS_FLOOR = 400;

test("Projects > Plan: every box between the page and the sheet is in the one-scroll-surface column", async () => {
  const [scope, app, core, ui, planning, sheet] = await Promise.all([
    source("app/system/production/ProjectScope.tsx"),
    source("app/system/ProductionApp.tsx"),
    source("app/system/production/CoreScreens.tsx"),
    source("app/system/ui.tsx"),
    source("app/system/production/PlanningPricingScreens.tsx"),
    source("app/system/production/PlanSheet.tsx"),
  ]);
  // Each link of PLAN_CHAIN, proven where it is rendered. A box renamed or removed lands here first.
  assert.match(scope, /<div className="pg-skin pg-screen project-v2">\{children\}<\/div>/, "the Projects frame");
  assert.match(app, /<ProjectScope>/, "the frame wraps the Projects tabs");
  assert.match(app.slice(app.indexOf("<ProjectScope>"), app.indexOf("</ProjectScope>")), /<ProjectPage/, "a project's page is inside the frame");
  assert.match(core, /<div className="project-page">/, ".project-page");
  assert.match(core, /<div className="project-page-body">/, ".project-page-body");
  assert.match(core, /shownTab === "plan" \? renderPlan\(item\.id\) : null/, "the Plan tab is rendered into .project-page-body");
  assert.match(ui, /<section className=\{`panel\$\{/, "Panel is .panel");
  assert.match(ui, /className=\{flush \? "panel-body flush" : "panel-body"\}/, "Panel's body");
  assert.match(planning, /<Panel flush>/, "the plan sits in a flush Panel");
  assert.match(planning, /className=\{`plan-gantt\$\{fullscreenActive \? " is-fullscreen" : ""\}`\}/, ".plan-gantt");
  assert.match(sheet, /<section className="plan-sheet"/, ".plan-sheet");
  assert.match(sheet, /className="ps-scroll"/, ".ps-scroll");

  // .main is the column the rule hangs the page on; globals.css is what makes it one.
  const globals = await source("app/globals.css");
  const mainRule = globals.slice(globals.indexOf(".main {"), globals.indexOf("}", globals.indexOf(".main {")));
  assert.match(mainRule, /display: flex;/, ".main is a flex box");
  assert.match(mainRule, /flex-direction: column;/, ".main is a column");
  const rules = mediaRules(await source("app/system/production/plan-sheet.css"), "@media (min-width: 981px) and (min-height: 560px)");
  const chain = buildChain(PLAN_CHAIN);
  const heights = layout(chain, rules, 900, MAIN_STYLE);
  for (const node of chain) assert.ok(heights.get(node.name) > 0, `${node.name} collapsed to ${heights.get(node.name)} px — the plan would show an empty page`);
  // The rows need room to be worth scrolling, and the sheet keeps the floor its own rule sets.
  assert.ok(heights.get(".ps-scroll") >= 140, `the sheet's rows got ${heights.get(".ps-scroll")} px`);
  // And they need to be worth looking at: the plan is the page, not a strip under four bands (owner 2026-12-08).
  assert.ok(heights.get(".ps-scroll") >= ROWS_FLOOR, `the plan's rows got ${heights.get(".ps-scroll")} px of a 900 px window, under the ${ROWS_FLOOR} px floor`);
  // The header only stays put while the rows are what scrolls, so the rule has to reach a short laptop window too.
  const css = await source("app/system/production/plan-sheet.css");
  assert.match(css, /@media \(min-width: 981px\) and \(min-height: 560px\)/, "the one-scroll-surface rule reaches a 560 px window");
  assert.match(css, /\.plan-sheet \.grid thead \{[^}]*position: sticky;[^}]*top: 0/, "the sheet's column header is stuck to the top of the rows");
});

test("Projects > All plans gets the same scroll surface, though it draws the sheet under another box", async () => {
  const app = await source("app/system/ProductionApp.tsx");
  assert.match(app, /<div className="project-body">/, ".project-body");
  assert.match(app.slice(app.indexOf('<div className="project-body">')), /<ProductionProjectSchedule/, "the plan screen is drawn inside it");
  const css = await source("app/system/production/plan-sheet.css");
  const rules = mediaRules(css, "@media (min-width: 981px) and (min-height: 560px)");
  // The rule has to find the page by the sheet, not by the screen around it, or a second screen drops out of the column.
  assert.ok(!/:has\(\.project-page \.plan-sheet\)/.test(css), "the one-scroll-surface rule is written for the sheet, not for one screen that holds it");
  const chain = buildChain(ALL_PLANS_CHAIN);
  const heights = layout(chain, rules, 900, MAIN_STYLE);
  for (const node of chain) assert.ok(heights.get(node.name) > 0, `${node.name} collapsed to ${heights.get(node.name)} px on All plans`);
  assert.ok(heights.get(".ps-scroll") >= ALL_PLANS_FLOOR, `All plans gave its rows ${heights.get(".ps-scroll")} px of a 900 px window, under the ${ALL_PLANS_FLOOR} px floor`);
});

test("the flex pass still reports the collapse the old rule caused, so a green run here means something", () => {
  // plan-sheet.css as it stood when Projects > Plan went blank: the column was a list of class names, and the Projects
  // frame (ProjectScope.tsx, "pg-skin pg-screen project-v2") was not one of them.
  const before = `@media (min-width: 981px) and (min-height: 650px) {
    .main:has(.project-page .plan-sheet) { height: 100dvh; }
    .main > .page:has(.project-page .plan-sheet),
    .project-page:has(.plan-sheet),
    .project-page-body:has(.plan-sheet),
    .project-page-body .panel:has(.plan-sheet),
    .project-page-body .panel-body:has(.plan-sheet),
    .project-page-body .plan-gantt:has(.plan-sheet),
    .project-page-body .plan-sheet { display: flex; flex: 1 1 0; flex-direction: column; min-height: 0; }
    .project-page-body .plan-sheet .ps-scroll { flex: 1 1 auto; height: auto; min-height: 140px; }
  }`;
  const heights = layout(buildChain(PLAN_CHAIN), mediaRules(before, "@media (min-width: 981px) and (min-height: 650px)"), 900, MAIN_STYLE);
  assert.strictEqual(heights.get("the Projects frame"), 0, "the frame sized itself to a child that offered it nothing");
  assert.strictEqual(heights.get(".project-page"), 0, "and the page collapsed inside it");
  assert.strictEqual(heights.get(".plan-sheet"), 0, "which is the empty Plan tab the report described");
});
