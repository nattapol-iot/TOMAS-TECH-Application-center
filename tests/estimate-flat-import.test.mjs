import assert from "node:assert/strict";
import test from "node:test";
import { FLAT_IMPORT_FIELD_TEXT, FLAT_IMPORT_REASON_TEXT, flatImportGate, readFlatImport, sheetDate, sheetNumber, summarizeFlatImport } from "../lib/estimate-flat-import.ts";
import { priceSetChanges, priceSetSources, priceSetSourcesDiffer, initialPriceSetSource } from "../lib/estimate-price-set-sources.ts";

/* Estimate Cost UX audit 2026-11-28 (P1): the general table import names every row it will not import and why, keeps the
   sheet row numbers, and asks before importing only part of a file. A price set shows where its items' prices came from. */

const CATEGORIES = [
  ["01", "Hardware"],
  ["02", "Software"],
  ["03", "Electrical"],
];
const context = (overrides = {}) => ({
  categories: CATEGORIES,
  allowedCodes: ["01", "02", "03"],
  suppliers: [{ id: 4, code: "SUP-4", name: "Omron Thailand" }],
  priceSources: ["Supplier Quotation", "Price Library", "Manual Estimate"],
  referenceProject: "EST-001",
  ownerId: 7,
  today: "2026-11-28",
  ...overrides,
});
const row = (values) => ({ Category: "01", Description: "PLC", Qty: 2, "Unit Cost": 1500, ...values });

test("numbers and dates are read strictly, never as their leading digits or as zero", () => {
  assert.equal(sheetNumber(12), 12);
  assert.equal(sheetNumber("1,250.50"), 1250.5);
  assert.equal(sheetNumber(" ฿ 900 "), 900);
  assert.equal(sheetNumber("1500 THB"), 1500);
  assert.equal(sheetNumber(""), undefined);
  assert.equal(sheetNumber("12abc"), null);
  assert.equal(sheetNumber("1-2"), null);
  assert.equal(sheetNumber("-3"), -3);
  assert.equal(sheetDate(46000), "2025-12-09");
  assert.equal(sheetDate("2026-11-01"), "2026-11-01");
  assert.equal(sheetDate("not a date"), null);
  assert.equal(sheetDate(""), undefined);
});

test("a clean file is ready row by row, with the sheet row numbers kept", () => {
  const rows = readFlatImport(
    [
      { rowNumber: 2, row: row({ "Item Code": "PLC-1", Supplier: "Omron Thailand", Reference: "Q-9" }) },
      { rowNumber: 5, row: row({ Description: "Cable", Qty: "10", "Unit Cost": "" }) },
    ],
    context(),
  );
  assert.deepEqual(
    rows.map((entry) => entry.rowNumber),
    [2, 5],
  );
  assert.ok(rows.every((entry) => entry.seed));
  assert.equal(rows[0].seed.supplierId, 4);
  // Supplier Quotation only with its evidence: a supplier and a quotation reference.
  assert.equal(rows[0].seed.priceSource, "Supplier Quotation");
  // An empty price is a line waiting for its price, recorded as a manual estimate, never as a supplier quotation.
  assert.equal(rows[1].seed.unitCost, 0);
  assert.equal(rows[1].seed.priceSource, "Manual Estimate");
  // A row without a code keeps its sheet row in the code it gets.
  assert.equal(rows[1].seed.itemCode, "IMPORT-0005");
  assert.equal(rows[1].seed.module, "Hardware");
  const summary = summarizeFlatImport(rows);
  assert.deepEqual(summary, { total: 2, ready: 2, blocked: 0, warned: 0, blockedRows: [] });
  assert.equal(flatImportGate(summary, false), "all");
});

test("every invalid field is listed with the value read and the reason, and an all-invalid file imports nothing", () => {
  const rows = readFlatImport(
    [
      { rowNumber: 2, row: row({ Qty: 0, "Unit Cost": -5 }) },
      { rowNumber: 3, row: row({ Qty: 1.5 }) },
      { rowNumber: 4, row: row({ Description: "", Qty: "abc" }) },
      { rowNumber: 6, row: row({ Category: "99" }) },
      { rowNumber: 7, row: row({ "Unit Cost": 1.23456, "Price Source": "Guess" }) },
      { rowNumber: 8, row: row({ Qty: 1_000_000_000, "Unit Cost": 999_999_999.9 }) },
    ],
    context(),
  );
  const reasons = (index) => rows[index].problems.map((problem) => `${problem.field}:${problem.reason}:${problem.value}`);
  assert.deepEqual(reasons(0), ["quantity:atLeastOne:0", "unitCost:negative:-5"]);
  assert.deepEqual(reasons(1), ["quantity:wholeNumber:1.5"]);
  assert.deepEqual(reasons(2), ["description:required:", "quantity:notNumber:abc"]);
  assert.deepEqual(reasons(3), ["category:unknownCategory:99"]);
  assert.deepEqual(reasons(4), ["unitCost:decimals:1.23456", "priceSource:unknownPriceSource:Guess"]);
  assert.deepEqual(reasons(5), ["lineTotal:totalTooLarge:999999999900000000"]);
  assert.ok(rows.every((entry) => entry.seed === null));
  assert.ok(rows.every((entry) => entry.problems.every((problem) => problem.severity === "error")));
  const summary = summarizeFlatImport(rows);
  assert.equal(summary.ready, 0);
  assert.deepEqual(summary.blockedRows, [2, 3, 4, 6, 7, 8]);
  assert.equal(flatImportGate(summary, true), "none");
  assert.equal(flatImportGate(summarizeFlatImport([]), true), "empty");
});

