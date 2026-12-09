import type { FastifyInstance } from "fastify";
import sql from "mssql";
import type { Database } from "../db.js";
import { clampedInteger, optionalPositiveLong, optionalText } from "../http.js";
import type { CurrentUserService } from "../users.js";

type PriceHistoryRow = {
  id: number | string;
  source_key: string;
  project_number: string;
  project_name: string;
  customer_name: string;
  line_number: number;
  category_code: string;
  category: string;
  module: string;
  item_code: string;
  description: string;
  brand: string;
  supplier_id: number | string | null;
  supplier_name: string;
  quantity: number | string;
  unit: string;
  quote_unit_price: number | string;
  actual_unit_cost: number | string;
  actual_line_cost: number | string;
  lead_time_days: number;
  quotation_number: string;
  quotation_date: Date | string | null;
  purchase_order_number: string;
  purchase_order_status: string;
  remark: string;
  source_workbook: string;
  source_quotation_file: string | null;
  import_batch: string;
  imported_at: Date | string;
  total_count: number | string;
};

type WaitingPriceRow = {
  id: number | string;
  estimate_id: number | string;
  estimate_no: string;
  estimate_status: string;
  project_name: string;
  customer_name: string;
  item_code: string;
  description: string;
  brand: string;
  model: string;
  supplier_id: number | string | null;
  supplier_name: string | null;
  qty: number | string;
  unit: string;
  unit_cost: number | string;
  line_total: number | string;
  price_source: string;
  reference_no: string | null;
  price_date: Date | string | null;
  owner_name: string;
  status: string;
};

/* Estimate lines for the pricing screens, read in one query (owner 2026-12-09: the pages hung). The screens used to open
   the full cost workspace of every estimate, five at a time. Only current-revision lines of live estimates count, as in
   the workspace. Any estimate.read holder may open every estimate's workspace, so the same permission covers these lists.
   - waiting: lines with a supplier and a missing, undated or old price. The 179-day cut is one day wider than the page's
     "older than 180 days" so a time-zone edge never drops a line; the page applies the exact rule.
   - priced: lines with a price, for the Price Library. */
async function readEstimatePriceLines(database: Database, kind: "waiting" | "priced") {
  const filter =
    kind === "waiting" ? "ci.supplier_id IS NOT NULL AND (ci.unit_cost <= 0 OR ci.price_date IS NULL OR ci.price_date < DATEADD(day, -179, CONVERT(date, SYSUTCDATETIME())))" : "ci.unit_cost > 0";
  const result = await database.query<WaitingPriceRow>(`
    SELECT ci.id, ci.estimate_id, e.estimate_no, e.status AS estimate_status, e.project_name, c.name AS customer_name,
           ci.item_code, ci.description, ci.brand, ci.model, ci.supplier_id, s.name AS supplier_name, ci.qty, ci.unit,
           ci.unit_cost, ci.line_total, ci.price_source, ci.reference_no, ci.price_date, owner_user.name AS owner_name, ci.status
    FROM dbo.cost_items ci
    INNER JOIN dbo.estimates e ON e.id = ci.estimate_id AND e.revision = ci.revision
    INNER JOIN dbo.customers c ON c.id = e.customer_id
    INNER JOIN dbo.users owner_user ON owner_user.id = ci.owner_id
    LEFT JOIN dbo.suppliers s ON s.id = ci.supplier_id
    WHERE ci.deleted_at IS NULL AND e.deleted_at IS NULL AND e.archived_at IS NULL AND ${filter}
    ORDER BY e.updated_at DESC, e.id DESC, ci.category_code, ci.sort_order, ci.id;

    SELECT COUNT(*) AS estimate_count FROM dbo.estimates e WHERE e.deleted_at IS NULL AND e.archived_at IS NULL;
  `);
  const sets = result.recordsets as unknown as [WaitingPriceRow[], Array<{ estimate_count: number | string }>];
  return {
    estimateCount: Number(sets[1]?.[0]?.estimate_count ?? 0),
    items: (sets[0] ?? []).map((row) => ({
      id: Number(row.id),
      estimateId: Number(row.estimate_id),
      estimateNo: row.estimate_no,
      estimateStatus: row.estimate_status,
      projectName: row.project_name,
      customerName: row.customer_name,
      itemCode: row.item_code,
      description: row.description,
      brand: row.brand,
      model: row.model,
      supplierId: row.supplier_id === null ? null : Number(row.supplier_id),
      supplierName: row.supplier_name,
      quantity: Number(row.qty),
      unit: row.unit,
      unitCost: Number(row.unit_cost),
      lineTotal: Number(row.line_total),
      priceSource: row.price_source,
      referenceNumber: row.reference_no,
      priceDate: row.price_date === null ? null : typeof row.price_date === "string" ? row.price_date.slice(0, 10) : row.price_date.toISOString().slice(0, 10),
      ownerName: row.owner_name,
      lineStatus: row.status,
    })),
  };
}

