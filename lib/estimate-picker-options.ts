/* Options for the searchable pickers of Estimate Cost (app/system/production/SearchSelect.tsx): the estimate list's
   customer filter, and the supplier of a set price and of a travel expense. SearchSelect matches what is typed against
   an option's label, detail and searchText, so every name and code a record carries goes into one of them. A chosen id
   the register no longer lists (an inactive supplier, a customer closed by the ERP sync) stays as the first option, so
   opening a filter or a dialog shows it and never drops it. No React — tested in node. */

export type EstimatePickerOption = { value: string; label: string; detail?: string; searchText?: string };

export type PickerCustomerLike = {
  id: number;
  code: string;
  name: string;
  nameTh?: string;
  nameEn?: string;
  nameJa?: string;
  shortName?: string;
  erpCode?: string | null;
};

export type PickerSupplierLike = { id: number; code: string; name: string; category?: string; erpCode?: string | null };

const clean = (value: string | null | undefined) => (value ?? "").trim();

/** The distinct, non-empty values, leaving out any already shown elsewhere in the option. */
const distinct = (values: ReadonlyArray<string | null | undefined>, shown: ReadonlyArray<string>) => {
  const seen = new Set(shown.map((value) => clean(value).toLocaleLowerCase()));
  const out: string[] = [];
  for (const value of values) {
    const text = clean(value);
    const key = text.toLocaleLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
};

const codeAndName = (code: string, name: string) => (clean(code) ? `${clean(code)} — ${name}` : name);

function keepSelected(options: EstimatePickerOption[], selectedId: number | null | undefined, unlistedLabel: (id: number) => string): EstimatePickerOption[] {
  if (!selectedId || selectedId <= 0 || options.some((option) => option.value === String(selectedId))) return options;
  return [{ value: String(selectedId), label: unlistedLabel(selectedId) }, ...options];
}

/** Customers by code and name; the other-language names show under it, and the short name and ERP code also match. */
export function customerPickerOptions(customers: ReadonlyArray<PickerCustomerLike>, selectedId: number | null | undefined, unlistedLabel: (id: number) => string): EstimatePickerOption[] {
  const options = customers.map((customer) => {
    const names = distinct([customer.nameTh, customer.nameEn, customer.nameJa], [customer.name]);
    const extra = distinct([customer.shortName, customer.erpCode], [customer.code, customer.name, ...names]);
    return {
      value: String(customer.id),
      label: codeAndName(customer.code, customer.name),
      ...(names.length ? { detail: names.join(" / ") } : {}),
      ...(extra.length ? { searchText: extra.join(" ") } : {}),
    };
  });
  return keepSelected(options, selectedId, unlistedLabel);
}

/** Suppliers by code and name; the category shows under it, and the ERP code also matches. */
export function supplierPickerOptions(suppliers: ReadonlyArray<PickerSupplierLike>, selectedId: number | null | undefined, unlistedLabel: (id: number) => string): EstimatePickerOption[] {
  const options = suppliers.map((supplier) => {
    const extra = distinct([supplier.erpCode], [supplier.code, supplier.name]);
    return {
      value: String(supplier.id),
      label: codeAndName(supplier.code, supplier.name),
      ...(clean(supplier.category) ? { detail: clean(supplier.category) } : {}),
      ...(extra.length ? { searchText: extra.join(" ") } : {}),
    };
  });
  return keepSelected(options, selectedId, unlistedLabel);
}

/** A picker's value for an optional numeric id: "" when nothing is chosen. */
export const pickerValueOf = (id: number | null | undefined) => (id && id > 0 ? String(id) : "");

/** The id a picker's value stands for, or undefined when it was cleared. */
export const pickedId = (value: string): number | undefined => {
  const id = Number(value);
  return value && Number.isInteger(id) && id > 0 ? id : undefined;
};