test("a mixed file needs confirmation before only its ready rows are imported", () => {
  const rows = readFlatImport(
    [
      { rowNumber: 2, row: row({}) },
      { rowNumber: 3, row: row({ Qty: 0 }) },
      { rowNumber: 4, row: row({ Supplier: "Unknown Co", "Price Date": "someday" }) },
    ],
    context(),
  );
  const summary = summarizeFlatImport(rows);
  assert.deepEqual(summary, { total: 3, ready: 2, blocked: 1, warned: 1, blockedRows: [3] });
  assert.equal(flatImportGate(summary, false), "confirm");
  assert.equal(flatImportGate(summary, true), "partial");
  // Warnings say what is used instead and do not stop the row.
  assert.deepEqual(
    rows[2].problems.map((problem) => [problem.field, problem.reason, problem.severity]),
    [
      ["supplier", "supplierNotFound", "warning"],
      ["priceDate", "dateUnreadable", "warning"],
    ],
  );
  assert.equal(rows[2].seed.supplierId, undefined);
  assert.equal(rows[2].seed.priceDate, "2026-11-28");
});

test("a category the person may not add to is named, not quietly dropped", () => {
  const [entry] = readFlatImport([{ rowNumber: 9, row: row({ Category: "Electrical" }) }], context({ allowedCodes: ["01"] }));
  assert.equal(entry.seed, null);
  assert.deepEqual(entry.problems[0], { field: "category", value: "Electrical", reason: "categoryNotAllowed", severity: "error" });
  // An empty category keeps the established default (01) and is checked the same way.
  const [fallback] = readFlatImport([{ rowNumber: 2, row: row({ Category: "" }) }], context({ allowedCodes: ["02"] }));
  assert.equal(fallback.problems[0].reason, "categoryNotAllowed");
});

test("every field name and reason reads in Thai, English and Japanese", () => {
  for (const table of [FLAT_IMPORT_FIELD_TEXT, FLAT_IMPORT_REASON_TEXT]) {
    for (const [key, words] of Object.entries(table)) {
      assert.equal(words.length, 3, key);
      assert.ok(
        words.every((word) => word.trim()),
        key,
      );
      assert.notEqual(words[0], words[1], `${key} has no Thai text`);
      assert.notEqual(words[2], words[1], `${key} has no Japanese text`);
    }
  }
});

const member = (id, supplierId, referenceNumber, lineTotal = 100) => ({
  id,
  itemCode: `P-${id}`,
  description: `Part ${id}`,
  supplierId,
  supplierName: supplierId ? `S${supplierId}` : null,
  referenceNumber,
  lineTotal,
});

test("price set sources: same, mixed, missing and an existing set", () => {
  const same = [member(1, 4, "Q-1"), member(2, 4, " Q-1 ")];
  assert.equal(priceSetSourcesDiffer(same), false);
  assert.deepEqual(initialPriceSetSource(same), { supplierId: 4, referenceNumber: "Q-1" });
  assert.deepEqual(priceSetChanges(same, 4, "Q-1"), []);

  // Mixed (another supplier and no reference): nothing is taken from the first row; both sources are listed.
  const mixed = [member(1, 4, "Q-1", 300), member(2, 9, null, 200)];
  assert.equal(priceSetSourcesDiffer(mixed), true);
  assert.deepEqual(initialPriceSetSource(mixed), { supplierId: 0, referenceNumber: "" });
  const groups = priceSetSources(mixed);
  assert.deepEqual(
    groups.map((group) => [group.supplierId, group.referenceNumber, group.lineIds, group.total]),
    [
      [4, "Q-1", [1], 300],
      [9, "", [2], 200],
    ],
  );
  const changes = priceSetChanges(mixed, 4, "Q-1");
  assert.deepEqual(
    changes.map((change) => [change.lineId, change.supplierChanges, change.referenceChanges, change.supplierFrom, change.referenceFrom]),
    [[2, true, true, 9, ""]],
  );

  // Missing everywhere: one source (nothing), so no confirmation, but both fields start empty and are required.
  const missing = [member(1, null, null), member(2, null, "")];
  assert.equal(priceSetSourcesDiffer(missing), false);
  assert.deepEqual(initialPriceSetSource(missing), { supplierId: 0, referenceNumber: "" });
  assert.equal(priceSetChanges(missing, 4, "Q-2").length, 2);

  // An existing set starts from its own header.
  assert.deepEqual(initialPriceSetSource(mixed, { supplierId: 9, referenceNumber: "Q-SET" }), { supplierId: 9, referenceNumber: "Q-SET" });
});