export function registerPricingRoutes(app: FastifyInstance, database: Database, users: CurrentUserService): void {
  app.get("/api/v1/pricing/waiting-supplier-prices", async (request) => {
    await users.demandPermission(request, "estimate.read");
    return readEstimatePriceLines(database, "waiting");
  });

  app.get("/api/v1/pricing/estimate-prices", async (request) => {
    await users.demandPermission(request, "estimate.read");
    return readEstimatePriceLines(database, "priced");
  });

  app.get("/api/v1/pricing/history", async (request) => {
    await users.demandPermission(request, "estimate.read");
    const query = request.query as Record<string, unknown>;
    const search = optionalText(query.search, 200, "Search") ?? "";
    const page = clampedInteger(query.page, 1, 1, Number.MAX_SAFE_INTEGER);
    const pageSize = clampedInteger(query.pageSize, 50, 1, 200);
    const supplierId = optionalPositiveLong(query.supplierId, "Supplier id");
    const result = await database.query<PriceHistoryRow>(
      `
      SELECT
        h.id, h.source_key, h.project_number, h.project_name, h.customer_name, h.line_number,
        h.category_code, h.category, h.module, h.item_code, h.description, h.brand,
        h.supplier_id, h.supplier_name, h.quantity, h.unit, h.quote_unit_price,
        h.actual_unit_cost, h.actual_line_cost, h.lead_time_days, h.quotation_number,
        h.quotation_date, h.purchase_order_number, h.purchase_order_status, h.remark,
        h.source_workbook, h.source_quotation_file, h.import_batch, h.imported_at,
        COUNT_BIG(*) OVER() AS total_count
      FROM dbo.supplier_price_history h
      WHERE (@supplier_id IS NULL OR h.supplier_id = @supplier_id)
        AND (@search = N'' OR h.item_code LIKE N'%' + @search + N'%'
             OR h.description LIKE N'%' + @search + N'%'
             OR h.brand LIKE N'%' + @search + N'%'
             OR h.supplier_name LIKE N'%' + @search + N'%'
             OR h.quotation_number LIKE N'%' + @search + N'%'
             OR h.purchase_order_number LIKE N'%' + @search + N'%'
             OR h.project_number LIKE N'%' + @search + N'%')
      ORDER BY COALESCE(h.quotation_date, CONVERT(date, h.imported_at)) DESC, h.id DESC
      OFFSET @offset ROWS FETCH NEXT @page_size ROWS ONLY;
    `,
      (sqlRequest) => {
        sqlRequest.input("supplier_id", sql.BigInt, supplierId);
        sqlRequest.input("search", sql.NVarChar(200), search);
        sqlRequest.input("offset", sql.Int, (page - 1) * pageSize);
        sqlRequest.input("page_size", sql.Int, pageSize);
      },
    );
    const rows = result.recordset;
    return {
      items: rows.map((row) => ({
        id: Number(row.id),
        sourceKey: row.source_key,
        projectNumber: row.project_number,
        projectName: row.project_name,
        customerName: row.customer_name,
        lineNumber: row.line_number,
        categoryCode: row.category_code,
        category: row.category,
        module: row.module,
        itemCode: row.item_code,
        description: row.description,
        brand: row.brand,
        supplierId: row.supplier_id === null ? null : Number(row.supplier_id),
        supplierName: row.supplier_name,
        quantity: Number(row.quantity),
        unit: row.unit,
        quoteUnitPrice: Number(row.quote_unit_price),
        actualUnitCost: Number(row.actual_unit_cost),
        actualLineCost: Number(row.actual_line_cost),
        leadTimeDays: row.lead_time_days,
        quotationNumber: row.quotation_number,
        quotationDate: row.quotation_date === null ? null : typeof row.quotation_date === "string" ? row.quotation_date.slice(0, 10) : row.quotation_date.toISOString().slice(0, 10),
        purchaseOrderNumber: row.purchase_order_number,
        purchaseOrderStatus: row.purchase_order_status,
        remark: row.remark,
        sourceWorkbook: row.source_workbook,
        sourceQuotationFile: row.source_quotation_file,
        importBatch: row.import_batch,
        importedAt: row.imported_at,
      })),
      page,
      pageSize,
      total: Number(rows[0]?.total_count ?? 0),
    };
  });
}
