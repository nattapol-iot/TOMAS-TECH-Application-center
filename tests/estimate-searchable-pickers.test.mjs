import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { customerPickerOptions, pickedId, pickerValueOf, supplierPickerOptions } from "../lib/estimate-picker-options.ts";
import { translate } from "../app/system/i18n.ts";

/* Estimate Cost QA handoff (2026-11-27): the estimate list's customer filter and the supplier of a set price and of a
   travel expense are searchable pickers (SearchSelect), and a set price requires its supplier and quotation reference. */

const root = new URL("../", import.meta.url);
const source = async (path) => (await readFile(new URL(path, root), "utf8")).replace(/\r\n/g, "\n");

// SearchSelect's own match: what is typed, lower-cased, inside label + detail + searchText (pinned below).
const matches = (options, typed) => {
  const needle = typed.trim().toLocaleLowerCase();
  return options.filter((option) => `${option.label} ${option.detail ?? ""} ${option.searchText ?? ""}`.toLocaleLowerCase().includes(needle)).map((option) => option.value);
};

const customers = [
  { id: 1, code: "C-001", name: "Siam Cement", nameTh: "สยามซีเมนต์", nameEn: "Siam Cement", nameJa: "サイアムセメント", shortName: "SCG", erpCode: "ERP-77" },
  { id: 2, code: "C-002", name: "Toyota Motor Thailand", nameTh: "", nameEn: "", nameJa: "", erpCode: null },
];
const suppliers = [
  { id: 5, code: "SUP-005", name: "Schneider Thailand", category: "Electrical", erpCode: "V-9001" },
  { id: 6, code: "SUP-006", name: "Siemens Thailand", category: "", erpCode: "SUP-006" },
];
const unlistedCustomer = (id) => `Customer #${id}`;
const unlistedSupplier = (id) => `Supplier #${id} (inactive)`;

test("customer options match the name in every language, the short name, the code and the ERP code", () => {
  const options = customerPickerOptions(customers, undefined, unlistedCustomer);
  assert.deepEqual(options[0], { value: "1", label: "C-001 — Siam Cement", detail: "สยามซีเมนต์ / サイアムセメント", searchText: "SCG ERP-77" });
  // Nothing to add beyond code and name: no empty detail or search text.
  assert.deepEqual(options[1], { value: "2", label: "C-002 — Toyota Motor Thailand" });
  assert.deepEqual(matches(options, "c-002"), ["2"]);
  assert.deepEqual(matches(options, "toyota"), ["2"]);
  assert.deepEqual(matches(options, "สยาม"), ["1"]);
  assert.deepEqual(matches(options, "セメント"), ["1"]);
  assert.deepEqual(matches(options, "scg"), ["1"]);
  assert.deepEqual(matches(options, "erp-77"), ["1"]);
  assert.deepEqual(matches(options, "no such customer"), []);
});

test("supplier options match the name, the code and the ERP code, and show the category", () => {
  const options = supplierPickerOptions(suppliers, undefined, unlistedSupplier);
  assert.deepEqual(options[0], { value: "5", label: "SUP-005 — Schneider Thailand", detail: "Electrical", searchText: "V-9001" });
  // An ERP code equal to the app code is not repeated, and an empty category shows nothing.
  assert.deepEqual(options[1], { value: "6", label: "SUP-006 — Siemens Thailand" });
  assert.deepEqual(matches(options, "sup-006"), ["6"]);
  assert.deepEqual(matches(options, "schneider"), ["5"]);
  assert.deepEqual(matches(options, "v-9001"), ["5"]);
  assert.deepEqual(matches(options, "thailand"), ["5", "6"]);
});

test("a chosen id the register no longer lists stays chosen and shown first", () => {
  assert.deepEqual(supplierPickerOptions(suppliers, 42, unlistedSupplier)[0], { value: "42", label: "Supplier #42 (inactive)" });
  assert.deepEqual(customerPickerOptions(customers, 9, unlistedCustomer)[0], { value: "9", label: "Customer #9" });
  // A listed choice is not repeated, and nothing chosen adds nothing.
  assert.equal(supplierPickerOptions(suppliers, 5, unlistedSupplier).length, suppliers.length);
  assert.equal(supplierPickerOptions(suppliers, 0, unlistedSupplier).length, suppliers.length);
  assert.equal(customerPickerOptions(customers, undefined, unlistedCustomer).length, customers.length);
});

test("picker values round-trip the numeric ids; clearing gives no id", () => {
  assert.equal(pickerValueOf(5), "5");
  assert.equal(pickerValueOf(0), "");
  assert.equal(pickerValueOf(undefined), "");
  assert.equal(pickerValueOf(null), "");
  assert.equal(pickedId("5"), 5);
  assert.equal(pickedId(""), undefined);
  assert.equal(pickedId("0"), undefined);
  assert.equal(pickedId("All customers"), undefined);
});

test("SearchSelect still matches label, detail and search text, and can name its own error", async () => {
  const picker = await source("app/system/production/SearchSelect.tsx");
  assert.match(picker, /options\.filter\(\(option\) => `\$\{option\.label\} \$\{option\.detail \?\? ""\} \$\{option\.searchText \?\? ""\}`\.toLocaleLowerCase\(\)\.includes\(needle\)\)/);
  assert.match(picker, /aria-invalid=\{invalid \|\| undefined\}\s+aria-describedby=\{describedBy\}/);
  // Escape closes an open list without closing the dialog around it; Enter never submits while searching.
  assert.match(picker, /if \(handleMenuKeys\(event, keys\)\) return;/);
  assert.match(picker, /if \(event\.key === "Enter" && query !== null\) event\.preventDefault\(\);/);
});

