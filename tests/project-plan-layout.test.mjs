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
  // Comments go first: a comma in one would otherwise split it into selectors, and its words into compounds.
  const body = css.slice(css.indexOf("{", start) + 1, end).replace(/\/\*[\s\S]*?\*\//g, "");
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
 * reserve is what each box spends on something other than the rows. It is the budget: a band added above or below the
 * plan is a reserve going up, and the floors below then fail, so the height has to come out of something else rather
 * than out of the rows.
 *
 * Read off the page on a 16:9 notebook, the owner's main screen (PJ260168 > Plan, 1366x768, 2026-12-09, after the head
 * went to one line): the top bar, the page's padding, the project's head with its tabs on one 36 px line and the gap
 * under it, the plan's summary line with the man-hours on a slim line under it, the history band under the panel, and
 * the sheet's own tools, header and status line with the 12 px above it. 408 px in all; it was 505 while the head took
 * three lines and the man-hours a boxed band of their own. The footer is not in it: .main holds it after the page, and layoutWithFooter() below adds it back if
 * the plan's rule stops taking it away.
 */
const TOP_BAR = 64;
const FOOTER = 48;
const PLAN_CHAIN = [
  { name: ".main", classes: "main", root: true },
  { name: ".page", classes: "page", reserve: TOP_BAR },
  { name: "the Projects frame", classes: "pg-skin pg-screen project-v2", reserve: 24 },
  // The project's head, one 36 px line with its tabs, and the 12 px under it. The frame's gap no longer stays open under
  // the page for the list's body, empty on a project's own page.
  { name: ".project-page", classes: "project-page", reserve: 48 },
  // The plan's summary line with the man-hours under it (76 px) and the history band under the panel (34 px).
  { name: ".project-page-body", classes: "project-page-body", reserve: 110 },
  { name: ".panel", classes: "panel", reserve: 2 },
  { name: ".panel-body", classes: "panel-body flush", reserve: 0 },
  { name: ".plan-gantt", classes: "plan-gantt", reserve: 12 },
  { name: ".plan-sheet", classes: "plan-sheet", reserve: 148 },
  { name: ".ps-scroll", classes: "ps-scroll" },
];
/* 900 - 408 = 492 px of rows: a few pixels of slack, so a new band of any height fails it. */
const ROWS_FLOOR = 485;
/* 768 - 408 = 360 px on the 1366x768 notebook itself: about four rows more than the 263 px the three-line head left. */
const NOTEBOOK_ROWS_FLOOR = 352;

/*
 * The same sheet on the Projects > All plans tab, where ProductionApp.tsx draws it under ".project-body" instead of a
 * project's own ".project-page". The rule used to name ".project-page", so this page got no scroll surface: it scrolled
 * as a whole and the header went with it. Reserves read off the live page (#/projects/plan/75, 1366x768, 2026-12-09):
 * 405 px, with the plan's top line on one line (it was two at this width, see the last case).
 */
const ALL_PLANS_CHAIN = [
  { name: ".main", classes: "main", root: true },
  { name: ".page", classes: "page", reserve: TOP_BAR },
  { name: "the Projects frame", classes: "pg-skin pg-screen project-v2", reserve: 24 },
  { name: ".project-body", classes: "project-body", reserve: 49 },
  { name: ".panel", classes: "panel", reserve: 130 },
  { name: ".panel-body", classes: "panel-body flush", reserve: 2 },
  { name: ".plan-gantt", classes: "plan-gantt", reserve: 0 },
  { name: ".plan-sheet", classes: "plan-sheet", reserve: 136 },
  { name: ".ps-scroll", classes: "ps-scroll" },
];
const ALL_PLANS_FLOOR = 488;

/**
 * The chain laid out with the footer the rules leave. .main holds the page and, after it, the app's footer: a footer the
 * rules still show is 48 px the page does not get, the empty band under the plan on a 16:9 notebook (owner 2026-12-09).
 */
