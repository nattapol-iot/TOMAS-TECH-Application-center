/*
 * Projects > Issue ลูกค้าทั้งหมด (owner 2026-12-11): with more batches the page ran down the window, the header, the
 * summary and the pager scrolled away. The rows now scroll inside their own box under a header that stays put. This
 * compiles the real island stylesheet with Tailwind, as the app does, and checks the rules it gives the list, then fits
 * the box into the 16:9 notebook windows with the page's own heights.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import postcss from "postcss";
import tailwind from "@tailwindcss/postcss";

const root = new URL("../", import.meta.url);
const read = async (path) => (await readFile(new URL(path, root), "utf8")).replace(/\r\n/g, "\n");

let compiled;
const islandCss = async () => {
  if (!compiled) {
    const file = new URL("app/system/tomas-ui/tomas-ui-island.css", root);
    compiled = (await postcss([tailwind()]).process(await readFile(file, "utf8"), { from: fileURLToPath(file) })).css;
  }
  return compiled;
};
/** The declarations Tailwind wrote for one class, nested rule included. */
const declarationsFor = (css, className) => {
  const escaped = className.replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`);
  const at = css.indexOf(`.${escaped}`);
  assert.ok(at >= 0, `no rule for ${className}`);
  return css.slice(at, css.indexOf("}\n", at) + 1);
};

test("the list's rows scroll in their own box and its header stays at the top of it", async () => {
  const list = await read("app/system/tomas-ui/IssueBatchList.tsx");
  const classes = /export const ISSUE_TABLE_SCROLL =\s*"([^"]+)"/.exec(list)?.[1].split(" ");
  assert.ok(classes, "the scroll classes are one constant");
  assert.match(list, /<div className=\{`grid grid-cols-\[minmax\(0,1fr\)\] \$\{ISSUE_TABLE_SCROLL\}`\} data-scroll="issues">\s*<Table>/);
  const css = await islandCss();
  const rules = Object.fromEntries(classes.map((name) => [name, declarationsFor(css, name)]));
  const height = Object.values(rules).find((rule) => /max-height:/.test(rule));
  assert.match(height, /\[data-slot=table-container\][^{]*\{\s*max-height: max\(16rem, calc\(100dvh - 26rem\)\);/);
  assert.ok(
    Object.values(rules).some((rule) => /\[data-slot=table-container\][^{]*\{\s*overflow-y: auto;/.test(rule)),
    "the box scrolls",
  );
  assert.ok(
    Object.values(rules).some((rule) => /thead[^{]*\{\s*position: sticky;/.test(rule)),
    "the header sticks",
  );
  assert.ok(
    Object.values(rules).some((rule) => /thead[^{]*\{\s*top: (0|calc\(var\(--spacing\) \* 0\));/.test(rule)),
    "at the top of the box",
  );
});

test("on a 16:9 notebook the pager stays in the window and the box shows rows, at every size", async () => {
  // Heights read on the page (2026-12-11): the box starts 338 px down, under the top bar, the Projects tabs, the title,
  // the summary and the search; the pager under it is 44 px; a row is 53 px and the header 40 px.
  const top = 338,
    pager = 44,
    row = 53,
    header = 40,
    rem = 16;
  for (const [width, height] of [
    [1366, 768],
    [1536, 864],
    [1920, 1080],
  ]) {
    const box = Math.max(16 * rem, height - 26 * rem);
    assert.ok(top + box + pager <= height + 4, `${width}×${height}: the pager is in the window`);
    assert.ok(Math.floor((box - header) / row) >= 5, `${width}×${height}: at least five rows show`);
  }
});

test("the pager and its count show from the first batch, 25 to a page", async () => {
  const screen = await read("app/system/production/IssueBatchScreen.tsx");
  assert.match(screen, /const PAGE_SIZE = 25;/);
  assert.match(screen, /pager=\{\s*\/\/[^\n]*\n\s*list && list\.total > 0\s*\?/);
});
