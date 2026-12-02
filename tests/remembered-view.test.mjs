import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  baseHash,
  documentRoute,
  hashView,
  isPlainClick,
  parseScreenHash,
  RECORD_LINK,
  restoredView,
  screenHash,
  screenPlace,
  viewFromHash,
  viewHash,
  viewStorageKey,
} from "../lib/remembered-view.ts";

const allowed = ["dashboard", "estimates", "labor-packages", "support", "documents", "activity", "profile"];
test("canonical and emailed document links resolve to the same positive safe record ID", () => {
  for (const [view, legacy] of [
    ["estimates", "estimate"],
    ["inquiries", "inquiry"],
  ]) {
    for (const hash of [`#/${view}/42`, `#${legacy}/42`]) {
      assert.deepEqual(documentRoute(hash), { view, id: 42 });
      assert.equal(hashView(hash), view);
      assert.equal(restoredView("dashboard", ["dashboard", view], hash, undefined, "dashboard"), view);
      assert.equal(restoredView(view, ["dashboard"], hash, undefined, "dashboard"), "dashboard");
    }
    assert.equal(viewHash(view, 42), `#/${view}/42`);
    assert.deepEqual(documentRoute(viewHash(view)), { view, id: null });
    for (const id of ["0", "-1", "abc", "1.5", "1e2", "9007199254740992", "42/extra"]) assert.equal(documentRoute(`#/${view}/${id}`), null);
  }
});
test("refresh restores the selected menu instead of dashboard", () => {
  for (const view of allowed) assert.equal(restoredView(view, allowed, "", undefined, "dashboard"), view);
});
test("missing, obsolete and forbidden pages fall back to dashboard", () => {
  for (const saved of [null, "unknown", "settings"]) {
    assert.equal(restoredView(saved, allowed, "", undefined, "dashboard"), "dashboard");
  }
});
test("explicit support, activity and certificate links win over remembered pages", () => {
  assert.equal(restoredView("estimates", allowed, "#support/12", undefined, "dashboard"), "support");
  assert.equal(restoredView("estimates", allowed, "#activity", undefined, "dashboard"), "activity");
  assert.equal(restoredView("estimates", allowed, "#support/12", "certificate", "dashboard"), "documents");
  assert.equal(restoredView("estimates", ["dashboard", "estimates"], "#activity", undefined, "dashboard"), "dashboard");
});
test("unknown hashes do not override remembered pages and accounts have distinct keys", () => {
  assert.equal(restoredView("estimates", allowed, "#unrelated", undefined, "dashboard"), "estimates");
  assert.equal(restoredView("estimates", allowed, "#estimate/12", undefined, "dashboard"), "estimates");
  assert.notEqual(viewStorageKey(1), viewStorageKey(2));
});

test("a screen's address opens that screen in a new tab, even over the remembered page", () => {
  assert.equal(viewHash("labor-packages"), "#/labor-packages");
  for (const view of allowed) assert.equal(viewFromHash(viewHash(view)), view);
  assert.equal(restoredView("dashboard", allowed, "#/labor-packages", undefined, "dashboard"), "labor-packages");
  assert.equal(restoredView(null, allowed, "#/estimates", undefined, "dashboard"), "estimates");
  // A forbidden or unknown screen is an explicit link too: it lands on the fallback, not on the remembered page.
  assert.equal(restoredView("estimates", allowed, "#/settings", undefined, "dashboard"), "dashboard");
  assert.equal(restoredView("estimates", allowed, "#/estimates", "certificate", "dashboard"), "documents");
  // Old names are mapped the way the menu maps them (Master -> Customers -> CRM Customers).
  const normalize = (view) => (view === "customers" ? "crm-customers" : view);
  assert.equal(restoredView(null, ["dashboard", "crm-customers"], "#/customers", undefined, "dashboard", normalize), "crm-customers");
  assert.equal(restoredView("customers", ["dashboard", "crm-customers"], "", undefined, "dashboard", normalize), "crm-customers");
});

test("workspace and document addresses name a screen; other record links and anchors do not", () => {
  for (const hash of ["", "#", "#/", "#/Estimates", "#/A/b", "#performance-work-evidence", "#/1abc"]) {
    assert.equal(viewFromHash(hash), null, hash);
  }
  assert.equal(hashView("#support"), "support");
  assert.equal(hashView("#support/7"), "support");
  assert.equal(hashView("#activity"), "activity");
  assert.equal(hashView("#/my-work"), "my-work");
  assert.equal(hashView("#crm/4"), null);
  for (const hash of ["#crm/333", "#project/41", "#project/41/task/70"]) assert.ok(RECORD_LINK.test(hash), hash);
  for (const hash of ["#/estimates", "#support/1", "#estimate/", "#project/", "#project/41/task/", "#estimate/1/task/2"]) assert.ok(!RECORD_LINK.test(hash), hash);
});

