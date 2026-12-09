/**
 * Where an approved request's lines go in the Pegasus ERP when the server routes them (PEGASUS_REQUEST_LIST=tool), as the ERP team
 * asked on 2026-12-08 (PEGASUS_ERP_BUY_LIST_OR_PR_TH.md) and the owner chose on 2026-12-09:
 *   - a line whose supplier the ERP knows goes on an ERP PR, one PR per supplier (purchase_request_create, suggested_supplier_id);
 *   - every other line goes to the project's Purchase list (the ERP tab "รายการที่ต้องซื้อ"), where Purchasing finds the supplier and
 *     raises the PR itself (project_purchase_items_add). Each line carries its line_ref, which the ERP keeps on the PR and PO lines
 *     raised from it, so the app reads them back by it (project_purchase_items_list) and takes them back (project_purchase_items_delete).
 * One line goes one way only: sent both ways, Purchasing would see it twice and might order it twice.
 *
 * The Purchase list tools and their fields are named in this file only (docs: PEGASUS_ERP_REQUEST_LIST_ANSWERS_TH.md,
 * PEGASUS_ERP_PROJECT_PURCHASE_LIST_PART_SPEC_TH.md). The call itself (endpoint, headers, JSON-RPC, the person's own token, error
 * mapping) is the gateway in erp-purchasing.ts, shared with purchase_request_create.
 */
import { cut, isPlaceholder, type ErpHeader, type ErpLine, type ErpRequest } from "./erp-purchasing.js";

export const PURCHASE_LIST_TOOLS = { add: "project_purchase_items_add", list: "project_purchase_items_list", remove: "project_purchase_items_delete" } as const;
/** The most lines one project_purchase_items_add or project_purchase_items_delete takes; more go in further calls. */
export const PURCHASE_LIST_MAX_ITEMS = 200;

/**
 * What the server does with an approved request (PEGASUS_REQUEST_LIST):
 *   off    one ERP PR through purchase_request_create, as since 2026-10-28;
 *   excel  nothing is sent; the request offers "Download Excel for Request List" for the requester to upload in the ERP;
 *   tool   lines with a supplier on ERP PRs per supplier, the rest to the project's Purchase list (the default since 2026-12-09).
 */
export type RequestListMode = "off" | "excel" | "tool";
export const REQUEST_LIST_MODES: readonly RequestListMode[] = ["off", "excel", "tool"];

export type RequestListLineStatus = "WAITING" | "IN_PR" | "ORDERED" | "CANCELLED";

/** A line's key in the ERP: the request's external_ref and the line's place, counted from 1. It is what a status read comes back by. */
export const requestListLineRef = (externalRef: string, index: number): string => `${externalRef}-${index + 1}`;
/** The external_ref of the ERP PR that carries one supplier's lines of a request. Kept before the call, so a second send finds the same PR. */
export const supplierGroupRef = (externalRef: string, supplierId: number): string => `${externalRef}-S${supplierId}`;

