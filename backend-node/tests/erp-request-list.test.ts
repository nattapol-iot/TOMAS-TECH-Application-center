import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig } from "../src/config.js";
import { erpRequestArguments, type ErpHeader, type ErpLine, type ErpRequest } from "../src/erp-purchasing.js";
import {
  erpSupplierNumber,
  inPieces,
  isFinalRequestList,
  isFullyOrdered,
  lineOnErpPr,
  PURCHASE_LIST_TOOLS,
  purchaseListAddCalls,
  purchaseListItem,
  purchaseListOutcome,
  readPurchaseList,
  readPurchaseListAdded,
  readPurchaseListRemoval,
  requestListLabel,
  requestListLineRef,
  requestListProblem,
  requestStatusFor,
  routeLines,
  supplierGroupRef,
} from "../src/erp-request-list.js";

const header: ErpHeader = {
  pr_no: "PR-2611-0007",
  erp_ref: "ENGAPP-PR-11111111-2222-4333-8444-555555555555",
  erp_department: "IOT",
  required_date: "2026-12-04T00:00:00Z",
  purpose: null,
  project_no: "PJ260017",
  project_name: "AMR fleet",
  bom_no: "BOM-2611-0002",
};
const line = (over: Partial<ErpLine> = {}): ErpLine => ({
  line_type: "Planned",
  item_code: "PLC-01",
  part_no: "KV-X520",
  description: "PLC",
  brand: "Keyence",
  qty: 2,
  unit: "pcs",
  unit_price: 1000,
  remark: null,
  budget_module: "Panel",
  original_code: null,
  ...over,
});
const base = {
  NODE_ENV: "development",
  Authentication__Mode: "Development",
  ConnectionStrings__IoTTeamCenter: "Server=unused;Database=Unused;User ID=test;Password=test;Encrypt=true",
  DocumentStorage__RootPath: ".",
};
const erpPr = (over: Partial<ErpRequest> = {}): ErpRequest => ({
  pr_id: 5,
  pr_no: "PR2612-0005",
  external_ref: "R-S7",
  status: "QUOTES_PENDING",
  status_label: "Quotes pending",
  revision_no: 0,
  requester: { employee_id: 7, name: "Requester" },
  rejection_reason: null,
  po_no: null,
  url: "https://erp.example/pr/5",
  ...over,
});

test("the Purchase list tools are the ERP team's, named in one place", () => {
  assert.deepEqual(PURCHASE_LIST_TOOLS, { add: "project_purchase_items_add", list: "project_purchase_items_list", remove: "project_purchase_items_delete" });
});

test("a line's key is the request's external_ref and its place, from 1; a supplier's PR has its own external_ref", () => {
  assert.equal(requestListLineRef(header.erp_ref, 0), "ENGAPP-PR-11111111-2222-4333-8444-555555555555-1");
  assert.equal(requestListLineRef(header.erp_ref, 11), "ENGAPP-PR-11111111-2222-4333-8444-555555555555-12");
  assert.equal(supplierGroupRef(header.erp_ref, 42), "ENGAPP-PR-11111111-2222-4333-8444-555555555555-S42");
  // Both stay inside the ERP's 100 characters.
  assert.ok(supplierGroupRef(header.erp_ref, 2 ** 31).length <= 100);
});

test("only a whole number is an ERP supplier id", () => {
  assert.equal(erpSupplierNumber("117"), 117);
  assert.equal(erpSupplierNumber(" 117 "), 117);
  assert.equal(erpSupplierNumber(117), 117);
  for (const odd of [null, undefined, "", "0", "-3", "12a", "1.5", "99999999999999999999"]) assert.equal(erpSupplierNumber(odd), null, String(odd));
});

test("lines with a supplier the ERP knows go on one PR per supplier; the others to the Purchase list (owner 2026-12-09)", () => {
  const routed = routeLines([
    { supplierId: 3, supplierName: "Keyence", erpSupplierId: 117, tag: "a" },
    { supplierId: null, supplierName: null, erpSupplierId: null, tag: "b" },
    { supplierId: 9, supplierName: "Local shop", erpSupplierId: null, tag: "c" },
    { supplierId: 3, supplierName: "Keyence", erpSupplierId: 117, tag: "d" },
    { supplierId: 4, supplierName: "SMC", erpSupplierId: 204, tag: "e" },
  ]);
  assert.deepEqual(
    routed.groups.map((group) => [group.supplierId, group.erpSupplierId, group.supplierName, group.lines.map(({ line, index }) => `${line.tag}${index}`)]),
    [
      [3, 117, "Keyence", ["a0", "d3"]],
      [4, 204, "SMC", ["e4"]],
    ],
  );
  // A supplier the ERP does not know is only a suggestion: the line waits in the Purchase list with that name.
  assert.deepEqual(
    routed.list.map(({ line, index }) => `${line.tag}${index}`),
    ["b1", "c2"],
  );
  assert.deepEqual(routeLines([]), { groups: [], list: [] });
});

