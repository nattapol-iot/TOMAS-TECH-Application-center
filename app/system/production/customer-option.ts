/*
 * Customer picker entries, shared by the CRM forms and the Inquiry form. No imports at run time, so the screens and the
 * source-loading tests can pull it in alone (crm-records.ts re-exports it).
 */
import type { BootstrapData } from "../api-client";

type Customer = BootstrapData["customers"][number];

/** A picker entry: the name, a second line that tells look-alikes apart, and words it is also found by. badge: a short
 * tag drawn before the second line, such as "ERP" on a customer linked to the Pegasus ERP. */
export type CrmOption = { value: string; label: string; detail?: string; keywords?: string; badge?: string };

/**
 * A customer is found by its Thai, English and Japanese names, its short name, its code and its ERP code (CRM-12). A
 * customer linked to the Pegasus ERP carries an "ERP" badge and shows its ERP code on the second line instead of the
 * app's own code (owner 2026-12-11); an app-only customer shows the app code. The site follows, so two companies with one
 * name read apart.
 */
export const customerOption = (customer: Customer): CrmOption => ({
  value: String(customer.id),
  label: customer.name,
  detail: [customer.erpCode || customer.code, customer.site].filter(Boolean).join(" · "),
  keywords: [customer.nameTh, customer.nameEn, customer.nameJa, customer.shortName, customer.code, customer.erpCode].filter(Boolean).join(" "),
  ...(customer.erpCode ? { badge: "ERP" } : {}),
});

/** ERP customers first, then the app-only ones, each by name: the ERP register is the one to pick from. */
export const erpCustomersFirst = (a: Customer, b: Customer) => Number(!a.erpCode) - Number(!b.erpCode) || a.name.localeCompare(b.name);
