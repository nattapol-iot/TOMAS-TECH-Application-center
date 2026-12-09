import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { estimateApplyOwnerId, estimateForbiddenSections, moduleTemplateApplyBlocker } from "../lib/estimate-ux.ts";

/* Applying a module template or a labor package is a bulk line create, and the
   API authorises it exactly like a hand-typed line. These cases pin the two
   rules a picker has to honour before it posts: who the new lines belong to,
   and which estimate sections the template is allowed to write. */

const elevated = { canEditAllSections: true, editableSections: [] };
const assignedToElectrical = { canEditAllSections: false, editableSections: ["03"] };

const ESTIMATE_OWNER = 7;
const ASSIGNED_ENGINEER = 12;

test("an assigned engineer applies a template in their own name, not the estimate owner's", () => {
  assert.equal(estimateApplyOwnerId(assignedToElectrical, ESTIMATE_OWNER, ASSIGNED_ENGINEER), ASSIGNED_ENGINEER);
});

test("the estimate owner, an engineering manager and an administrator keep writing for the estimate owner", () => {
  assert.equal(estimateApplyOwnerId(elevated, ESTIMATE_OWNER, ESTIMATE_OWNER), ESTIMATE_OWNER);
  assert.equal(estimateApplyOwnerId(elevated, ESTIMATE_OWNER, 99), ESTIMATE_OWNER);
});

test("forbidden sections are reported once, in the order the template lists them", () => {
  assert.deepEqual(estimateForbiddenSections(assignedToElectrical, ["03", "01", "03", "02", "01"]), ["01", "02"]);
  assert.deepEqual(estimateForbiddenSections(assignedToElectrical, ["03", "03"]), []);
  assert.deepEqual(estimateForbiddenSections(elevated, ["01", "02", "10"]), []);
});

const blocker = (overrides = {}) =>
  moduleTemplateApplyBlocker({
    status: "Active",
    lineSections: ["03"],
    canEditCostItems: true,
    capabilities: assignedToElectrical,
    ...overrides,
  });

test("a template the estimator may actually apply reports no blocker", () => {
  assert.equal(blocker(), null);
  assert.equal(blocker({ capabilities: elevated, lineSections: ["01", "06"] }), null);
});

test("a template that cannot be applied says why before the estimator fills anything in", () => {
  assert.match(blocker({ canEditCostItems: false }), /cannot add cost lines/i);
  assert.match(blocker({ status: "Retired" }), /retired/i);
  assert.match(blocker({ status: "Draft" }), /published templates/i);
  assert.match(blocker({ lineSections: [] }), /no lines/i);
});

test("a multi-discipline template is blocked on the line sections, not on its primary discipline", () => {
  const message = blocker({ lineSections: ["03", "01"] });
  assert.match(message, /section 01/);
  assert.doesNotMatch(message, /section 03/);
});

/* Source guard. Both library pickers add lines without an owner field, so the
   estimator has no way to correct a wrong owner: a regression here is invisible
   until the API answers 403 on a form that has already been filled in. The
   module template picker is one function inside a large screen file, so it is
   read by name rather than by scanning the whole file. */

const readSource = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

function functionSource(source, declaration) {
  const start = source.indexOf(declaration);
  assert.notEqual(start, -1, `${declaration} is gone — update this guard with it.`);
  const next = source.indexOf("\nfunction ", start + declaration.length);
  return source.slice(start, next === -1 ? source.length : next);
}

const pickerSources = () => [
  ["ApplyModuleTemplateModal", functionSource(readSource("app/system/production/EstimateScreens.tsx"), "function ApplyModuleTemplateModal(")],
  ["ApplyLaborPackageModal", readSource("app/system/production/LaborPackagePicker.tsx")],
];

test("no estimate library picker posts the estimate owner as the new line owner", () => {
  for (const [name, source] of pickerSources()) {
    for (const [index, line] of source.split(/\r?\n/).entries()) {
      if (!/\bownerId:\s*workspace\.header\.ownerId/.test(line)) continue;
      assert.fail(`${name} line ${index + 1} sends the estimate owner as the new line owner; use estimateApplyOwnerId().`);
    }
  }
});

test("both library applies resolve the owner through the shared rule", () => {
  for (const [name, source] of pickerSources()) {
    assert.ok(source.includes("estimateApplyOwnerId("), `${name} no longer resolves the apply owner through estimateApplyOwnerId().`);
  }
});

test("a template's labor package goes in with it, only when published and the person holds section 06 (migration 143)", () => {
  const screen = readFileSync(new URL("../app/system/production/EstimateScreens.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const dialog = readFileSync(new URL("../app/system/tomas-ui/ModuleTemplateDialog.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  // Offered only for a published package, and blocked without the engineering section.
  assert.match(screen, /const laborOffer = selected\?\.laborPackage\?\.status === "Active" \? selected\.laborPackage : null;/);
  assert.match(screen, /const laborBlocked = laborOffer \? estimateForbiddenSections\(workspace\.capabilities, \["06"\]\)\.length > 0 : false;/);
  assert.match(screen, /laborPackageId: laborOffer && withLabor && !laborBlocked \? laborOffer\.id : undefined,/);
  // The template applies first; the package follows on the row version it returned, named after the module.
  assert.match(screen, /const result = await applyModuleTemplate\(estimateId, \{ \.\.\.templateInput, estimateRowVersion: workspace\.header\.rowVersion \}\);/);
  assert.match(screen, /packageId: laborPackageId,\s*ownerId: input\.ownerId,\s*package: result\.module,\s*estimateRowVersion: result\.estimateRowVersion,/);
  // The template form sends the link, null when no package is chosen.
  assert.match(dialog, /laborPackageId: form\.laborPackageId,/);
  assert.match(dialog, /guide="template\.labor"/);
});

test("Waiting Supplier Price reads its own list instead of every estimate's workspace (2026-12-09)", () => {
  const screens = readFileSync(new URL("../app/system/production/PlanningPricingScreens.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const start = screens.indexOf("export function ProductionWaitingSupplierPrice(");
  const page = screens.slice(start, screens.indexOf("\n}\n", start));
  assert.match(page, /useWaitingSupplierPrices\(allowed\)/);
  assert.doesNotMatch(page, /usePrices\(/);
  assert.match(screens, /const result = await listWaitingSupplierPrices\(\);/);
  const kit = readFileSync(new URL("../app/system/tomas-ui/EstimatingLibraryPages.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const view = kit.slice(kit.indexOf("export function WaitingSupplierPriceView("), kit.indexOf("export function PriceLibraryView("));
  assert.match(view, /rows=\{pageRows\}/);
  assert.match(view, /paging=\{paging\}/);
});

test("the Price Library reads estimate prices in one request and history pages in parallel (2026-12-09)", () => {
  const screens = readFileSync(new URL("../app/system/production/PlanningPricingScreens.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const start = screens.indexOf("async function loadPriceRecords(");
  const loader = screens.slice(start, screens.indexOf("\n}\n", start));
  assert.match(loader, /listEstimatePriceLines\(\)/);
  assert.doesNotMatch(screens, /loadEstimateCostWorkspace/);
  assert.match(screens, /mapSettledLimited\(\s*Array\.from\(\{ length: Math\.max\(0, pages - 1\) \}/);
});