test("a line marked no QT yet goes to the Purchase list even with a supplier the ERP knows (owner 2026-12-09)", () => {
  // The ERP makes no PR through MCP with a line that names no QT of a project that has QTs; the Purchase list takes it.
  const routed = routeLines([
    { supplierId: 3, supplierName: "Keyence", erpSupplierId: 117, noQuotation: true, tag: "a" },
    { supplierId: 3, supplierName: "Keyence", erpSupplierId: 117, tag: "b" },
    { supplierId: 3, supplierName: "Keyence", erpSupplierId: 117, noQuotation: false, tag: "c" },
  ]);
  assert.deepEqual(
    routed.groups.map((group) => [group.supplierId, group.lines.map(({ line, index }) => `${line.tag}${index}`)]),
    [[3, ["b1", "c2"]]],
  );
  assert.deepEqual(
    routed.list.map(({ line, index }) => `${line.tag}${index}`),
    ["a0"],
  );
});

test("a supplier's ERP PR carries suggested_supplier_id; a request sent as one PR carries none", () => {
  const withSupplier = erpRequestArguments({ ...header, erp_ref: supplierGroupRef(header.erp_ref, 3) }, [line()], "https://app.example/", 117);
  assert.equal(withSupplier.suggested_supplier_id, 117);
  assert.equal(withSupplier.external_ref, "ENGAPP-PR-11111111-2222-4333-8444-555555555555-S3");
  assert.equal("suggested_supplier_id" in erpRequestArguments(header, [line()], "https://app.example/"), false);
});

test("a Purchase list item has the ERP's fields only, within its limits", () => {
  assert.deepEqual(
    purchaseListItem({
      ...line({ material: "SS400", treatment: "Zn", remark: "fit on site", detail: "t=3", need_by: "2026-12-20" }),
      line_ref: "R-1",
      supplier_name: "Local shop",
      drawing_no: "MZ08-U001",
      unit_name: "MASTER VALVE UNIT",
      attachment_url: "https://files.example/a.pdf",
    }),
    {
      line_ref: "R-1",
      description: "PLC",
      quantity: 2,
      unit_price: 1000,
      unit: "pcs",
      part_number: "KV-X520",
      brand: "Keyence",
      supplier: "Local shop",
      drawing_no: "MZ08-U001",
      unit_name: "MASTER VALVE UNIT",
      material: "SS400",
      treatment: "Zn",
      attachment_url: "https://files.example/a.pdf",
    },
  );
  // Empty fields stay out; no unit is PCS; the item code stands in for a missing part number; a link the ERP would refuse is left out.
  assert.deepEqual(purchaseListItem({ ...line({ part_no: "", brand: " ", unit: "", unit_price: 0 }), line_ref: "R-2", supplier_name: null, attachment_url: "\\\\nas\\a.pdf" }), {
    line_ref: "R-2",
    description: "PLC",
    quantity: 2,
    unit_price: 0,
    unit: "PCS",
    part_number: "PLC-01",
  });
  const long = purchaseListItem({ ...line({ description: "x".repeat(2100), brand: "b".repeat(130), unit: "u".repeat(30) }), line_ref: "R-3" });
  assert.equal(String(long.description).length, 2000);
  assert.equal(String(long.brand).length, 120);
  assert.equal(String(long.unit).length, 20);
});

test("more than 200 lines go in further add calls, each for the project", () => {
  const lines = Array.from({ length: 401 }, (_, index) => ({ ...line(), line_ref: `R-${index + 1}` }));
  const calls = purchaseListAddCalls("PJ260017", lines);
  assert.deepEqual(
    calls.map((call) => [call.project_no, (call.items as unknown[]).length]),
    [
      ["PJ260017", 200],
      ["PJ260017", 200],
      ["PJ260017", 1],
    ],
  );
  assert.equal((calls[2]!.items as Record<string, unknown>[])[0]!.line_ref, "R-401");
  assert.deepEqual(inPieces([1, 2, 3], 2), [[1, 2], [3]]);
  assert.deepEqual(inPieces([]), []);
});

test("a project still on its placeholder number is stopped before the ERP is asked", () => {
  assert.equal(requestListProblem(header), null);
  assert.match(requestListProblem({ project_no: "PJ000000" })!, /placeholder number PJ000000.*Give the project its ERP number/);
  assert.match(requestListProblem({ project_no: "" })!, /placeholder number PJ000000/);
});

