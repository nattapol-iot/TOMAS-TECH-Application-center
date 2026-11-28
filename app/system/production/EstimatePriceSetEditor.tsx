"use client";
import { lazy, Suspense } from "react";
import { apiRequest, type BootstrapData, type EstimateCostItem, type EstimateCostWorkspace } from "../api-client";
import type { PriceSetValues } from "../tomas-ui/EstimatePriceSetDialog";

/* The set price form is on @tomas-tc/ui (UX audit 2026-11-28) and loads with the dialog, not with the Estimate screen. */
const EstimatePriceSetDialog = lazy(() => import("../tomas-ui/EstimatePriceSetDialog").then((module) => ({ default: module.EstimatePriceSetDialog })));

/*
 * Set price: the form (tomas-ui/EstimatePriceSetDialog.tsx) checks that the supplier and quotation reference are filled
 * and, when the chosen items come from more than one supplier or quotation, that the person confirmed the set's supplier
 * and reference. This file sends the save. The request is the one the API has always taken, plus confirmSourceChange,
 * which the API requires for items from more than one source (routes/estimate-price-sets.ts).
 */
export function EstimatePriceSetEditor({
  workspace,
  bootstrap,
  members,
  header,
  onClose,
  onSaved,
}: {
  workspace: EstimateCostWorkspace;
  bootstrap: BootstrapData;
  members: EstimateCostItem[];
  header?: EstimateCostItem;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const save = async (values: PriceSetValues) => {
    await apiRequest(`/api/v1/estimates/${workspace.header.id}/price-sets`, {
      method: "POST",
      body: JSON.stringify({
        estimateRowVersion: workspace.header.rowVersion,
        setKey: header?.priceSetKey,
        lineIds: members.map((line) => line.id),
        components: values.components,
        newItems: values.newItems,
        name: values.name,
        quantity: values.quantity,
        unitCost: values.unitCost,
        supplierId: values.supplierId,
        referenceNumber: values.referenceNumber,
        confirmSourceChange: values.confirmSourceChange,
      }),
    });
    await onSaved();
    onClose();
  };
  return (
    <Suspense fallback={null}>
      <EstimatePriceSetDialog members={members} header={header} suppliers={bootstrap.suppliers} onSave={save} onClose={onClose} />
    </Suspense>
  );
}