test("the estimate list's customer filter searches and keeps the All customers, paging and chip behaviour", async () => {
  const screen = await source("app/system/production/EstimateScreens.tsx");
  const list = screen.match(/export function ProductionEstimates\([\s\S]*?\n\}\n/)?.[0] ?? "";
  assert.match(list, /<SearchSelect\s+value=\{customerId === "All customers" \? "" : customerId\}/);
  assert.match(list, /options=\{customerPickerOptions\(bootstrap\.customers, Number\(customerId\) \|\| undefined,/);
  assert.match(list, /onChange=\{\(value\) => \{\s*setCustomerId\(value \|\| "All customers"\);\s*resetPage\(\);\s*\}\}/);
  // The request still sends no customer for "All customers".
  assert.match(list, /customerId: customerId === "All customers" \? undefined : Number\(customerId\),/);
  assert.doesNotMatch(list, /<FilterSelect\s+label="Customer"/);
  // The other filters are unchanged selects.
  for (const label of ["Project type", "Owner", "Department", "Revision"]) assert.match(list, new RegExp(`<FilterSelect\\s+label="${label}"`));
});

test("the travel expense supplier is an optional search that saves no supplier when cleared", async () => {
  const screen = await source("app/system/production/EstimateScreens.tsx");
  const expense = screen.match(/function ExpenseEditor\([\s\S]*?\n\}\n/)?.[0] ?? "";
  assert.match(expense, /<Field label="Supplier">\s*<SearchSelect\s+value=\{pickerValueOf\(form\.supplierId\)\}/);
  assert.match(expense, /supplierPickerOptions\(\s*bootstrap\.suppliers,\s*form\.supplierId,/);
  assert.match(expense, /onChange=\{\(value\) => update\("supplierId", pickedId\(value\)\)\}/);
  assert.doesNotMatch(expense, /<select value=\{form\.supplierId/);
  // Supplier stays outside the save check: an expense may have none.
  assert.doesNotMatch(expense.match(/const valid = Boolean\([\s\S]*?\);/)?.[0] ?? "", /supplierId/);
});

test("a set price requires its supplier and quotation reference, says so under each field and keeps Save disabled", async () => {
  const editor = await source("app/system/production/EstimatePriceSetEditor.tsx");
  assert.match(editor, /const supplierMissing = !\(supplier > 0\),\s+referenceMissing = !reference\.trim\(\);/);
  assert.match(editor, /const valid =\s+members\.length > 0 &&\s+name\.trim\(\) &&\s+!referenceMissing &&\s+!supplierMissing &&/);
  assert.match(editor, /<Field label="Supplier \*">\s*<SearchSelect\s+value=\{pickerValueOf\(supplier\)\}\s+options=\{supplierPickerOptions\(bootstrap\.suppliers, supplier,/);
  assert.match(editor, /onChange=\{\(value\) => setSupplier\(pickedId\(value\) \?\? 0\)\}\s+required\s+invalid=\{supplierMissing\}\s+describedBy=\{supplierMissing \? supplierNoteId : undefined\}/);
  assert.match(editor, /\{supplierMissing \? \(\s*<small id=\{supplierNoteId\} className="field-error">/);
  assert.match(
    editor,
    /<Field label="Quotation reference \*">\s*<input\s+required\s+aria-invalid=\{referenceMissing \|\| undefined\}\s+aria-describedby=\{referenceMissing \? referenceNoteId : undefined\}/,
  );
  assert.match(editor, /\{referenceMissing \? \(\s*<small id=\{referenceNoteId\} className="field-error">/);
  assert.match(editor, /className="btn primary" disabled=\{busy \|\| !valid\} onClick=\{\(\) => void save\(\)\}>\s*Save set\s*</);
  // The request is unchanged.
  assert.match(editor, /supplierId: supplier,\s+referenceNumber: reference,\s+\}\),/);
  assert.doesNotMatch(editor, /<select value=\{supplier\}/);
});

test("the changed labels read in Thai, English and Japanese", () => {
  assert.equal(translate("Supplier *", "EN"), "Supplier *");
  assert.equal(translate("Supplier *", "TH"), "ผู้ขาย *");
  assert.equal(translate("Supplier *", "JP"), "仕入先 *");
  assert.equal(translate("Quotation reference *", "EN"), "Quotation reference *");
  assert.equal(translate("Quotation reference *", "TH"), "อ้างอิงใบเสนอราคา *");
  assert.equal(translate("Quotation reference *", "JP"), "見積参照番号 *");
  // The shared picker words reused from CRM have their own text in every language.
  for (const key of ["Supplier", "CRM.noMatch", "CRM.clearChoice", "CRM.showOptions", "CRM.listCut"]) {
    const [en, th, jp] = ["EN", "TH", "JP"].map((lang) => translate(key, lang));
    assert.ok(en && !en.startsWith("CRM."), `${key} has no English text`);
    assert.notEqual(th, en, `${key} has no Thai text`);
    assert.notEqual(jp, en, `${key} has no Japanese text`);
  }
});
