/*
 * The Estimating screens in one look: the Pegasus ERP presentation. It arrived as "V2" beside the old screen on
 * 2026-11-19; on 2026-11-27 the owner retired the old screen and the V1 / V2 switch ("ยกเลิก V1 ออกและไม่มี V1,V2"), so
 * nothing here reads or stores a look any more. An old tomas-tech-estimate-look:<userId> value left in a browser is
 * simply never read.
 */

/** The menu screens of the Estimating group, each wrapped in the Pegasus look by EstimateLookScope. */
export const ESTIMATE_LOOK_VIEWS = ["estimates", "price", "quotations", "missing", "module-templates", "labor-packages"] as const;

export type EstimateHeaderAction = "approve" | "submit" | "export-erp" | "create-revision" | "request-revision";

/**
 * The workspace header shows one filled button: the step that moves the estimate forward now. Every other step goes
 * into More actions. Approve and Submit come first because the how-to guides point at them (estimate.approve,
 * estimate.submit).
 */
export function estimatePrimaryAction(can: { approve: boolean; submit: boolean; exportErp: boolean; createRevision: boolean; requestRevision: boolean }): EstimateHeaderAction | null {
  if (can.approve) return "approve";
  if (can.submit) return "submit";
  if (can.exportErp) return "export-erp";
  if (can.createRevision) return "create-revision";
  if (can.requestRevision) return "request-revision";
  return null;
}

export type EstimateStatusCount = { status: string; count: number; total: number };

/**
 * The summary bar's cell for one status: how many estimates and their cost, over every filter but the status. A cell
 * counts exactly what pressing it lists (the API filters on the status as stored), so Locked shows under All only.
 */
export function estimateStatusCell(counts: readonly EstimateStatusCount[], status: string): { count: number; total: number } {
  const rows = status === "All status" ? counts : counts.filter((row) => row.status === status);
  return rows.reduce((sum, row) => ({ count: sum.count + row.count, total: sum.total + row.total }), { count: 0, total: 0 });
}
