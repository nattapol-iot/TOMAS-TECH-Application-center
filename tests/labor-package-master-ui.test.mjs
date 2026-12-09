import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript-api";
import * as master from "../lib/labor-package-master.ts";
import { LABOR_PACKAGE_COPY } from "../app/system/production/labor-package-copy.ts";

const code = ts.transpileModule(readFileSync(new URL("../app/system/production/LaborPackageMaster.tsx", import.meta.url), "utf8"), {
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const fixture = (status) => ({
  id: 7,
  code: "LP-SOFTWARE",
  name: "Software development",
  description: "Reusable software activities",
  status,
  revision: 3,
  costType: "Engineering",
  department: "Software",
  projectType: "Machine",
  rowVersion: "CURRENT",
  lineCount: 1,
  lines: [
    {
      activity: "Program PLC",
      department: "Software",
      level: "Engineer",
      provider: "Internal",
      costType: "Engineering",
      rateId: 4,
      rateBasis: "Hourly",
      defaultEngineers: 2,
      defaultHours: 8,
      defaultManDays: 1,
      defaultHoursPerDay: 8,
      referenceDailyRate: 1000,
      defaultErpCategory: "Service",
      remark: "Preserve",
    },
  ],
});
const find = (node, predicate) => {
  if (Array.isArray(node)) return node.map((n) => find(n, predicate)).find(Boolean);
  if (!node || typeof node !== "object") return undefined;
  return predicate(node) ? node : find(node.props?.children, predicate);
};
const textOf = (n) => (Array.isArray(n) ? n.map(textOf).join(" ") : typeof n === "string" || typeof n === "number" ? String(n) : n && typeof n === "object" ? textOf(n.props?.children) : "");
/* The details and draft form are a lazy @tomas-tc/ui part since 2026-11-28 (tomas-ui/LaborPackageDetail.tsx). Its buttons
   show by the rules below (pinned against the kit file in the last test), so the page's state and permissions are read
   from the props it hands the part. */
const detail = (tree) => find(tree, (n) => n.type === "KitLaborPackageDetail");
/* The menu screen's list is the Module Templates table on @tomas-tc/ui since 2026-12-09 (EstimatingLibraryPages LaborPackageListView). */
const list = (tree) => find(tree, (n) => n.type === "KitLaborPackageList");
const kitButton = (tree, label) => {
  const d = detail(tree);
  if (!d) return undefined;
  const p = d.props;
  const rule = {
    "Create draft copy": [!p.copying && p.status === "Active" && p.canEditDraft, () => p.onStartCopy()],
    "Save draft": [p.editable, () => p.onSave(false)],
    "Publish for team": [p.editable && !p.copying && p.canPublish, () => p.onSave(true)],
    "Cancel copy": [p.copying, () => p.onCancelCopy()],
    "Discard changes": [!p.copying && p.dirty && p.status === "Draft", () => p.onDiscard()],
  }[label];
  return rule && rule[0] ? { props: { onClick: rule[1] } } : undefined;
};
const button = (tree, label) => find(tree, (n) => n.type === "button" && textOf(n).trim() === label) ?? kitButton(tree, label);

function harness({ status = "Active", permissions = ["estimate.write", "master.write"], lang = "EN", empty = false, embedded = false } = {}) {
  const state = [],
    effects = [],
    timers = new Map(),
    calls = [];
  let cursor = 0,
    timerId = 0,
    current = fixture(status),
    tree;
  const memo = (fn, deps) => {
    const i = cursor++;
    if (!state[i] || deps.some((d, j) => !Object.is(d, state[i].deps[j]))) state[i] = { value: fn(), deps };
    return state[i].value;
  };
  const react = {
    lazy: (load) => (String(load).includes("LaborPackageListView") ? "KitLaborPackageList" : "KitLaborPackageDetail"),
    Suspense: "Suspense",
    useState(initial) {
      const i = cursor++;
      if (!(i in state)) state[i] = typeof initial === "function" ? initial() : initial;
      return [
        state[i],
        (v) => {
          state[i] = typeof v === "function" ? v(state[i]) : v;
        },
      ];
    },
    useRef(initial) {
      const i = cursor++;
      return (state[i] ??= { current: initial });
    },
    useMemo: memo,
    useCallback: (fn, deps) => memo(() => fn, deps),
    useEffect(fn, deps) {
      const i = cursor++;
      if (!state[i] || deps.some((d, j) => !Object.is(d, state[i].deps[j]))) {
        state[i]?.cleanup?.();
        state[i] = { deps };
        effects.push(() => {
          state[i].cleanup = fn();
        });
      }
    },
  };
  class ApiClientError extends Error {}
  const modules = {
    "../dialogs": { confirmDialog: async () => globalThis.window.confirm() },
    react,
    "react/jsx-runtime": { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }), Fragment: "Fragment" },
    "../api-client": {
      ApiClientError,
      listLaborPackages: async (query) => {
        calls.push(["list", query]);
        return { items: empty ? [] : [current], total: empty ? 0 : 1 };
      },
      loadLaborPackage: async () => structuredClone(current),
      updateLaborPackage: async (id, input) => {
        calls.push(["update", id, input]);
        current = { ...current, ...input, rowVersion: "NEXT" };
      },
      createLaborPackage: async (input) => {
        calls.push(["create", input]);
        current = { ...current, ...input, id: 8 };
        return current;
      },
      installStandardLaborLibrary: async () => {
        calls.push(["install"]);
        return { createdLabor: ["LP-1"], skippedLabor: [], createdSupport: ["MT-1"], skippedSupport: [], laborPackages: 11, supportTemplates: 8, source: "Excel", sourceDate: "2026-09-10" };
      },
    },
    "../../../lib/labor-package-master": master,
    "../i18n": { useLanguage: () => ({ lang }) },
    "./labor-package-copy": { LABOR_PACKAGE_COPY },
    "./labor-package-master.css": {},
  };
  const exports = {};
  new Function("require", "exports", code)((name) => modules[name] ?? new Proxy({}, { get: (_, key) => String(key) }), exports);
  const previous = globalThis.window;
  globalThis.window = {
    confirm: () => true,
    setTimeout: (fn) => {
      timers.set(++timerId, fn);
      return timerId;
    },
    clearTimeout: (id) => timers.delete(id),
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const render = () => {
    cursor = 0;
    tree = exports.LaborPackageMaster(embedded ? { bootstrap: { permissions }, onClose: () => {} } : { bootstrap: { permissions } });
    return tree;
  };
  const harnessApi = {
    calls,
    render,
    tree: () => tree,
    /** The menu screen opens a package from its table, into a dialog. */
    async open() {
      await harnessApi.flush();
      list(tree).props.onOpen(7);
      return harnessApi.flush();
    },
    async flush() {
      for (let i = 0; i < 6; i++) {
        render();
        effects.splice(0).forEach((fn) => fn());
        const pending = [...timers.values()];
        timers.clear();
        pending.forEach((fn) => fn());
        await new Promise((resolve) => setImmediate(resolve));
      }
      return render();
    },
    cleanup() {
      state.forEach((s) => s?.cleanup?.());
      globalThis.window = previous;
    },
  };
  return harnessApi;
}

test("inside an estimate the first package opens beside the list with a read-only published view", async () => {
  const h = harness({ embedded: true });
  try {
    const tree = await h.flush();
    assert.equal(detail(tree)?.props.title, "Software development");
    assert.ok(button(tree, "Create draft copy"));
    assert.equal(button(tree, "Publish for team"), undefined);
    assert.equal(
      find(tree, (n) => n.type === "Pagination"),
      undefined,
    );
    assert.ok(textOf(tree).includes("Ready to use"));
  } finally {
    h.cleanup();
  }
});
test("the menu screen lists packages in a table and opens one in a dialog", async () => {
  const h = harness();
  try {
    let tree = await h.flush();
    assert.equal(detail(tree), undefined, "nothing opens before a click");
    assert.equal(list(tree).props.items.length, 1);
    assert.equal(list(tree).props.canInstall, true);
    tree = await h.open();
    const dialog = find(tree, (n) => n.type === "Modal");
    assert.equal(dialog?.props.title, "Software development");
    assert.equal(detail(dialog)?.props.title, "Software development");
    assert.ok(button(tree, "Create draft copy"));
  } finally {
    h.cleanup();
  }
});
test("draft saves preserve concurrency token, rate defaults and publish authorization", async () => {
  const h = harness({ status: "Draft", permissions: ["estimate.write"] });
  try {
    let tree = await h.open();
    assert.equal(button(tree, "Publish for team"), undefined);
    button(tree, "Save draft").props.onClick();
    await h.flush();
    const call = h.calls.find((c) => c[0] === "update");
    assert.equal(call[2].rowVersion, "CURRENT");
    assert.equal(call[2].lines[0].rateId, 4);
    assert.equal(call[2].lines[0].remark, "Preserve");
    assert.equal(call[2].status, "Draft");
  } finally {
    h.cleanup();
  }
});
test("copy creates a new draft and does not update the published original", async () => {
  const h = harness();
  try {
    button(await h.open(), "Create draft copy").props.onClick();
    const tree = await h.flush();
    assert.equal(button(tree, "Publish for team"), undefined);
    button(tree, "Save draft").props.onClick();
    await h.flush();
    assert.equal(
      h.calls.some((c) => c[0] === "update"),
      false,
    );
    assert.equal(h.calls.find((c) => c[0] === "create")[1].status, "Draft");
    assert.equal(h.calls.find((c) => c[0] === "create")[1].code, "LP-SOFTWARE-COPY");
  } finally {
    h.cleanup();
  }
});
test("view-only users cannot copy, save or publish and status filters reach the list API", async () => {
  const h = harness({ permissions: [] });
  try {
    let tree = await h.open();
    for (const name of ["Create draft copy", "Save draft", "Publish for team"]) assert.equal(button(tree, name), undefined);
    assert.equal(list(tree).props.canInstall, false);
    list(tree).props.onStatus("Draft");
    await h.flush();
    assert.equal(h.calls.filter((c) => c[0] === "list").at(-1)[1].status, "Draft");
  } finally {
    h.cleanup();
  }
});
test("empty library gives creation guidance and localized copy is complete", async () => {
  const h = harness({ empty: true, lang: "TH" });
  try {
    const tree = await h.flush();
    assert.equal(list(tree).props.total, 0);
    assert.deepEqual(list(tree).props.items, []);
    const kit = readFileSync(new URL("../app/system/tomas-ui/EstimatingLibraryPages.tsx", import.meta.url), "utf8");
    assert.match(kit, /"ยังไม่มีชุดค่าแรง", "No labor packages yet", "工数パッケージはまだありません"/);
    for (const row of Object.values(LABOR_PACKAGE_COPY)) {
      assert.ok(row.th);
      assert.ok(row.jp);
    }
  } finally {
    h.cleanup();
  }
});

test("publish is available only to authorized draft editors and saves Active with rowVersion", async () => {
  const h = harness({ status: "Draft" });
  try {
    button(await h.open(), "Publish for team").props.onClick();
    await h.flush();
    const call = h.calls.find((c) => c[0] === "update");
    assert.equal(call[2].status, "Active");
    assert.equal(call[2].rowVersion, "CURRENT");
  } finally {
    h.cleanup();
  }
});

test("authorized master editor can install the idempotent standard library", async () => {
  const h = harness();
  try {
    let tree = await h.flush();
    list(tree).props.onInstall();
    tree = await h.flush();
    assert.equal(h.calls.filter((c) => c[0] === "install").length, 0);
    button(tree, "Install 19 masters").props.onClick();
    await h.flush();
    assert.equal(h.calls.filter((c) => c[0] === "install").length, 1);
    assert.ok(textOf(h.tree()).includes("1 labor packages, 1 support-cost templates"));
  } finally {
    h.cleanup();
  }
});

test("declining copy cancellation preserves unsaved copy", async () => {
  const h = harness();
  try {
    button(await h.open(), "Create draft copy").props.onClick();
    const tree = await h.flush();
    globalThis.window.confirm = () => false;
    button(tree, "Cancel copy").props.onClick();
    await h.flush();
    assert.ok(button(h.tree(), "Save draft"));
    assert.equal(
      h.calls.some((c) => c[0] === "create"),
      false,
    );
  } finally {
    h.cleanup();
  }
});

test("the kit details part shows each action by the rules the page relies on", () => {
  const kit = readFileSync(new URL("../app/system/tomas-ui/LaborPackageDetail.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(kit, /\{!copying && status === "Active" && canEditDraft \? \(/);
  assert.match(kit, /\{!copying && dirty && status === "Draft" \? \(/);
  assert.match(kit, /\{copying \? \(\s*<Button type="button" variant="ghost" disabled=\{saving\} onClick=\{onCancelCopy\}>/);
  assert.match(kit, /\{editable \? \(\s*<Button type="button" variant=\{canPublish && !copying \? "outline" : "default"\}/);
  assert.match(kit, /\{editable && !copying && canPublish \? \(/);
});
