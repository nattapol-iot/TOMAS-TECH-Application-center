import assert from "node:assert/strict";
import test from "node:test";
import type { ErpGateway } from "../src/erp-purchasing.js";
import { listProjectQuotationLines, PROJECT_QUOTATION_LINES_TOOL, quotationLinkProblem } from "../src/erp-pr-quotations.js";

const gatewayAnswering = (data: unknown) =>
  ({
    call: async (_subject: string, tool: string, args: Record<string, unknown>) => {
      assert.equal(tool, PROJECT_QUOTATION_LINES_TOOL);
      assert.deepEqual(args, { project_no: "PJ240043" });
      return { ok: true, data };
    },
  }) as unknown as ErpGateway;

test("a QT line comes with what the PR sheet previews: quantity, unit and quoted cost, never the customer's price", async () => {
  const result = await listProjectQuotationLines(
    gatewayAnswering({
      quotation_lines: [
        {
          quot_line_id: 68557,
          quotation_id: 1234,
          quotation_no: "QT-2024-0043",
          line_no: "1.1",
          category: "Hardware",
          item_description: "Industrial PC",
          quantity: 2,
          unit: "SET",
          ext_price: 150000,
          quoted_cost: 98000,
        },
        { quot_line_id: 68558, quotation_no: "QT-2024-0043", line_no: "1.2" },
      ],
    }),
    "subject",
    "PJ240043",
  );
  assert.deepEqual(result, {
    ok: true,
    data: [
      { id: 68557, quotationNumber: "QT-2024-0043", lineNumber: "1.1", category: "Hardware", description: "Industrial PC", quantity: 2, unit: "SET", quotedCost: 98000 },
      { id: 68558, quotationNumber: "QT-2024-0043", lineNumber: "1.2", category: "", description: "", quantity: null, unit: "", quotedCost: null },
    ],
  });
  assert.ok(!JSON.stringify(result).includes("150000"), "the customer's price stays out of the app");
});

test("with QTs on the project every line names current ones, unless it says no QT yet where that is allowed", () => {
  const qt = [{ id: 10 }, { id: 11 }];
  const lines = [{ quotationLineIds: [10] }, { quotationLineIds: [], noQuotation: true }, { quotationLineIds: [99] }, {}];
  // A request sent as one ERP PR (or as the Excel sheet) cannot carry a line without a QT link.
  assert.deepEqual(quotationLinkProblem(lines, qt)?.lines, [2, 3, 4]);
  // A request sent by supplier can: the line goes to the Purchase list.
  assert.deepEqual(quotationLinkProblem(lines, qt, true)?.lines, [3, 4]);
  assert.equal(quotationLinkProblem([{ quotationLineIds: [11] }, { noQuotation: true }], qt, true), null);
  // A project with no QT needs no link at all.
  assert.equal(quotationLinkProblem(lines, [], false), null);
});