/** The ERP's id of a supplier: the app keeps it as text (migration 099); only a whole number is one the ERP can be given. */
export function erpSupplierNumber(value: unknown): number | null {
  const raw = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  if (!/^[1-9]\d{0,15}$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/** Why these lines cannot go to the ERP by project before the ERP is asked: the Purchase list belongs to a project, so it needs its real number. */
export function requestListProblem(header: Pick<ErpHeader, "project_no">): string | null {
  if (!header.project_no || isPlaceholder(header.project_no))
    return `This project still has the placeholder number ${header.project_no || "PJ000000"}. Give the project its ERP number (Edit project), then send the request.`;
  return null;
}

export type RoutedLine = { supplierId: number | null; supplierName: string | null; erpSupplierId: number | null; noQuotation?: boolean };
export type SupplierGroup<T> = { supplierId: number; supplierName: string; erpSupplierId: number; lines: Array<{ line: T; index: number }> };

/**
 * Where each line goes: lines whose supplier the ERP knows, grouped by supplier in the order they first appear; every other line to the
 * Purchase list. A supplier known only to this app goes to the Purchase list too, its name as the suggested supplier, and so does a
 * line marked "no QT yet": the ERP makes no PR through MCP with a line that names no QT of a project that has QTs.
 */
export function routeLines<T extends RoutedLine>(lines: T[]): { groups: SupplierGroup<T>[]; list: Array<{ line: T; index: number }> } {
  const groups = new Map<number, SupplierGroup<T>>();
  const list: Array<{ line: T; index: number }> = [];
  lines.forEach((line, index) => {
    if (line.supplierId === null || line.erpSupplierId === null || line.noQuotation) {
      list.push({ line, index });
      return;
    }
    const group = groups.get(line.supplierId) ?? { supplierId: line.supplierId, supplierName: line.supplierName ?? "", erpSupplierId: line.erpSupplierId, lines: [] };
    group.lines.push({ line, index });
    groups.set(line.supplierId, group);
  });
  return { groups: [...groups.values()], list };
}

/** A line for the Purchase list: what is bought, its key, and what the drawing says of it (fields the ERP keeps on the line, not in a remark). */
export type PurchaseListLine = ErpLine & { line_ref: string; supplier_name?: string | null; drawing_no?: string | null; unit_name?: string | null; attachment_url?: string | null };

const optional = (field: string, value: string | null | undefined, max: number): Record<string, string> => {
  const clean = (value ?? "").trim();
  return clean ? { [field]: cut(clean, max) } : {};
};

/** One item of project_purchase_items_add, within the ERP's limits. A link the ERP would refuse (not http or https) is left out. */
export function purchaseListItem(line: PurchaseListLine): Record<string, unknown> {
  const link = (line.attachment_url ?? "").trim();
  return {
    line_ref: line.line_ref,
    description: cut(line.description || line.part_no || line.item_code || "Item", 2000),
    quantity: line.qty,
    unit_price: line.unit_price,
    unit: cut(line.unit || "PCS", 20),
    ...optional("part_number", line.part_no || line.item_code, 150),
    ...optional("brand", line.brand, 120),
    ...optional("supplier", line.supplier_name, 200),
    ...optional("drawing_no", line.drawing_no, 100),
    ...optional("unit_name", line.unit_name, 150),
    ...optional("material", line.material, 120),
    ...optional("treatment", line.treatment, 120),
    ...(/^https?:\/\/\S+$/i.test(link) && link.length <= 2000 ? { attachment_url: link } : {}),
  };
}

/** Pieces of at most PURCHASE_LIST_MAX_ITEMS, in order. */
export function inPieces<T>(values: T[], size = PURCHASE_LIST_MAX_ITEMS): T[][] {
  const pieces: T[][] = [];
  for (let at = 0; at < values.length; at += size) pieces.push(values.slice(at, at + size));
  return pieces;
}

/** The project_purchase_items_add calls for these lines: the project, and at most 200 items a call. */
export function purchaseListAddCalls(projectNo: string, lines: PurchaseListLine[]): Record<string, unknown>[] {
  return inPieces(lines).map((piece) => ({ project_no: projectNo, items: piece.map(purchaseListItem) }));
}

export type RequestListOrder = { prNo: string | null; poNo: string | null; quantity: number | null; supplierName: string | null; url: string | null };
/** What the ERP did with one line. `group` is the external_ref of the ERP PR the line went on; none for a line in the Purchase list. */
export type RequestListItem = {
  lineRef: string;
  itemId: number | null;
  status: RequestListLineStatus;
  statusLabel: string;
  orders: RequestListOrder[];
  cancelledReason: string | null;
  url: string | null;
  group?: string | null;
};

const text = (value: unknown, max: number): string | null => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);
const count = (value: unknown): number | null => {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};
const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/**
 * A project_purchase_items_list answer (and the list that comes with project_purchase_items_add), keyed by line_ref:
 *   items[]          still waiting for Purchasing (PENDING);
 *   ordered_lines[]  the lines of the project's open PRs and POs. A line split over several keeps its line_ref on each piece.
 * Lines without a line_ref (added in the ERP itself) are not ours and are left out.
 */
export function readPurchaseList(data: unknown): PurchaseList {
  const body = record(data);
  const projectUrl = text(record(body.project).url, 500);
  const byRef = new Map<string, RequestListItem>();
  for (const raw of Array.isArray(body.items) ? body.items : []) {
    const item = record(raw);
    const lineRef = text(item.line_ref, 120);
    if (!lineRef) continue;
    byRef.set(lineRef, { lineRef, itemId: count(item.item_id), status: "WAITING", statusLabel: text(item.status, 100) ?? "PENDING", orders: [], cancelledReason: null, url: projectUrl });
  }
  for (const raw of Array.isArray(body.ordered_lines) ? body.ordered_lines : []) {
    const line = record(raw);
    const lineRef = text(line.line_ref, 120);
    const docNo = text(line.doc_no, 50);
    if (!lineRef || !docNo) continue;
    const isPo = String(line.source ?? "").toLowerCase() === "po";
    const entry = byRef.get(lineRef) ?? { lineRef, itemId: count(line.item_id), status: "IN_PR" as RequestListLineStatus, statusLabel: "", orders: [], cancelledReason: null, url: projectUrl };
    entry.orders.push({ prNo: isPo ? null : docNo, poNo: isPo ? docNo : null, quantity: count(line.quantity), supplierName: text(line.supplier, 300), url: null });
    // Any piece on a PO makes the line ordered; on PRs only, it is with Purchasing.
    entry.status = entry.orders.some((order) => order.poNo) ? "ORDERED" : "IN_PR";
    entry.statusLabel = text(line.status, 100) ?? entry.status;
    byRef.set(lineRef, entry);
  }
  return { byRef, projectUrl };
}

const GONE_FROM_LIST = "No longer in the project's Purchase list in the ERP: deleted there, merged into another line, or its PO cancelled.";

export type PurchaseList = { byRef: Map<string, RequestListItem>; projectUrl: string | null };

/**
 * A Purchase list line as the ERP last answered for it. Missing from both lists, a line the ERP once had (`known`) reads as
 * cancelled, with why that may be; one it never confirmed (just added, or put there by an uploaded sheet) still waits.
 */
export function purchaseListOutcome(lineRef: string, list: PurchaseList, known: boolean, itemId: number | null = null): RequestListItem {
  const found = list.byRef.get(lineRef);
  if (found) return found;
  if (!known)
    return { lineRef, itemId, status: "WAITING", statusLabel: itemId === null ? "Not in the Purchase list yet" : "PENDING", orders: [], cancelledReason: null, url: list.projectUrl, group: null };
  return { lineRef, itemId: null, status: "CANCELLED", statusLabel: "Not in the Purchase list", orders: [], cancelledReason: GONE_FROM_LIST, url: list.projectUrl, group: null };
}

/** The ERP's item id for each line project_purchase_items_add took (results[]: item_id, line_ref, created). */
export function readPurchaseListAdded(data: unknown): Map<string, number | null> {
  const added = new Map<string, number | null>();
  const results = record(data).results;
  for (const raw of Array.isArray(results) ? results : []) {
    const row = record(raw);
    const lineRef = text(row.line_ref, 120);
    if (lineRef) added.set(lineRef, count(row.item_id));
  }
  return added;
}

/** A line on the ERP PR of its supplier, as that PR stands: with Purchasing, ordered (its PO), or closed. No PR: the ERP deleted it. */
export function lineOnErpPr(lineRef: string, group: string, supplierName: string | null, request: ErpRequest | null): RequestListItem {
  if (!request) return { lineRef, itemId: null, status: "CANCELLED", statusLabel: "Deleted in the ERP", orders: [], cancelledReason: "The ERP has deleted the PR of this supplier.", url: null, group };
  const order = { prNo: request.pr_no, poNo: request.status === "CONVERTED" ? request.po_no : null, quantity: null, supplierName, url: request.url };
  const closed = request.status === "REJECTED" || request.status === "CANCELLED";
  return {
    lineRef,
    itemId: null,
    status: request.status === "CONVERTED" ? "ORDERED" : closed ? "CANCELLED" : "IN_PR",
    statusLabel: (request.status_label || request.status).slice(0, 100),
    orders: [order],
    cancelledReason: closed ? (request.rejection_reason ?? request.status_label ?? null) : null,
    url: request.url,
    group,
  };
}

export type PurchaseListRemoval = { lineRef: string | null; itemId: number | null; result: string; prNo: string | null };
/** What project_purchase_items_delete did with each line: deleted, in_pr (on an open PR, so it stays), or not_found. */
export function readPurchaseListRemoval(data: unknown): PurchaseListRemoval[] {
  const results = record(data).results;
  if (!Array.isArray(results)) return [];
  return results.map((raw) => {
    const row = record(raw);
    return { lineRef: text(row.line_ref, 120), itemId: count(row.item_id), result: text(row.result, 30) ?? "", prNo: text(row.pr_no, 50) };
  });
}

/** Every line has a PO or was cancelled, and at least one was ordered: nothing is left for Purchasing to do. */
export const isFullyOrdered = (items: Pick<RequestListItem, "status">[]): boolean =>
  items.length > 0 && items.every((item) => item.status === "ORDERED" || item.status === "CANCELLED") && items.some((item) => item.status === "ORDERED");

/** Our request status once the ERP has answered for its lines: ordered when fully ordered, closed when every line was cancelled, else still approved. */
export function requestStatusFor(items: Pick<RequestListItem, "status">[], current: string): string {
  if (isFullyOrdered(items)) return "Converted to PO";
  if (items.length > 0 && items.every((item) => item.status === "CANCELLED")) return "Rejected";
  return current;
}

/** Nothing more will change for these lines, so the request is not read again. */
export const isFinalRequestList = (items: Pick<RequestListItem, "status">[]): boolean => items.length > 0 && items.every((item) => item.status === "ORDERED" || item.status === "CANCELLED");

/** The request's line in the list of requests, at most 50 characters: "2 PR · 5 in list · 3/7 ordered". The screens read "n/m ordered" from it. */
export function requestListLabel(items: Pick<RequestListItem, "status" | "group">[]): string {
  if (!items.length) return "Request List";
  const groups = new Set(items.flatMap((item) => (item.group ? [item.group] : []))).size;
  const listed = items.filter((item) => !item.group).length;
  const ordered = items.filter((item) => item.status === "ORDERED").length;
  return [groups ? `${groups} PR` : "", listed ? `${listed} in list` : "", `${ordered}/${items.length} ordered`].filter(Boolean).join(" · ").slice(0, 50);
}
