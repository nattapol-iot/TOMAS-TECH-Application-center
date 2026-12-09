"use client";

import { Tabs } from "../ui";

/*
 * The tabs of the merged estimating screens (owner 2026-12-09): Price Library with its quotations and the prices still
 * to chase, and Templates & labor with module templates, labour packages and engineering rates. Each tab is a view of
 * its own, so links, menu-access settings and guide steps keep working; the shell passes the ones the person may open.
 */
const HUB_TABS = [
  { id: "price", label: "Price Library" },
  { id: "quotations", label: "Supplier Quotation" },
  { id: "missing", label: "Waiting Supplier Price" },
  { id: "module-templates", label: "Module Templates" },
  { id: "labor-packages", label: "Labor Packages" },
  { id: "rates", label: "Engineering rates" },
];

export function HubTabs<T extends string>({ views, active, onChange }: { views: readonly T[]; active: T; onChange: (view: T) => void }) {
  const shown = HUB_TABS.filter((tab) => views.includes(tab.id as T)) as { id: T; label: string }[];
  if (shown.length < 2) return null;
  return (
    <div className="hub-tabs" data-guide="hub.tabs" style={{ marginBottom: 14 }}>
      <Tabs link={null} tabs={shown} active={active} onChange={onChange} />
    </div>
  );
}