test("Ctrl, Cmd, Shift, Alt and middle clicks are left to the browser", () => {
  const plain = { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, defaultPrevented: false };
  assert.equal(isPlainClick(plain), true);
  for (const change of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { defaultPrevented: true }]) {
    assert.equal(isPlainClick({ ...plain, ...change }), false, JSON.stringify(change));
  }
});

test("menu entries are links to their screen and the address bar follows the open screen", async () => {
  const app = await readFile(new URL("../app/system/ProductionApp.tsx", import.meta.url), "utf8");
  // A <button> cannot be opened in a new tab; the entry is a link whose plain click stays in the app.
  assert.match(app, /<a\s+href=\{viewHash\(item\.view\)\}\s+data-guide=\{favorite \? `nav\.fav\.\$\{item\.view\}` : `nav\.\$\{item\.view\}`\}/);
  assert.match(app, /onClick=\{(?:async )?\(event\) => \{\s*if \(!isPlainClick\(event\)\) return;\s*event\.preventDefault\(\);/);
  assert.doesNotMatch(app, /return <button key=\{item\.view\}/);
  // Each screen change is a history entry; the first write and a rewrite of an older link replace.
  assert.match(app, /const replace = !addressed\.current \|\| \(hashView\(hash\) === view && \(!document \|\| document\.id === recordId\)\);/);
  assert.match(app, /window\.history\[replace \? "replaceState" : "pushState"\]/);
  assert.match(app, /if \(RECORD_LINK\.test\(hash\)\) return;/);
  // Back/Forward go through setView, so permissions and the unsaved-changes prompt still apply. An Estimate or Inquiry
  // address hands its record to setView, so the screen opens on it in one render and adds no extra history entry (2026-11-28).
  assert.match(app, /if \(!allowedViews\(bootstrap\)\.includes\(target\) \|\| !\(await setView\(target, document\?\.id \?\? null\)\)\)/);
  assert.match(app, /if \(target === "estimates"\) setPreferredEstimateId\(record\);\s*if \(target === "inquiries"\) setPreferredInquiryId\(record\);/);
  assert.match(app, /if \(next !== view && !(?:\(await confirmReportNavigation\(\)\)|confirmReportNavigation\(\))\) return false;/);
  assert.match(app, /restoredView\(saved, allowed, window\.location\.hash, initialVerifyCode, dailyLanding, \(?requested\)? => landingView\(requested as View, data\.permissions\)\)/);
});

test("a screen's own place and filters ride on its address and come back out unchanged", () => {
  const hash = screenHash("projects", ["plan", 42, "task", 77], { team: "Application Team", pm: "12", status: "", q: null });
  assert.equal(hash, "#/projects/plan/42/task/77?pm=12&team=Application+Team");
  assert.deepEqual(parseScreenHash(hash), { view: "projects", path: ["plan", "42", "task", "77"], params: { pm: "12", team: "Application Team" } });
  assert.equal(viewFromHash(hash), "projects");
  assert.equal(hashView(hash), "projects");
  assert.equal(baseHash(hash), "#/projects");
  assert.equal(restoredView("dashboard", ["dashboard", "projects"], hash, undefined, "dashboard"), "projects");
  // Path segments are encoded, so a name with a slash or a question mark stays one segment.
  assert.deepEqual(parseScreenHash(screenHash("knowledge", ["a/b?c"])).path, ["a/b?c"]);
  assert.equal(screenHash("resources"), "#/resources");
  assert.deepEqual(parseScreenHash("#/resources/"), { view: "resources", path: [], params: {} });
  // A document keeps its record in the part the shell owns, and may carry filters.
  assert.equal(baseHash("#/estimates/42?tab=cost"), "#/estimates/42");
  assert.deepEqual(documentRoute("#/estimates/42?tab=cost"), { view: "estimates", id: 42 });
  for (const hash of ["#crm/4", "#support/7", "#/", "#/Projects", "#project/41/task/70"]) assert.equal(parseScreenHash(hash), null, hash);
  assert.equal(baseHash("#support/7"), null);
});

test("a screen opened on a link keeps the filters it opened on apart from what its parts write later", () => {
  const place = screenPlace("#/projects/plan/42?only=late", "projects", "#/projects");
  assert.deepEqual(place, { view: "projects", path: ["plan", "42"], params: { only: "late" }, opened: { only: "late" }, fromLink: true });
  place.params.q = "pump";
  assert.deepEqual(place.opened, { only: "late" }, "a later part's filter is not taken for the link's");
  assert.equal(screenPlace("#/projects", "projects", "#/projects").fromLink, false, "a plain menu address opens on remembered filters");
  assert.deepEqual(screenPlace("#/resources/board", "projects", "#/projects"), { view: "projects", path: [], params: {}, opened: {}, fromLink: false }, "another screen's address");
  assert.deepEqual(screenPlace("#/estimates/42?q=x", "estimates", "#/estimates/42").path, [], "the record is the shell's part");
});
