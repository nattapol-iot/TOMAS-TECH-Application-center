/*
 * The general table import (Excel / CSV / TSV) of the Estimate materials tab, row by row (UX audit 2026-11-28, P1 import).
 *
 * Every data row of the sheet keeps its sheet row number. A row is either ready, with the cost line it will become, or
 * not importable, with each field that stopped it, the value read and why. Nothing is dropped quietly: the preview lists
 * every row, and importing only the ready rows of a mixed file needs its own confirmation. The checks are the ones the
 * API applies to a cost line (routes/estimate-cost-write.ts parseCostInput): a whole quantity of 1 or more, a unit cost
 * from 0 with up to 4 decimals, a line total inside the ledger's range and a price source from the allowed list. Header
 * names and the defaults of the established template are unchanged.
 */
import type { SpreadsheetRow } from "./import-spreadsheet";

export type FlatImportField =
  | "category"
  | "module"
  | "itemCode"
  | "description"
  | "subcategory"
  | "brand"
  | "model"
  | "specification"
  | "supplier"
  | "quantity"
  | "unit"
  | "unitCost"
  | "lineTotal"
  | "priceSource"
  | "referenceNumber"
  | "priceDate"
  | "remark";

export type FlatImportReason =
  | "required"
  | "notNumber"
  | "wholeNumber"
  | "atLeastOne"
  | "negative"
  | "tooLarge"
  | "decimals"
  | "totalTooLarge"
  | "unknownCategory"
  | "categoryNotAllowed"
  | "unknownPriceSource"
  | "tooLong"
  | "supplierNotFound"
  | "dateUnreadable";

export type FlatImportProblem = { field: FlatImportField; value: string; reason: FlatImportReason; severity: "error" | "warning" };

export type FlatImportSeed = {
  categoryCode: string;
  category: string;
  subcategory: string;
  module: string;
  itemCode: string;
  description: string;
  brand: string;
  model: string;
  specification: string;
  supplierId?: number;
  quantity: number;
  unit: string;
  unitCost: number;
  priceSource: string;
  referenceNumber: string;
  referenceProject: string;
  priceDate: string;
  remark: string;
  ownerId: number;
};

/** label: the code and description as the sheet has them, so a row that is not imported can still be recognised. */
export type FlatImportRow = { rowNumber: number; label: string; seed: FlatImportSeed | null; problems: FlatImportProblem[] };

export type FlatImportContext = {
  categories: ReadonlyArray<readonly [string, string]>;
  /** Category codes this person may add to (section permissions); a row for another category is not importable. */
  allowedCodes: readonly string[];
  suppliers: ReadonlyArray<{ id: number; code: string; name: string }>;
  priceSources: readonly string[];
  referenceProject: string;
  ownerId: number;
  today: string;
};

/** The largest line total the estimate ledger stores (decimal(19,4)), as the API checks it. */
export const FLAT_IMPORT_MAX_LINE_TOTAL = 999_999_999_999_999;

const normalizedHeader = (value: string) => value.toLocaleLowerCase().replace(/[^a-z0-9ก-๙]+/g, "");
/* The established header aliases of the general import (EstimateScreens ImportCostItemsModal before 2026-11-28). */
const ALIASES = {
  category: ["categorycode", "category", "discipline", "หมวด", "หมวดหมู่"],
  supplier: ["supplier", "suppliername", "vendor", "ผู้ขาย"],
  description: ["description", "itemdescription", "name", "รายละเอียด", "รายการ"],
  itemCode: ["itemcode", "partno", "partnumber", "modelno", "รหัส", "รหัสสินค้า"],
  quantity: ["qty", "quantity", "จำนวน"],
  unitCost: ["unitcost", "price", "unitprice", "ราคา", "ราคาต่อหน่วย"],
  priceDate: ["pricedate", "date", "วันที่ราคา"],
  subcategory: ["subcategory", "subcategoryname", "หมวดย่อย"],
  module: ["module", "mainmodule", "workpackage", "โมดูล"],
  brand: ["brand", "ยี่ห้อ"],
  model: ["model", "รุ่น"],
  specification: ["specification", "spec", "ขนาด", "สเปค"],
  unit: ["unit", "uom", "หน่วย"],
  priceSource: ["pricesource", "source", "แหล่งราคา"],
  referenceNumber: ["referencenumber", "reference", "quotationno", "quoteno", "เลขที่ใบเสนอราคา"],
  remark: ["remark", "note", "หมายเหตุ"],
} as const;
const LIMITS: Partial<Record<FlatImportField, number>> = {
  itemCode: 100,
  description: 500,
  subcategory: 100,
  module: 200,
  brand: 100,
  model: 200,
  unit: 50,
  referenceNumber: 200,
  specification: 20_000,
  remark: 20_000,
};

