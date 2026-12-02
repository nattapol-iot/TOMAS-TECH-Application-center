"use client";
import { lazy, Suspense } from "react";
import type { BootstrapData, ModuleTemplateDetail, ModuleTemplateInput } from "../api-client";
import { COST_CATEGORIES, PRICE_SOURCES, UNITS } from "./CostItemFields";

export const TEMPLATE_CATEGORIES = COST_CATEGORIES;

/* The template form is on @tomas-tc/ui (owner follow-up 2026-11-28, tomas-ui/ModuleTemplateDialog.tsx) and loads with it. */
const ModuleTemplateDialog = lazy(() => import("../tomas-ui/ModuleTemplateDialog").then((module) => ({ default: module.ModuleTemplateDialog })));

/** Create, copy or edit a template: the kit form; the caller sends the request it returns. */
export function ModuleTemplateEditor(props: {
  template?: ModuleTemplateDetail;
  duplicate?: boolean;
  suppliers: BootstrapData["suppliers"];
  canPublish?: boolean;
  onClose: () => void;
  onSave: (input: ModuleTemplateInput) => Promise<void>;
}) {
  return (
    <Suspense fallback={null}>
      <ModuleTemplateDialog {...props} categories={COST_CATEGORIES} units={UNITS} priceSources={PRICE_SOURCES} />
    </Suspense>
  );
}
