import type { ErpGateway, ErpResult } from "./erp-purchasing.js";

export const PROJECT_QUOTATION_LINES_TOOL = "purchasing_project_quotation_lines_list";

/**
 * A line of the project's customer quotations, with what the PR sheet shows to choose and preview it. The quoted cost is the internal
 * cost the QT line was priced on; the customer's price (`ext_price`) is never read, as the app shows no selling figures.
 */
export type ProjectQuotationLine = {
  id: number;
  quotationNumber: string;
  lineNumber: string;
  category: string;
  description: string;
  quantity: number | null;
  unit: string;
  quotedCost: number | null;
};

export const validQuotationLineId = (id: unknown): id is number => typeof id === "number" && Number.isSafeInteger(id) && id > 0;

export function readStoredQuotationLineIds(value: unknown): number[] {
  if (typeof value !== "string") return [];
  const parsed: unknown = JSON.parse(value);
  return Array.isArray(parsed) ? parsed.filter(validQuotationLineId) : [];
}

export async function listProjectQuotationLines(gateway: ErpGateway, subject: string, projectNo: string): Promise<ErpResult<ProjectQuotationLine[]>> {
  const result = await gateway.call<{ quotation_lines?: unknown }>(subject, PROJECT_QUOTATION_LINES_TOOL, { project_no: projectNo });
  if (!result.ok) return result;
  const rows = result.data?.quotation_lines;
  // Only an explicit empty list permits sending without links. An incomplete answer is a lookup failure.
  const invalid = { ok: false as const, kind: "unavailable" as const, message: "The ERP did not return a valid quotation line list. Try again." };
  if (!Array.isArray(rows)) return invalid;
  const lines: ProjectQuotationLine[] = [];
  for (const row of rows) {
    if (!validQuotationLineId(row?.quot_line_id) || typeof row.quotation_no !== "string" || typeof row.line_no !== "string") return invalid;
    lines.push({
      id: row.quot_line_id,
      quotationNumber: row.quotation_no,
      lineNumber: row.line_no,
      category: typeof row.category === "string" ? row.category : "",
      description: typeof row.item_description === "string" ? row.item_description : "",
      quantity: finiteOrNull(row.quantity),
      unit: typeof row.unit === "string" ? row.unit : "",
      quotedCost: finiteOrNull(row.quoted_cost),
    });
  }
  return { ok: true, data: lines };
}

const finiteOrNull = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/**
 * Lines the ERP would refuse: with QT lines on the project, each line must name current ones. `allowNone`: a line marked "no QT yet"
 * passes too, for it goes to the project's Purchase list, which takes no QT link (requests sent by supplier only).
 */
export function quotationLinkProblem(
  lines: { quotationLineIds?: number[]; noQuotation?: boolean }[],
  quotationLines: { id: number }[],
  allowNone = false,
): { lines: number[]; message: string } | null {
  if (!quotationLines.length) return null;
  const allowed = new Set(quotationLines.map((line) => line.id));
  const linked = (line: { quotationLineIds?: number[]; noQuotation?: boolean }) =>
    allowNone && line.noQuotation ? true : Boolean(line.quotationLineIds?.length) && !line.quotationLineIds!.some((id) => !allowed.has(id));
  const bad = lines.flatMap((line, index) => (linked(line) ? [] : [index + 1]));
  return bad.length ? { lines: bad, message: `Select current quotation lines for PR lines: ${bad.map((line) => `#${line}`).join(", ")}.` } : null;
}