test("the project's Purchase list is read by line_ref: waiting, on a PR, on a PO; lines not ours are left out", () => {
  const list = readPurchaseList({
    project: { project_no: "PJ260017", url: "https://erp.example/projects/572" },
    items: [
      { item_id: 31, line_ref: "R-1", description: "PLC", status: "PENDING" },
      { item_id: 32, line_ref: null, description: "Added in the ERP" },
    ],
    ordered_lines: [
      { source: "pr", doc_no: "PR2612-0001", status: "PENDING_MANAGER", supplier: "Keyence", quantity: 1, line_ref: "R-2" },
      { source: "po", doc_no: "PO2612-0003", status: "ISSUED", supplier: "Keyence", quantity: "1", line_ref: "R-2" },
      { source: "pr", doc_no: "PR2612-0004", status: "APPROVED", supplier: "SMC", quantity: 3, line_ref: "R-3" },
      { source: "po", doc_no: "PO2612-0009", line_ref: null },
      { source: "pr", line_ref: "R-4" },
    ],
  });
  assert.equal(list.projectUrl, "https://erp.example/projects/572");
  assert.deepEqual([...list.byRef.keys()], ["R-1", "R-2", "R-3"]);
  assert.deepEqual(list.byRef.get("R-1"), { lineRef: "R-1", itemId: 31, status: "WAITING", statusLabel: "PENDING", orders: [], cancelledReason: null, url: "https://erp.example/projects/572" });
  // Split by Purchasing over a PR and a PO: any piece on a PO makes the line ordered.
  assert.deepEqual(list.byRef.get("R-2")!.status, "ORDERED");
  assert.deepEqual(list.byRef.get("R-2")!.orders, [
    { prNo: "PR2612-0001", poNo: null, quantity: 1, supplierName: "Keyence", url: null },
    { prNo: null, poNo: "PO2612-0003", quantity: 1, supplierName: "Keyence", url: null },
  ]);
  assert.equal(list.byRef.get("R-3")!.status, "IN_PR");
  assert.deepEqual(readPurchaseList(null).byRef.size, 0);
  assert.deepEqual(readPurchaseList({ items: "none", ordered_lines: 3 }).byRef.size, 0);
});