const cell = (row: SpreadsheetRow, aliases: readonly string[]): string | number => {
  const match = Object.entries(row).find(([key]) => aliases.includes(normalizedHeader(key)));
  return match?.[1] ?? "";
};
const textCell = (row: SpreadsheetRow, aliases: readonly string[]) => String(cell(row, aliases)).trim();

/**
 * A number as a sheet holds it: a real number, or text with thousands separators, spaces and a baht sign. Empty is
 * undefined; anything else that is not a plain number is null (never read as 0 or as its leading digits).
 */
export function sheetNumber(value: string | number): number | null | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const text = value.trim();
  if (!text) return undefined;
  const plain = text.replace(/thb|บาท|฿|,|\s/gi, "");
  return /^-?(\d+(\.\d*)?|\.\d+)$/.test(plain) ? Number(plain) : null;
}

const fourDecimals = (value: number) => Math.abs(value * 10000 - Math.round(value * 10000)) <= Math.max(1e-7, Number.EPSILON * Math.abs(value * 10000));

/** A sheet date: an Excel serial day, or text a browser reads as a date. Empty is undefined, unreadable null. */
export function sheetDate(value: string | number): string | null | undefined {
  if (typeof value === "number") return value > 1 ? new Date(Date.UTC(1899, 11, 30) + value * 86_400_000).toISOString().slice(0, 10) : null;
  const text = value.trim();
  if (!text) return undefined;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

/** Read one data row: the cost line it becomes, or what stops it. */
export function readFlatImportRow(rowNumber: number, row: SpreadsheetRow, context: FlatImportContext): FlatImportRow {
  const problems: FlatImportProblem[] = [];
  const fail = (field: FlatImportField, value: string | number, reason: FlatImportReason, severity: "error" | "warning" = "error") => problems.push({ field, value: String(value), reason, severity });

  const rawCategory = textCell(row, ALIASES.category);
  const category = rawCategory ? context.categories.find(([code, name]) => code === rawCategory.padStart(2, "0") || normalizedHeader(name) === normalizedHeader(rawCategory)) : context.categories[0];
  if (!category) fail("category", rawCategory, "unknownCategory");
  else if (!context.allowedCodes.includes(category[0])) fail("category", rawCategory || `${category[0]} ${category[1]}`, "categoryNotAllowed");

  const description = textCell(row, ALIASES.description);
  if (!description) fail("description", "", "required");

  const rawQuantity = cell(row, ALIASES.quantity);
  const quantity = sheetNumber(rawQuantity);
  if (quantity === undefined) fail("quantity", "", "required");
  else if (quantity === null) fail("quantity", rawQuantity, "notNumber");
  else if (quantity < 1) fail("quantity", rawQuantity, "atLeastOne");
  else if (!Number.isInteger(quantity)) fail("quantity", rawQuantity, "wholeNumber");
  else if (quantity > 1_000_000_000) fail("quantity", rawQuantity, "tooLarge");

  const rawUnitCost = cell(row, ALIASES.unitCost);
  const parsedCost = sheetNumber(rawUnitCost);
  // An empty price is a line waiting for its price, as before.
  const unitCost = parsedCost === undefined ? 0 : parsedCost;
  if (unitCost === null) fail("unitCost", rawUnitCost, "notNumber");
  else if (unitCost < 0) fail("unitCost", rawUnitCost, "negative");
  else if (unitCost >= 1_000_000_000) fail("unitCost", rawUnitCost, "tooLarge");
  else if (!fourDecimals(unitCost)) fail("unitCost", rawUnitCost, "decimals");
  if (typeof quantity === "number" && typeof unitCost === "number" && quantity >= 1 && unitCost >= 0 && quantity * unitCost > FLAT_IMPORT_MAX_LINE_TOTAL)
    fail("lineTotal", String(quantity * unitCost), "totalTooLarge");

  const supplierName = textCell(row, ALIASES.supplier);
  const supplier = supplierName ? context.suppliers.find((item) => [item.name, item.code].some((value) => normalizedHeader(value) === normalizedHeader(supplierName))) : undefined;
  if (supplierName && !supplier) fail("supplier", supplierName, "supplierNotFound", "warning");

  const referenceNumber = textCell(row, ALIASES.referenceNumber);
  const rawSource = textCell(row, ALIASES.priceSource);
  const knownSource = rawSource ? context.priceSources.find((source) => normalizedHeader(source) === normalizedHeader(rawSource)) : undefined;
  if (rawSource && !knownSource) fail("priceSource", rawSource, "unknownPriceSource");
  // Supplier Quotation only with its evidence (a supplier and a quotation reference); otherwise a manual estimate.
  const priceSource = knownSource ?? (supplier && referenceNumber ? "Supplier Quotation" : "Manual Estimate");

  const rawDate = cell(row, ALIASES.priceDate);
  const date = sheetDate(rawDate);
  if (date === null) fail("priceDate", rawDate, "dateUnreadable", "warning");

  const texts = {
    itemCode: textCell(row, ALIASES.itemCode),
    subcategory: textCell(row, ALIASES.subcategory),
    module: textCell(row, ALIASES.module),
    brand: textCell(row, ALIASES.brand),
    model: textCell(row, ALIASES.model),
    specification: textCell(row, ALIASES.specification),
    unit: textCell(row, ALIASES.unit),
    referenceNumber,
    remark: textCell(row, ALIASES.remark),
    description,
  };
  for (const [field, value] of Object.entries(texts) as [FlatImportField, string][]) {
    const limit = LIMITS[field];
    if (limit && value.length > limit) fail(field, `${value.slice(0, 40)}…`, "tooLong");
  }

  const label = [texts.itemCode, description].filter(Boolean).join(" · ");
  if (problems.some((problem) => problem.severity === "error") || !category || typeof quantity !== "number" || typeof unitCost !== "number") return { rowNumber, label, seed: null, problems };
  return {
    rowNumber,
    label,
    problems,
    seed: {
      categoryCode: category[0],
      category: category[1],
      subcategory: texts.subcategory,
      module: texts.module || category[1],
      // A row with no code keeps its sheet row in the code it gets, so it can be traced back.
      itemCode: texts.itemCode || `IMPORT-${String(rowNumber).padStart(4, "0")}`,
      description,
      brand: texts.brand,
      model: texts.model,
      specification: texts.specification,
      supplierId: supplier?.id,
      quantity,
      unit: texts.unit || "Pcs",
      unitCost,
      priceSource,
      referenceNumber,
      referenceProject: context.referenceProject,
      priceDate: date ?? context.today,
      remark: texts.remark,
      ownerId: context.ownerId,
    },
  };
}

export function readFlatImport(rows: ReadonlyArray<{ rowNumber: number; row: SpreadsheetRow }>, context: FlatImportContext): FlatImportRow[] {
  return rows.map(({ rowNumber, row }) => readFlatImportRow(rowNumber, row, context));
}

export type FlatImportSummary = { total: number; ready: number; blocked: number; warned: number; blockedRows: number[] };
export function summarizeFlatImport(rows: readonly FlatImportRow[]): FlatImportSummary {
  const blocked = rows.filter((row) => !row.seed);
  return {
    total: rows.length,
    ready: rows.length - blocked.length,
    blocked: blocked.length,
    warned: rows.filter((row) => row.seed && row.problems.length).length,
    blockedRows: blocked.map((row) => row.rowNumber),
  };
}

/** What the Import button may do: nothing to import, import all, or import the ready rows once that is confirmed. */
export function flatImportGate(summary: FlatImportSummary, partialConfirmed: boolean): "empty" | "none" | "all" | "confirm" | "partial" {
  if (!summary.total) return "empty";
  if (!summary.ready) return "none";
  if (!summary.blocked) return "all";
  return partialConfirmed ? "partial" : "confirm";
}

/** Field names and reasons in Thai, English and Japanese (the preview and the tests read the same table). */
export const FLAT_IMPORT_FIELD_TEXT: Record<FlatImportField, readonly [string, string, string]> = {
  category: ["หมวด", "Category", "カテゴリ"],
  module: ["โมดูล", "Module", "モジュール"],
  itemCode: ["รหัสสินค้า", "Item code", "品番"],
  description: ["รายละเอียด", "Description", "品名"],
  subcategory: ["หมวดย่อย", "Subcategory", "サブカテゴリ"],
  brand: ["ยี่ห้อ", "Brand", "ブランド"],
  model: ["รุ่น", "Model", "型式"],
  specification: ["สเปค", "Specification", "仕様"],
  supplier: ["ผู้ขาย", "Supplier", "仕入先"],
  quantity: ["จำนวน", "Quantity", "数量"],
  unit: ["หน่วย", "Unit", "単位"],
  unitCost: ["ราคาต่อหน่วย", "Unit cost", "単価"],
  lineTotal: ["ยอดรวมรายการ", "Line total", "明細合計"],
  priceSource: ["แหล่งราคา", "Price source", "価格元"],
  referenceNumber: ["เลขที่อ้างอิง", "Reference number", "参照番号"],
  priceDate: ["วันที่ราคา", "Price date", "価格日"],
  remark: ["หมายเหตุ", "Remark", "備考"],
};
export const FLAT_IMPORT_REASON_TEXT: Record<FlatImportReason, readonly [string, string, string]> = {
  required: ["ต้องกรอก", "is required", "必須です"],
  notNumber: ["ไม่ใช่ตัวเลข", "is not a number", "数値ではありません"],
  wholeNumber: ["ต้องเป็นจำนวนเต็ม", "must be a whole number", "整数にしてください"],
  atLeastOne: ["ต้องอย่างน้อย 1", "must be at least 1", "1以上にしてください"],
  negative: ["ติดลบไม่ได้", "cannot be negative", "負の値は使えません"],
  tooLarge: ["มากเกินขีดจำกัด", "is above the limit", "上限を超えています"],
  decimals: ["ทศนิยมเกิน 4 ตำแหน่ง", "has more than 4 decimals", "小数が4桁を超えています"],
  totalTooLarge: ["ยอดรวมเกินขีดจำกัดของ Estimate", "is above what an estimate can hold", "見積の上限を超えています"],
  unknownCategory: ["ไม่ตรงกับหมวด 01–10", "does not match a category 01–10", "カテゴリ01–10に該当しません"],
  categoryNotAllowed: ["บัญชีนี้เพิ่มในหมวดนี้ไม่ได้", "is not a category you can add to", "このカテゴリには追加できません"],
  unknownPriceSource: ["ไม่ใช่แหล่งราคาที่ระบบรับ", "is not an accepted price source", "使用できる価格元ではありません"],
  tooLong: ["ยาวเกินกำหนด", "is too long", "長すぎます"],
  supplierNotFound: ["ไม่พบในทะเบียนผู้ขาย จะนำเข้าโดยไม่ระบุผู้ขาย", "is not in the supplier register; the line is imported without a supplier", "仕入先登録にありません。仕入先なしで取り込みます"],
  dateUnreadable: ["อ่านวันที่ไม่ได้ จะใช้วันนี้", "could not be read as a date; today is used", "日付として読めません。本日を使います"],
};