const layoutWithFooter = (levels, rules, viewport) => {
  const chain = buildChain(levels);
  const footer = { name: ".app-footer", classes: ["app-footer"], children: [], parent: chain[0] };
  chain[0].children.push(footer);
  const footerShown = computed(footer, rules).display !== "none";
  chain[1].reserve = TOP_BAR + (footerShown ? FOOTER : 0);
  return { chain, footerShown, heights: layout(chain, rules, viewport, MAIN_STYLE) };
};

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
  const { chain, footerShown, heights } = layoutWithFooter(PLAN_CHAIN, rules, 900);
  for (const node of chain) assert.ok(heights.get(node.name) > 0, `${node.name} collapsed to ${heights.get(node.name)} px — the plan would show an empty page`);
  // Nothing scrolls here, so the footer under the page is a band nobody reaches for; the plan has that height instead.
  assert.strictEqual(footerShown, false, "the app's footer is still drawn under the plan, an empty band at the bottom of the window");
  // The rows need room to be worth scrolling, and the sheet keeps the floor its own rule sets.
  assert.ok(heights.get(".ps-scroll") >= 140, `the sheet's rows got ${heights.get(".ps-scroll")} px`);
  // And they need to be worth looking at: the plan is the page, not a strip under four bands (owner 2026-12-08).
  assert.ok(heights.get(".ps-scroll") >= ROWS_FLOOR, `the plan's rows got ${heights.get(".ps-scroll")} px of a 900 px window, under the ${ROWS_FLOOR} px floor`);
  // The owner works on a 16:9 notebook, so the plan is held to that window too.
  const notebook = layoutWithFooter(PLAN_CHAIN, rules, 768).heights.get(".ps-scroll");
  assert.ok(notebook >= NOTEBOOK_ROWS_FLOOR, `the plan's rows got ${notebook} px of a 1366x768 notebook, under the ${NOTEBOOK_ROWS_FLOOR} px floor`);
  // The frame's gap is not held open for the list's body, which a project's own page leaves empty.
  assert.match(await source("app/system/production/project-v2.css"), /\.project-v2 > \.project-body:empty \{\s*display: none;/);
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
  const { chain, footerShown, heights } = layoutWithFooter(ALL_PLANS_CHAIN, rules, 900);
  for (const node of chain) assert.ok(heights.get(node.name) > 0, `${node.name} collapsed to ${heights.get(node.name)} px on All plans`);
  assert.strictEqual(footerShown, false, "All plans still draws the app's footer under the plan");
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

/*
 * The plan's top line on a 1366 px notebook, widths read off All plans (#/projects/plan/75, 2026-12-09): the line is
 * 1250 px; the project picker starts from its 380 px basis, the brief's content is 473 px, the view switch 336 and Plan
 * tools 125, 8 px apart. A wrapping flex line breaks before an item whose basis no longer fits on it.
 */
const TOP_LINE = { width: 1250, gap: 8, picker: 380, brief: 473, levelSwitch: 336, tools: 125, expand: 90, baseline: 170 };
const wrappedItems = (items, width, gap) => {
  const moved = [];
  let used = 0;
  for (const item of items) {
    const need = (used ? gap : 0) + item.basis;
    if (used && used + need > width) {
      moved.push(item.name);
      used = item.basis;
    } else used += need;
  }
  return moved;
};
const topLine = ({ grouped, briefFromNothing, spacer, actions = TOP_LINE.tools }) => [
  { name: "picker", basis: TOP_LINE.picker },
  { name: "brief", basis: briefFromNothing ? 0 : TOP_LINE.brief },
  ...(spacer ? [{ name: "spacer", basis: 0 }] : []),
  ...(grouped
    ? [{ name: "view switch + actions", basis: TOP_LINE.levelSwitch + TOP_LINE.gap + actions }]
    : [
        { name: "view switch", basis: TOP_LINE.levelSwitch },
        { name: "Plan tools", basis: TOP_LINE.tools },
      ]),
];

test("on a 16:9 notebook the plan's top line keeps its two buttons together, level, and clear of the band below (owner 2026-12-09)", async () => {
  const [planning, workCss, sheetCss] = await Promise.all([
    source("app/system/production/PlanningPricingScreens.tsx"),
    source("app/system/production/my-work.css"),
    source("app/system/production/plan-sheet.css"),
  ]);
  const from = planning.indexOf('<div className="plan-project-picker"');
  const line = planning.slice(from, planning.indexOf("</Toolbar>", from));
  // Plan tools left the line (owner 2026-12-09): the switch, Expand and, outside a project's page, Create baseline.
  const grouped = /<span className="plan-top-actions">[\s\S]*levelSwitch[\s\S]*data-guide="plan\.expand"[\s\S]*data-guide="plan\.baseline"[\s\S]*<\/span>\s*$/.test(line);
  assert.doesNotMatch(line, /<RowDisclosure/, "no Plan tools menu on the line");
  const spacer = /<span className="spacer" \/>/.test(line);
  const briefFromNothing = /\.toolbar > \.plan-brief \{\s*flex: 1 1 0;\s*min-width: 0;/.test(workCss);
  assert.ok(grouped, "the view switch and its buttons are one group at the end of the line");
  const actions = TOP_LINE.expand + TOP_LINE.gap + TOP_LINE.baseline;
  assert.deepStrictEqual(wrappedItems(topLine({ grouped, briefFromNothing, spacer, actions }), TOP_LINE.width, TOP_LINE.gap), [], "nothing on the plan's top line goes down a line at 1366 px");
  // The model still sees what the owner saw: the line as it was sent Plan tools down a line on its own.
  assert.deepStrictEqual(wrappedItems(topLine({ grouped: false, briefFromNothing: false, spacer: true }), TOP_LINE.width, TOP_LINE.gap), ["Plan tools"]);
  // The switch is as tall as the 36 px buttons beside it, not 32.
  assert.match(planning, /<div className="seg-control plan-level" role="group"/);
  assert.match(sheetCss, /\.plan-top-actions > \.seg-control\.plan-level \{\s*height: 36px;/);
  // The man-hours ride in the same toolbar on a line of their own after everything else, so they never squeeze the top
  // line, and they are no longer a boxed band of their own between the line and the plan (owner 2026-12-09).
  assert.match(workCss, /\.toolbar > \.plan-manhours \{\s*flex: 1 1 100%;\s*order: 1;/);
  assert.match(line, /<PlanManHours projectId=\{activeSchedule\.projectId\}/, "the man-hours are drawn inside the plan's top toolbar");
  assert.doesNotMatch(workCss, /\.plan-manhours \{[^}]*(border|margin: 8px)/);
});
