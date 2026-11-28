/*
 * Where the items of a price set got their price (Estimate Cost UX audit 2026-11-28, P1 "price source").
 *
 * Saving a set writes the set's supplier and quotation reference onto every item in it. When the chosen items came from
 * different suppliers or quotations (an empty supplier or reference counts as its own source), the form shows each
 * source, lists the items whose supplier or reference will change, and asks for the set's supplier and reference to be
 * confirmed before Save. The API refuses an unconfirmed save of such a set (routes/estimate-price-sets.ts), so a page
 * that predates this check cannot overwrite them silently.
 */

export type PriceSetMemberSource = {
  id: number;
  itemCode: string;
  description: string;
  supplierId?: number | null;
  supplierName?: string | null;
  referenceNumber?: string | null;
  lineTotal?: number | string | null;
};

export type PriceSetSourceGroup = {
  key: string;
  supplierId: number | null;
  supplierName: string | null;
  referenceNumber: string;
  lineIds: number[];
  itemCodes: string[];
  total: number;
};

export type PriceSetChange = {
  lineId: number;
  itemCode: string;
  description: string;
  supplierChanges: boolean;
  referenceChanges: boolean;
  supplierFrom: number | null;
  supplierNameFrom: string | null;
  referenceFrom: string;
};

/** A reference compares by its trimmed text with runs of spaces collapsed; an empty one is "no reference". */
export const normalizePriceReference = (value: string | null | undefined): string => (value ?? "").trim().replace(/\s+/g, " ");
const supplierOf = (value: number | null | undefined): number | null => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);
export const priceSourceKey = (supplierId: number | null | undefined, reference: string | null | undefined): string => `${supplierOf(supplierId) ?? 0}|${normalizePriceReference(reference)}`;

/** Each distinct supplier + quotation reference among the items, in the order the items were chosen. */
export function priceSetSources(members: readonly PriceSetMemberSource[]): PriceSetSourceGroup[] {
  const groups = new Map<string, PriceSetSourceGroup>();
  for (const member of members) {
    const key = priceSourceKey(member.supplierId, member.referenceNumber);
    const group = groups.get(key) ?? {
      key,
      supplierId: supplierOf(member.supplierId),
      supplierName: member.supplierName ?? null,
      referenceNumber: normalizePriceReference(member.referenceNumber),
      lineIds: [],
      itemCodes: [],
      total: 0,
    };
    group.lineIds.push(member.id);
    group.itemCodes.push(member.itemCode);
    group.total += Number(member.lineTotal ?? 0) || 0;
    if (!group.supplierName && member.supplierName) group.supplierName = member.supplierName;
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** True when the chosen items do not share one supplier and one reference, so Save must be confirmed. */
export function priceSetSourcesDiffer(members: readonly PriceSetMemberSource[]): boolean {
  return priceSetSources(members).length > 1;
}

/** The items whose supplier or quotation reference the save would change, and what they hold now. */
export function priceSetChanges(members: readonly PriceSetMemberSource[], supplierId: number | null | undefined, reference: string | null | undefined): PriceSetChange[] {
  const supplier = supplierOf(supplierId),
    target = normalizePriceReference(reference);
  return members.flatMap((member) => {
    const supplierChanges = supplierOf(member.supplierId) !== supplier,
      referenceChanges = normalizePriceReference(member.referenceNumber) !== target;
    if (!supplierChanges && !referenceChanges) return [];
    return [
      {
        lineId: member.id,
        itemCode: member.itemCode,
        description: member.description,
        supplierChanges,
        referenceChanges,
        supplierFrom: supplierOf(member.supplierId),
        supplierNameFrom: member.supplierName ?? null,
        referenceFrom: normalizePriceReference(member.referenceNumber),
      },
    ];
  });
}

/**
 * What the form starts with: the one shared source when the items agree, nothing when they differ (the person picks,
 * never the first row), and the set's own values when an existing set is edited.
 */
export function initialPriceSetSource(
  members: readonly PriceSetMemberSource[],
  header?: { supplierId?: number | null; referenceNumber?: string | null } | null,
): { supplierId: number; referenceNumber: string } {
  if (header) return { supplierId: supplierOf(header.supplierId) ?? 0, referenceNumber: header.referenceNumber ?? "" };
  const groups = priceSetSources(members);
  if (groups.length !== 1) return { supplierId: 0, referenceNumber: "" };
  return { supplierId: groups[0]!.supplierId ?? 0, referenceNumber: groups[0]!.referenceNumber };
}