test("a line missing from the Purchase list is cancelled only when the ERP once had it", () => {
  const list = readPurchaseList({ project: { url: "https://erp.example/projects/572" }, items: [{ item_id: 31, line_ref: "R-1" }] });
  assert.equal(purchaseListOutcome("R-1", list, true).status, "WAITING");
  const gone = purchaseListOutcome("R-9", list, true);
  assert.equal(gone.status, "CANCELLED");
  assert.match(gone.cancelledReason!, /No longer in the project's Purchase list/);
  // Never confirmed (a sheet uploaded by hand, or just added): it still waits, and keeps the item id the add gave it.
  assert.deepEqual(purchaseListOutcome("R-9", list, false), {
    lineRef: "R-9",
    itemId: null,
    status: "WAITING",
    statusLabel: "Not in the Purchase list yet",
    orders: [],
    cancelledReason: null,
    url: "https://erp.example/projects/572",
    group: null,
  });
  assert.equal(purchaseListOutcome("R-9", list, false, 77).itemId, 77);
  assert.deepEqual(
    [...readPurchaseListAdded({ results: [{ item_id: 31, line_ref: "R-1", created: true }, { item_id: "32", line_ref: "R-2", created: false }, { item_id: 5 }] })],
    [
      ["R-1", 31],
      ["R-2", 32],
    ],
  );
  assert.equal(readPurchaseListAdded(null).size, 0);
});

test("a line on its supplier's PR follows that PR: with Purchasing, ordered, closed, or deleted", () => {
  assert.deepEqual(lineOnErpPr("R-1", "R-S7", "Keyence", erpPr()), {
    lineRef: "R-1",
    itemId: null,
    status: "IN_PR",
    statusLabel: "Quotes pending",
    orders: [{ prNo: "PR2612-0005", poNo: null, quantity: null, supplierName: "Keyence", url: "https://erp.example/pr/5" }],
    cancelledReason: null,
    url: "https://erp.example/pr/5",
    group: "R-S7",
  });
  const ordered = lineOnErpPr("R-1", "R-S7", "Keyence", erpPr({ status: "CONVERTED", status_label: "Converted", po_no: "PO2612-0011" }));
  assert.equal(ordered.status, "ORDERED");
  assert.equal(ordered.orders[0]!.poNo, "PO2612-0011");
  const rejected = lineOnErpPr("R-1", "R-S7", "Keyence", erpPr({ status: "REJECTED", status_label: "Rejected", rejection_reason: "Wrong part" }));
  assert.deepEqual([rejected.status, rejected.cancelledReason], ["CANCELLED", "Wrong part"]);
  assert.equal(lineOnErpPr("R-1", "R-S7", "Keyence", erpPr({ status: "CANCELLED", status_label: "Cancelled" })).status, "CANCELLED");
  const deleted = lineOnErpPr("R-1", "R-S7", "Keyence", null);
  assert.deepEqual([deleted.status, deleted.orders], ["CANCELLED", []]);
});

test("what project_purchase_items_delete did with each line", () => {
  assert.deepEqual(
    readPurchaseListRemoval({
      results: [
        { item_id: 31, line_ref: "R-1", result: "deleted" },
        { line_ref: "R-2", result: "in_pr", pr_no: "PR2612-0001" },
        { line_ref: "R-3", result: "not_found" },
      ],
      deleted: 1,
    }),
    [
      { lineRef: "R-1", itemId: 31, result: "deleted", prNo: null },
      { lineRef: "R-2", itemId: null, result: "in_pr", prNo: "PR2612-0001" },
      { lineRef: "R-3", itemId: null, result: "not_found", prNo: null },
    ],
  );
  assert.deepEqual(readPurchaseListRemoval({}), []);
});

test("the request's ERP label says how many PRs, how many lines wait in the list, and n/m ordered, in 50 characters", () => {
  const of = (...entries: Array<[string, string | null]>) => entries.map(([status, group]) => ({ status, group })) as { status: "WAITING" | "IN_PR" | "ORDERED" | "CANCELLED"; group: string | null }[];
  assert.equal(requestListLabel(of(["IN_PR", "R-S3"], ["ORDERED", "R-S3"], ["ORDERED", "R-S4"], ["WAITING", null])), "2 PR · 1 in list · 2/4 ordered");
  assert.equal(requestListLabel(of(["WAITING", null], ["WAITING", null])), "2 in list · 0/2 ordered");
  assert.equal(requestListLabel(of(["IN_PR", "R-S3"])), "1 PR · 0/1 ordered");
  assert.equal(requestListLabel([]), "Request List");
  // The request page reads "n/m ordered" from it.
  assert.match(requestListLabel(of(["ORDERED", null])), /(\d+)\/(\d+) ordered/);
});

test("a request is fully ordered when every line has a PO or was cancelled", () => {
  const of = (...statuses: string[]) => statuses.map((status) => ({ status })) as { status: "WAITING" | "IN_PR" | "ORDERED" | "CANCELLED" }[];
  assert.equal(isFullyOrdered(of("ORDERED", "CANCELLED", "ORDERED")), true);
  assert.equal(isFullyOrdered(of("ORDERED", "IN_PR")), false);
  assert.equal(isFullyOrdered(of("CANCELLED", "CANCELLED")), false, "nothing was ordered");
  assert.equal(isFullyOrdered([]), false);
  assert.equal(requestStatusFor(of("ORDERED", "CANCELLED"), "Approved"), "Converted to PO");
  assert.equal(requestStatusFor(of("CANCELLED", "CANCELLED"), "Approved"), "Rejected");
  assert.equal(requestStatusFor(of("WAITING", "ORDERED"), "Approved"), "Approved");
  assert.equal(requestStatusFor([], "Approved"), "Approved");
  assert.equal(isFinalRequestList(of("ORDERED", "CANCELLED")), true);
  assert.equal(isFinalRequestList(of("CANCELLED")), true);
  assert.equal(isFinalRequestList(of("ORDERED", "WAITING")), false);
});

test("the server routes by supplier unless told otherwise (2026-12-09)", () => {
  assert.equal(loadConfig(base).pegasusRequestList, "tool");
  assert.equal(loadConfig({ ...base, PEGASUS_REQUEST_LIST: "off" }).pegasusRequestList, "off");
  assert.equal(loadConfig({ ...base, PEGASUS_REQUEST_LIST: "excel" }).pegasusRequestList, "excel");
  assert.throws(() => loadConfig({ ...base, PEGASUS_REQUEST_LIST: "on" }), /PEGASUS_REQUEST_LIST must be off, excel or tool/);
});

test("a line's PR-Form fields reach an ERP PR in its remark (migration 115)", async () => {
  const { erpLineRemark } = await import("../src/erp-purchasing.js");
  const formed = line({ material: "SS400", treatment: "Zinc", detail: "t=3", need_by: "2026-12-01", part_of: "MANIFOLD-1" });
  assert.equal(erpLineRemark(formed), "Module Panel · Item PLC-01 · Part of MANIFOLD-1 · Material SS400 · Treatment Zinc · Detail t=3 · Need by 2026-12-01");
  assert.equal(erpLineRemark(line()), "Module Panel · Item PLC-01");
});
