"use client";
/*
 * Add and edit a material, a labor line and a travel / hotel / per diem line on @tomas-tc/ui (UX audit 2026-11-28, P2
 * "วัสดุ", "ค่าแรงและค่าเดินทาง"; owner: one look, built like the CRM forms).
 *
 * Material: the fields used every time come first (category, module, code, description, quantity, unit, unit cost);
 * where the price comes from sits in its own part next to the price; brand, model, specification, owner and remark are
 * under "More details". A line with no price is saved as waiting for price and says so; it is never called a supplier
 * quotation without a supplier and a quotation behind it.
 * Labor: who does the work comes first. An in-house line picks a rate from today's Rate Master; a supplier line asks for
 * its supplier, quotation number, quotation date and quoted daily rate. Travel: the type comes first and names the
 * quantity and price the way that type is counted (trips, nights, person-days).
 *
 * Every form: required fields carry *, a save with something missing says what next to the field and moves the focus
 * there, Escape / Cancel / X ask before dropping changes, the opener gets the focus back, and the dialog fits a phone.
 * EstimateScreens.tsx keeps the calls, the permissions and the owner rules and passes them in.
 */
import { Button, Collapsible, CollapsibleContent, CollapsibleTrigger, Input, NamedIcon, Notice, OptionSelect, SearchInput, Textarea } from "@tomas-tc/ui";
import { useEffect, useId, useRef, useState } from "react";
import {
  lookupCostItems,
  type BootstrapData,
  type CostItemInput,
  type CostItemLookupRecord,
  type EstimateCostItem,
  type EstimateExpenseInput,
  type EstimateExpenseLine,
  type EstimateManhourInput,
  type EstimateManhourLine,
} from "../api-client";
import { costItemPatchFromLookup, lookupQueryReady } from "../../../lib/cost-item-lookup";
import { ESTIMATE_DISCIPLINES, costTypeOfDiscipline, isEstimateDiscipline, type EstimateDiscipline } from "../../../lib/estimate-disciplines";
import type { CrmFailure } from "../production/crm-records";
import { CrmDialog } from "./CrmForms";
import { KitField, SupplierPicker, WaitingForPrice, describedBy, failureOf, focusFirst, fourDecimals, numberInput, shownNumber, useMoney, useTri, type Tri } from "./EstimateKitParts";

export type OwnerOption = { id: number; label: string };
const MAX_LINE_TOTAL = 999_999_999_999_999;

function disciplineName(discipline: EstimateDiscipline, tri: Tri) {
  switch (discipline) {
    case "Electrical":
      return tri("ไฟฟ้า", "Electrical", "電気");
    case "Mechanical":
      return tri("เครื่องกล", "Mechanical", "機械");
    case "Software":
      return tri("ซอฟต์แวร์", "Software", "ソフトウェア");
    default:
      return tri("ติดตั้งและบริการ", "Installation & service", "据付・サービス");
  }
}
const checkFields = (tri: Tri): CrmFailure => ({ key: tri("ตรวจช่องที่มีข้อความสีแดง", "Check the fields marked in red.", "赤で示した項目を確認してください。") });
const required = (tri: Tri) => tri("ต้องกรอก", "Required.", "必須です。");

/** Where a submit went wrong: errors by field key, the shared message, and the focus on the first one. */
function useFormErrors(formId: string, order: readonly string[]) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<CrmFailure | null>(null);
  const clear = (key: string) => setErrors((current) => (current[key] ? { ...current, [key]: "" } : current));
  const report = (found: Record<string, string>, tri: Tri) => {
    setErrors(found);
    const any = Object.values(found).some(Boolean);
    setFailure(any ? checkFields(tri) : null);
    if (any) focusFirst(formId, order, found);
    return any;
  };
  return { errors, failure, setFailure, clear, report };
}

/* ------------------------------------------------------------------ material */

export type MaterialDialogProps = {
  line: EstimateCostItem | null;
  seed: Partial<Omit<CostItemInput, "estimateRowVersion" | "lineRowVersion">>;
  estimateRowVersion: string;
  /** Categories this person may write; the line's own category is included when editing. */
  categories: ReadonlyArray<readonly [string, string]>;
  /** Modules that already hold lines, by category code. */
  modulesOf: (categoryCode: string) => string[];
  owners: OwnerOption[];
  ownerLocked: boolean;
  defaultOwnerId: number;
  suppliers: BootstrapData["suppliers"];
  priceSources: readonly string[];
  units: readonly string[];
  today: string;
  onSave: (input: CostItemInput, lineId?: number) => Promise<void>;
  onClose: () => void;
  onReload: () => void;
};

const MATERIAL_ORDER = ["categoryCode", "module", "itemCode", "description", "quantity", "unit", "unitCost", "priceSource", "ownerId"];

export function EstimateMaterialDialog(props: MaterialDialogProps) {
  const { line, seed, categories, owners, suppliers, priceSources, units } = props;
  const tri = useTri();
  const money = useMoney();
  const formId = `material-${useId().replace(/:/g, "")}`;
  const first = categories[0] ?? ["01", "Hardware"];
  const [start] = useState(() => ({
    categoryCode: line?.categoryCode ?? seed.categoryCode ?? first[0],
    category: line?.category ?? seed.category ?? first[1],
    subcategory: line?.subcategory ?? seed.subcategory ?? "",
    module: line?.module ?? seed.module ?? "",
    itemCode: line?.itemCode ?? seed.itemCode ?? "",
    description: line?.description ?? seed.description ?? "",
    brand: line?.brand ?? seed.brand ?? "",
    model: line?.model ?? seed.model ?? "",
    specification: line?.specification ?? seed.specification ?? "",
    supplierId: line?.supplierId ?? seed.supplierId ?? undefined,
    quantity: Number(line?.quantity ?? seed.quantity ?? 1) || 1,
    unit: line?.unit ?? seed.unit ?? "Pcs",
    unitCost: Number(line?.unitCost ?? seed.unitCost ?? 0),
    // A new line names no price source until somebody says where the price comes from.
    priceSource: line?.priceSource ?? seed.priceSource ?? "",
    referenceNumber: line?.referenceNumber ?? seed.referenceNumber ?? "",
    referenceProject: line?.referenceProject ?? seed.referenceProject ?? "",
    priceDate: (line?.priceDate ?? seed.priceDate ?? props.today).slice(0, 10),
    remark: line?.remark ?? seed.remark ?? "",
    ownerId: line?.ownerId ?? seed.ownerId ?? props.defaultOwnerId,
  }));
  const [form, setForm] = useState(start);
  const [more, setMore] = useState(Boolean(line && (line.brand || line.model || line.specification || line.remark)));
  const [busy, setBusy] = useState(false);
  const { errors, failure, setFailure, clear, report } = useFormErrors(formId, MATERIAL_ORDER);
  const patch = (next: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...next }));
    Object.keys(next).forEach(clear);
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(start);
  const unitCost = Number.isFinite(form.unitCost) ? form.unitCost : 0;
  const waiting = unitCost === 0;
  const moduleOptions = [...new Set([form.module, ...props.modulesOf(form.categoryCode)].filter(Boolean))];
  const quotationWithoutEvidence = form.priceSource === "Supplier Quotation" && (!form.supplierId || !form.referenceNumber.trim());

  /* Previous prices: what was typed is searched in every estimate and the purchase history; a pick fills the line. */
  const [lookup, setLookup] = useState("");
  const [found, setFound] = useState<CostItemLookupRecord[]>([]);
  const [searching, setSearching] = useState(false);
  const latest = useRef(0);
  useEffect(() => {
    if (!lookupQueryReady(lookup)) return;
    const ticket = ++latest.current;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      void lookupCostItems({ q: lookup.trim(), limit: 8 }, controller.signal)
        .then((result) => {
          if (ticket === latest.current) setFound(result.items);
        })
        .catch(() => {
          if (ticket === latest.current) setFound([]);
        })
        .finally(() => {
          if (ticket === latest.current) setSearching(false);
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [lookup]);
  const pickPrevious = (record: CostItemLookupRecord) => {
    const next = costItemPatchFromLookup(record, suppliers);
    patch({ ...next, priceDate: next.priceDate ?? form.priceDate, supplierId: next.supplierId });
    setLookup("");
    setFound([]);
  };

  const submit = async () => {
    if (busy) return;
    const problems: Record<string, string> = {};
    if (!form.categoryCode) problems.categoryCode = required(tri);
    if (!form.itemCode.trim()) problems.itemCode = tri("ใส่รหัสสินค้าหรือ Part No.", "Enter the item code or part number.", "品番を入力してください。");
    if (!form.description.trim()) problems.description = tri("ใส่รายละเอียดสินค้า", "Enter what the item is.", "品名を入力してください。");
    if (!(Number.isInteger(form.quantity) && form.quantity >= 1 && form.quantity <= 1_000_000_000))
      problems.quantity = tri("จำนวนต้องเป็นจำนวนเต็มตั้งแต่ 1", "Quantity must be a whole number from 1.", "数量は1以上の整数にしてください。");
    if (!form.unit.trim()) problems.unit = required(tri);
    if (!(unitCost >= 0 && unitCost < 1_000_000_000 && fourDecimals(unitCost)))
      problems.unitCost = tri("ราคาต่อหน่วยต้องไม่ติดลบ และทศนิยมไม่เกิน 4 ตำแหน่ง", "The unit cost cannot be negative or have more than 4 decimals.", "単価は負の値や小数4桁超にできません。");
    else if (form.quantity * unitCost > MAX_LINE_TOTAL)
      problems.unitCost = tri("ยอดรวมรายการเกินขีดจำกัดของ Estimate", "The line total is above what an estimate can hold.", "明細合計が見積の上限を超えています。");
    if (!waiting && !form.priceSource) problems.priceSource = tri("เลือกว่าราคานี้มาจากไหน", "Choose where this price comes from.", "この価格の出所を選択してください。");
    if (!(form.ownerId > 0)) problems.ownerId = required(tri);
    if (report(problems, tri)) return;
    const category = categories.find(([code]) => code === form.categoryCode);
    setBusy(true);
    setFailure(null);
    try {
      await props.onSave(
        {
          ...form,
          category: category?.[1] ?? form.category,
          unitCost,
          // A line without a price waits for one as a manual estimate until its source is known.
          priceSource: form.priceSource || "Manual Estimate",
          priceDate: form.priceDate || undefined,
          estimateRowVersion: props.estimateRowVersion,
          lineRowVersion: line?.rowVersion,
        },
        line?.id,
      );
    } catch (error) {
      setFailure(failureOf(error, tri));
      setBusy(false);
    }
  };

  const id = (key: string) => `${formId}-${key}`;
  return (
    <CrmDialog
      title={line ? `${tri("แก้ไขวัสดุ", "Edit material", "材料を編集")} ${line.itemCode}` : tri("เพิ่มวัสดุ", "Add material", "材料を追加")}
      description={tri(
        "ช่องที่ใช้ประจำอยู่ด้านบน แหล่งราคาอยู่ข้างราคา รายละเอียดอื่นอยู่ในส่วนรายละเอียดเพิ่มเติม",
        "The fields used every time come first; where the price comes from sits next to the price; the rest is under More details.",
        "よく使う項目が先頭、価格の出所は価格の隣、その他は「詳細」にあります。",
      )}
      size="lg"
      dirty={dirty}
      busy={busy}
      failure={failure}
      onReload={props.onReload}
      onSubmit={() => void submit()}
      onClose={props.onClose}
      submitLabel={
        waiting ? tri("บันทึก (รอราคา)", "Save as waiting for price", "保存（価格待ち）") : line ? tri("บันทึกการแก้ไข", "Save changes", "変更を保存") : tri("บันทึกวัสดุ", "Save material", "材料を保存")
      }
      saveGuide="estimate.materialSave"
      fitVisibleViewport
      formId={formId}
    >
      <div className="grid gap-1.5" data-guide="estimate.materialLookup">
        <SearchInput
          value={lookup}
          aria-label={tri("ค้นหาราคาที่เคยใช้", "Search prices used before", "過去の価格を検索")}
          placeholder={tri("ค้นหาราคาที่เคยใช้ด้วยรหัส รายละเอียด หรือยี่ห้อ", "Search prices used before by code, description or brand", "品番・品名・ブランドで過去の価格を検索")}
          onValueChange={(value) => {
            setLookup(value);
            if (!lookupQueryReady(value)) setFound([]);
          }}
        />
        {lookupQueryReady(lookup) ? (
          <ul className="grid max-h-56 gap-1 overflow-y-auto rounded-md border p-1" aria-label={tri("ราคาที่เคยใช้", "Prices used before", "過去の価格")} aria-busy={searching || undefined}>
            {found.length ? (
              found.map((record) => (
                <li key={record.key}>
                  <button
                    type="button"
                    className="hover:bg-muted/60 focus-visible:ring-ring grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded px-2 py-1.5 text-left text-xs focus-visible:ring-2 focus-visible:outline-none"
                    onClick={() => pickPrevious(record)}
                  >
                    <span className="grid min-w-0">
                      <strong className="truncate">
                        {record.itemCode} · {record.description}
                      </strong>
                      <span className="text-muted-foreground truncate">
                        {record.sourceKind} {record.sourceNumber} {record.projectName ? `· ${record.projectName}` : ""}
                      </span>
                    </span>
                    <span className="tabular-nums">{money(record.unitCost)}</span>
                  </button>
                </li>
              ))
            ) : (
              <li className="text-muted-foreground px-2 py-1.5 text-xs">
                {searching ? tri("กำลังค้นหา…", "Searching…", "検索中…") : tri("ไม่พบราคาที่เคยใช้", "No earlier price found", "過去の価格は見つかりません")}
              </li>
            )}
          </ul>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2" data-guide="estimate.materialMain">
        <KitField id={id("categoryCode")} label={tri("หมวด", "Category", "カテゴリ")} required error={errors.categoryCode}>
          <OptionSelect
            id={id("categoryCode")}
            ariaLabel={tri("หมวด", "Category", "カテゴリ")}
            ariaInvalid={Boolean(errors.categoryCode) || undefined}
            value={form.categoryCode}
            options={categories.map(([code, name]) => ({ value: code, label: `${code} — ${name}` }))}
            required
            disabled={busy}
            onChange={(next) => {
              const category = categories.find(([code]) => code === String(next ?? ""));
              patch({ categoryCode: category?.[0] ?? form.categoryCode, category: category?.[1] ?? form.category, ...(line ? {} : { module: "" }) });
            }}
          />
        </KitField>
        <KitField
          id={id("module")}
          label={tri("โมดูลปลายทาง", "Destination module", "追加先モジュール")}
          hint={tri("เว้นว่างได้ถ้าเป็นรายการทั่วไป", "Leave empty for a general item", "一般明細なら空欄")}
          guide="estimate.materialModule"
        >
          {line ? (
            <Input
              id={id("module")}
              maxLength={200}
              disabled={busy}
              aria-describedby={describedBy(id("module"), true)}
              value={form.module}
              onChange={(event) => patch({ module: event.target.value })}
            />
          ) : (
            <OptionSelect
              id={id("module")}
              ariaLabel={tri("โมดูลปลายทาง", "Destination module", "追加先モジュール")}
              ariaDescribedBy={describedBy(id("module"), true)}
              value={form.module || null}
              options={moduleOptions.map((name) => ({ value: name, label: name }))}
              clearable
              disabled={busy}
              placeholder={tri("รายการทั่วไป (ไม่อยู่ในโมดูล)", "General items (no module)", "一般明細（モジュールなし）")}
              onChange={(next) => patch({ module: next == null ? "" : String(next) })}
            />
          )}
        </KitField>
        <KitField id={id("itemCode")} label={tri("รหัสสินค้า / Part No.", "Item code / part no.", "品番")} required error={errors.itemCode}>
          <Input
            id={id("itemCode")}
            maxLength={100}
            disabled={busy}
            aria-invalid={Boolean(errors.itemCode) || undefined}
            aria-describedby={describedBy(id("itemCode"), false, errors.itemCode)}
            value={form.itemCode}
            onChange={(event) => patch({ itemCode: event.target.value })}
          />
        </KitField>
        <KitField id={id("description")} label={tri("รายละเอียด", "Description", "品名")} required error={errors.description}>
          <Input
            id={id("description")}
            maxLength={500}
            disabled={busy}
            aria-invalid={Boolean(errors.description) || undefined}
            aria-describedby={describedBy(id("description"), false, errors.description)}
            value={form.description}
            onChange={(event) => patch({ description: event.target.value })}
          />
        </KitField>
        <div className="grid grid-cols-2 gap-x-3">
          <KitField id={id("quantity")} label={tri("จำนวน", "Quantity", "数量")} required error={errors.quantity}>
            <Input
              id={id("quantity")}
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              disabled={busy}
              aria-invalid={Boolean(errors.quantity) || undefined}
              aria-describedby={describedBy(id("quantity"), false, errors.quantity)}
              value={shownNumber(form.quantity)}
              onChange={(event) => patch({ quantity: numberInput(event.target.value) })}
            />
          </KitField>
          <KitField id={id("unit")} label={tri("หน่วย", "Unit", "単位")} required error={errors.unit}>
            <OptionSelect
              id={id("unit")}
              ariaLabel={tri("หน่วย", "Unit", "単位")}
              ariaInvalid={Boolean(errors.unit) || undefined}
              value={form.unit}
              options={[...new Set([form.unit, ...units].filter(Boolean))].map((unit) => ({ value: unit, label: unit }))}
              required
              disabled={busy}
              onChange={(next) => patch({ unit: next == null ? "" : String(next) })}
            />
          </KitField>
        </div>
        <KitField
          id={id("unitCost")}
          label={tri("ต้นทุนต่อหน่วย (บาท)", "Unit cost (THB)", "単価（THB）")}
          hint={
            waiting
              ? tri("ยังไม่รู้ราคาให้เว้น 0 ไว้ รายการจะรอราคา", "Leave 0 when the price is not known yet; the line waits for its price.", "価格が未定なら0のまま。明細は価格待ちになります。")
              : undefined
          }
          error={errors.unitCost}
        >
          <Input
            id={id("unitCost")}
            type="number"
            inputMode="decimal"
            min="0"
            step="0.0001"
            disabled={busy}
            aria-invalid={Boolean(errors.unitCost) || undefined}
            aria-describedby={describedBy(id("unitCost"), waiting, errors.unitCost)}
            value={shownNumber(form.unitCost)}
            onChange={(event) => patch({ unitCost: numberInput(event.target.value) })}
          />
        </KitField>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2 text-sm" aria-live="polite">
        <span className="text-muted-foreground">{tri("ยอดรวมรายการ", "Line total", "明細合計")}</span>
        <span className="flex items-center gap-2">
          {waiting ? <WaitingForPrice /> : null}
          <strong className="tabular-nums">{money((Number.isFinite(form.quantity) ? form.quantity : 0) * unitCost)}</strong>
        </span>
      </div>

      <section className="grid gap-3 border-t pt-4" aria-labelledby={id("evidence-title")} data-guide="estimate.materialEvidence">
        <h3 id={id("evidence-title")} className="text-sm font-semibold">
          {tri("ราคามาจากไหน", "Where the price comes from", "価格の出所")}
        </h3>
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
          <KitField
            id={id("priceSource")}
            label={tri("แหล่งราคา", "Price source", "価格元")}
            required={!waiting}
            hint={waiting && !form.priceSource ? tri("ไม่มีราคา: บันทึกเป็นประมาณการเอง (Manual Estimate)", "No price: saved as a manual estimate.", "価格なし：手動見積として保存します。") : undefined}
            error={errors.priceSource}
          >
            <OptionSelect
              id={id("priceSource")}
              ariaLabel={tri("แหล่งราคา", "Price source", "価格元")}
              ariaInvalid={Boolean(errors.priceSource) || undefined}
              ariaDescribedBy={describedBy(id("priceSource"), waiting && !form.priceSource, errors.priceSource)}
              value={form.priceSource || null}
              options={[...new Set([form.priceSource, ...priceSources].filter(Boolean))].map((source) => ({ value: source, label: source }))}
              clearable
              disabled={busy}
              placeholder={tri("เลือกแหล่งราคา", "Choose a price source", "価格元を選択")}
              onChange={(next) => patch({ priceSource: next == null ? "" : String(next) })}
            />
          </KitField>
          <KitField id={id("supplierId")} label={tri("ผู้ขาย", "Supplier", "仕入先")}>
            <SupplierPicker
              id={id("supplierId")}
              value={form.supplierId}
              suppliers={suppliers}
              disabled={busy}
              ariaLabel={tri("ผู้ขาย", "Supplier", "仕入先")}
              onChange={(supplierId) => patch({ supplierId })}
            />
          </KitField>
          <KitField id={id("referenceNumber")} label={tri("เลขที่ใบเสนอราคา / อ้างอิง", "Quotation or reference number", "見積・参照番号")}>
            <Input id={id("referenceNumber")} maxLength={200} disabled={busy} value={form.referenceNumber} onChange={(event) => patch({ referenceNumber: event.target.value })} />
          </KitField>
          <KitField id={id("priceDate")} label={tri("วันที่ราคา", "Price date", "価格日")}>
            <Input id={id("priceDate")} type="date" disabled={busy} value={form.priceDate} onChange={(event) => patch({ priceDate: event.target.value })} />
          </KitField>
        </div>
        {quotationWithoutEvidence ? (
          <Notice tone="warning">
            {tri("ราคาจากใบเสนอราคาควรมีผู้ขายและเลขที่ใบเสนอราคา", "A supplier quotation price should name its supplier and quotation number.", "見積価格には仕入先と見積番号を記入してください。")}
          </Notice>
        ) : null}
      </section>

      <Collapsible open={more} onOpenChange={setMore} className="border-t pt-3">
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" size="sm" className="-ml-2" aria-expanded={more}>
            <NamedIcon name={more ? "chevron-down" : "chevron-right"} className="size-4" />
            {tri("รายละเอียดเพิ่มเติม", "More details", "詳細")}
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="grid grid-cols-1 gap-x-4 gap-y-3 pt-2 sm:grid-cols-2">
          <KitField id={id("subcategory")} label={tri("หมวดย่อย", "Subcategory", "サブカテゴリ")}>
            <Input id={id("subcategory")} maxLength={100} disabled={busy} value={form.subcategory} onChange={(event) => patch({ subcategory: event.target.value })} />
          </KitField>
          <KitField id={id("brand")} label={tri("ยี่ห้อ", "Brand", "ブランド")}>
            <Input id={id("brand")} maxLength={100} disabled={busy} value={form.brand} onChange={(event) => patch({ brand: event.target.value })} />
          </KitField>
          <KitField id={id("model")} label={tri("รุ่น", "Model", "型式")}>
            <Input id={id("model")} maxLength={200} disabled={busy} value={form.model} onChange={(event) => patch({ model: event.target.value })} />
          </KitField>
          <KitField id={id("referenceProject")} label={tri("โครงการอ้างอิง", "Reference project", "参照プロジェクト")}>
            <Input id={id("referenceProject")} maxLength={200} disabled={busy} value={form.referenceProject} onChange={(event) => patch({ referenceProject: event.target.value })} />
          </KitField>
          <KitField id={id("specification")} label={tri("สเปค", "Specification", "仕様")} wide>
            <Textarea id={id("specification")} rows={2} maxLength={20000} disabled={busy} value={form.specification} onChange={(event) => patch({ specification: event.target.value })} />
          </KitField>
          <KitField
            id={id("ownerId")}
            label={tri("ผู้รับผิดชอบ", "Owner", "担当")}
            required
            hint={props.ownerLocked ? tri("เจ้าของรายการคงเดิมตามสิทธิ์ของหมวด", "The line owner stays as the section permission says.", "明細の担当はセクション権限どおりです。") : undefined}
            error={errors.ownerId}
          >
            <OptionSelect
              id={id("ownerId")}
              ariaLabel={tri("ผู้รับผิดชอบ", "Owner", "担当")}
              ariaInvalid={Boolean(errors.ownerId) || undefined}
              value={form.ownerId ? String(form.ownerId) : null}
              options={owners.map((owner) => ({ value: String(owner.id), label: owner.label }))}
              required
              disabled={busy || props.ownerLocked}
              onChange={(next) => patch({ ownerId: Number(next) || 0 })}
            />
          </KitField>
          <KitField id={id("remark")} label={tri("หมายเหตุ", "Remark", "備考")} wide>
            <Textarea id={id("remark")} rows={2} maxLength={20000} disabled={busy} value={form.remark} onChange={(event) => patch({ remark: event.target.value })} />
          </KitField>
          {line ? <p className="text-muted-foreground text-xs sm:col-span-2">{`${tri("สถานะรายการ", "Line status", "明細状態")}: ${line.status}`}</p> : null}
        </CollapsibleContent>
      </Collapsible>
    </CrmDialog>
  );
}

/* ------------------------------------------------------------------ labor */

export type RateChoice = { id: number; department: string; level: string; daily: number };
export type LaborDialogProps = {
  line: EstimateManhourLine | null;
  seed: Partial<Pick<EstimateManhourInput, "package" | "costType" | "provider" | "discipline">>;
  estimateRowVersion: string;
  owners: OwnerOption[];
  ownerLocked: boolean;
  defaultOwnerId: number;
  defaultDepartment: string;
  defaultLevel: string;
  suppliers: BootstrapData["suppliers"];
  /** Today's rates for a discipline (lib/estimate-disciplines ratesForDiscipline), each with its daily rate for the discipline's cost type. */
  ratesFor: (discipline: EstimateDiscipline | undefined, costType: "Engineering" | "Installation") => RateChoice[];
  ratesLoading: boolean;
  ratesError: string;
  canSeeRates: boolean;
  defaultPackage: (discipline: EstimateDiscipline) => string;
  onSave: (input: EstimateManhourInput, lineId?: number) => Promise<void>;
  onClose: () => void;
  onReload: () => void;
};
const LABOR_ORDER = [
  "provider",
  "discipline",
  "package",
  "activity",
  "rate",
  "department",
  "level",
  "supplierId",
  "quotationNumber",
  "priceDate",
  "dailyRate",
  "engineers",
  "manDays",
  "hoursPerDay",
  "ownerId",
];

export function EstimateLaborDialog(props: LaborDialogProps) {
  const { line, seed } = props;
  const tri = useTri();
  const money = useMoney();
  const formId = `labor-${useId().replace(/:/g, "")}`;
  const importedExcelRate = line?.provider === "Internal" && line.level === "Imported Excel rate";
  const initialDiscipline = line ? (line.discipline ?? undefined) : seed.discipline;
  const [start] = useState<EstimateManhourInput>(() => ({
    estimateRowVersion: props.estimateRowVersion,
    lineRowVersion: line?.rowVersion,
    package: line?.package ?? seed.package ?? (initialDiscipline ? props.defaultPackage(initialDiscipline) : ""),
    activity: line?.activity ?? "",
    department: line?.department ?? props.defaultDepartment,
    level: line?.level ?? props.defaultLevel,
    costType: line?.costType ?? seed.costType ?? (initialDiscipline ? costTypeOfDiscipline(initialDiscipline) : "Engineering"),
    discipline: initialDiscipline,
    provider: line?.provider ?? seed.provider ?? "Internal",
    supplierId: line?.supplierId ?? undefined,
    quotationNumber: line?.quotationNumber ?? "",
    priceDate: line?.priceDate ? line.priceDate.slice(0, 10) : "",
    engineers: Number(line?.engineers) || 1,
    manDays: Number(line?.manDays) || 1,
    hoursPerDay: Number(line?.hoursPerDay) || 8,
    dailyRate: Number(line?.dailyRate ?? 0),
    ownerId: line?.ownerId ?? props.defaultOwnerId,
    remark: line?.remark ?? "",
  }));
  const [form, setForm] = useState(start);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const { errors, failure, setFailure, clear, report } = useFormErrors(formId, LABOR_ORDER);
  const patch = (next: Partial<EstimateManhourInput>) => {
    setForm((current) => ({ ...current, ...next }));
    Object.keys(next).forEach(clear);
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(start);
  const internal = form.provider === "Internal";
  const rates = props.ratesFor(form.discipline, form.costType);
  const chosenRate = rates.find((rate) => rate.department === form.department && rate.level === form.level);
  const choosingRate = internal && !importedExcelRate && !props.ratesError;
  const dailyShown = internal && !importedExcelRate ? (chosenRate && props.canSeeRates ? chosenRate.daily : null) : form.dailyRate;
  const lineCost = dailyShown === null ? null : (form.engineers || 0) * (form.manDays || 0) * (dailyShown || 0);

  const submit = async () => {
    if (busy) return;
    const problems: Record<string, string> = {};
    if (!form.discipline) problems.discipline = tri("เลือกสาขา", "Choose a discipline.", "分野を選択してください。");
    if (!form.package.trim()) problems.package = required(tri);
    if (!form.activity.trim()) problems.activity = tri("ใส่ชื่องานที่ทำ", "Name the activity.", "作業名を入力してください。");
    if (choosingRate) {
      if (props.ratesLoading) problems.rate = tri("รอโหลด Rate Master", "Wait for the Rate Master to load.", "単価マスターの読み込みを待ってください。");
      else if (!chosenRate) problems.rate = tri("เลือกแผนกและระดับจากอัตราที่มีผลวันนี้", "Choose a department and level from today's rates.", "本日有効な単価から部門とレベルを選択してください。");
    } else if (internal) {
      if (!form.department.trim()) problems.department = required(tri);
      if (!form.level.trim()) problems.level = required(tri);
    }
    if (!internal) {
      if (!form.supplierId) problems.supplierId = tri("เลือกผู้ขาย", "Choose the supplier.", "仕入先を選択してください。");
      if (!form.quotationNumber?.trim()) problems.quotationNumber = tri("ใส่เลขที่ใบเสนอราคา", "Enter the quotation number.", "見積番号を入力してください。");
      if (!form.priceDate) problems.priceDate = tri("ใส่วันที่ใบเสนอราคา", "Enter the quotation date.", "見積日を入力してください。");
      if (!(Number.isFinite(form.dailyRate) && form.dailyRate > 0 && form.dailyRate <= 1_000_000_000 && fourDecimals(form.dailyRate)))
        problems.dailyRate = tri("ใส่อัตราต่อวันตามใบเสนอราคา (มากกว่า 0)", "Enter the quoted daily rate (more than 0).", "見積の日額（0より大きい）を入力してください。");
      else if (form.engineers * form.manDays * form.dailyRate > MAX_LINE_TOTAL)
        problems.dailyRate = tri("ยอดรวมเกินขีดจำกัดของ Estimate", "The line cost is above what an estimate can hold.", "明細原価が見積の上限を超えています。");
    }
    if (!(form.engineers > 0 && form.engineers <= 10000)) problems.engineers = tri("จำนวนคนต้องมากกว่า 0", "People must be more than 0.", "人数は0より大きくしてください。");
    if (!(form.manDays > 0 && form.manDays <= 100000)) problems.manDays = tri("จำนวนวันต้องมากกว่า 0", "Days must be more than 0.", "日数は0より大きくしてください。");
    if (!(form.hoursPerDay > 0 && form.hoursPerDay <= 24)) problems.hoursPerDay = tri("ชั่วโมงต่อวันต้องอยู่ระหว่าง 0 ถึง 24", "Hours a day must be between 0 and 24.", "1日の時間は0〜24にしてください。");
    if (!(form.ownerId > 0)) problems.ownerId = required(tri);
    if (report(problems, tri)) {
      if (problems.ownerId) setMore(true);
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      // The server resolves an in-house line's rate on save; the form only previews it.
      await props.onSave(
        { ...form, dailyRate: internal ? 0 : form.dailyRate, priceDate: internal ? undefined : form.priceDate, estimateRowVersion: props.estimateRowVersion, lineRowVersion: line?.rowVersion },
        line?.id,
      );
    } catch (error) {
      setFailure(failureOf(error, tri));
      setBusy(false);
    }
  };

  const id = (key: string) => `${formId}-${key}`;
  const numberField = (key: "engineers" | "manDays" | "hoursPerDay", label: string, min: string, max: string) => (
    <KitField id={id(key)} label={label} required error={errors[key]}>
      <Input
        id={id(key)}
        type="number"
        inputMode="decimal"
        min={min}
        max={max}
        step="0.01"
        disabled={busy}
        aria-invalid={Boolean(errors[key]) || undefined}
        aria-describedby={describedBy(id(key), false, errors[key])}
        value={shownNumber(form[key])}
        onChange={(event) => patch({ [key]: numberInput(event.target.value) })}
      />
    </KitField>
  );
  return (
    <CrmDialog
      title={line ? `${tri("แก้ไขค่าแรง", "Edit labor", "工数を編集")} ${line.activity}` : tri("เพิ่มค่าแรง", "Add labor", "工数を追加")}
      description={tri(
        "เลือกก่อนว่าใครทำงาน ทีมเราใช้อัตราจาก Rate Master ผู้ขายใช้ราคาจากใบเสนอราคา",
        "First choose who does the work: our team uses today's Rate Master; a supplier uses its quotation.",
        "まず誰が作業するかを選びます。社内は本日の単価マスター、外注は見積を使います。",
      )}
      size="lg"
      dirty={dirty}
      busy={busy}
      failure={failure}
      onReload={props.onReload}
      onSubmit={() => void submit()}
      onClose={props.onClose}
      submitLabel={line ? tri("บันทึกการแก้ไข", "Save changes", "変更を保存") : tri("บันทึกค่าแรง", "Save labor", "工数を保存")}
      saveGuide="estimate.laborSave"
      fitVisibleViewport
      formId={formId}
    >
      {line && !line.discipline ? (
        <Notice tone="warning">{tri("บรรทัดนี้ยังไม่ระบุสาขา เลือกสาขาแล้วบันทึก", "This line has no discipline yet. Choose one and save.", "この行には分野がありません。選択して保存してください。")}</Notice>
      ) : null}
      {line?.disciplineInferred ? (
        <Notice tone="info">
          {tri(
            "ระบบเดาสาขาจากชื่อ Work package ตรวจแล้วกดบันทึกเพื่อยืนยัน",
            "The discipline was read from the package name. Check it and save to confirm.",
            "分野はパッケージ名から推定しました。確認して保存してください。",
          )}
        </Notice>
      ) : null}
      <div role="radiogroup" aria-label={tri("ใครทำงานนี้", "Who does the work", "誰が作業するか")} className="grid grid-cols-2 gap-2" data-guide="estimate.laborProvider">
        {(["Internal", "Supplier"] as const).map((provider) => (
          <button
            key={provider}
            id={provider === form.provider ? id("provider") : undefined}
            type="button"
            role="radio"
            aria-checked={form.provider === provider}
            disabled={busy || Boolean(importedExcelRate)}
            onClick={() =>
              patch(
                provider === "Internal"
                  ? { provider, supplierId: undefined, quotationNumber: "", priceDate: "" }
                  : { provider, priceDate: form.priceDate || "", dailyRate: form.provider === "Supplier" ? form.dailyRate : 0 },
              )
            }
            className={`grid gap-0.5 rounded-md border px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none ${form.provider === provider ? "border-primary bg-primary/5" : "hover:bg-muted/60"}`}
          >
            <strong>{provider === "Internal" ? tri("วิศวกรในทีม", "In-house engineer", "社内エンジニア") : tri("ค่าแรงผู้ขาย", "Supplier man-hour", "外注工数")}</strong>
            <span className="text-muted-foreground text-xs">
              {provider === "Internal"
                ? tri("อัตราจาก Rate Master วันนี้", "Rate from today's Rate Master", "本日の単価マスターの単価")
                : tri("ต้องมีใบเสนอราคา", "Needs the supplier's quotation", "仕入先の見積が必要")}
            </span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        <KitField id={id("discipline")} label={tri("สาขา", "Discipline", "分野")} required error={errors.discipline}>
          <OptionSelect
            id={id("discipline")}
            ariaLabel={tri("สาขา", "Discipline", "分野")}
            ariaInvalid={Boolean(errors.discipline) || undefined}
            value={form.discipline ?? null}
            options={ESTIMATE_DISCIPLINES.map((discipline) => ({ value: discipline, label: disciplineName(discipline, tri) }))}
            required
            disabled={busy}
            placeholder={tri("เลือกสาขา", "Choose a discipline", "分野を選択")}
            onChange={(next) => {
              if (isEstimateDiscipline(next)) patch({ discipline: next, costType: costTypeOfDiscipline(next), ...(form.package.trim() ? {} : { package: props.defaultPackage(next) }) });
            }}
          />
        </KitField>
        <KitField id={id("package")} label={tri("Work package", "Work package", "ワークパッケージ")} required error={errors.package}>
          <Input
            id={id("package")}
            maxLength={200}
            disabled={busy}
            aria-invalid={Boolean(errors.package) || undefined}
            value={form.package}
            onChange={(event) => patch({ package: event.target.value })}
          />
        </KitField>
        <KitField id={id("activity")} label={tri("งานที่ทำ (กิจกรรม)", "Activity", "作業")} required error={errors.activity} wide>
          <Input
            id={id("activity")}
            maxLength={300}
            disabled={busy}
            placeholder={tri("เช่น ออกแบบวงจรไฟฟ้า", "e.g. Electrical circuit design", "例：電気回路設計")}
            aria-invalid={Boolean(errors.activity) || undefined}
            aria-describedby={describedBy(id("activity"), false, errors.activity)}
            value={form.activity}
            onChange={(event) => patch({ activity: event.target.value })}
          />
        </KitField>
        {choosingRate ? (
          <KitField
            id={id("rate")}
            label={tri("แผนกและระดับ (อัตรา)", "Department and level (rate)", "部門とレベル（単価）")}
            required
            wide
            hint={
              props.ratesLoading
                ? tri("กำลังโหลด Rate Master…", "Loading the Rate Master…", "単価マスターを読み込み中…")
                : tri("แสดงเฉพาะอัตราที่มีผลวันนี้ ระบบตรวจอัตราอีกครั้งตอนบันทึก", "Only rates in effect today are listed; the rate is checked again on save.", "本日有効な単価のみ表示。保存時に再確認します。")
            }
            error={errors.rate}
          >
            <OptionSelect
              id={id("rate")}
              ariaLabel={tri("แผนกและระดับ", "Department and level", "部門とレベル")}
              ariaInvalid={Boolean(errors.rate) || undefined}
              ariaDescribedBy={describedBy(id("rate"), true, errors.rate)}
              value={chosenRate ? String(chosenRate.id) : null}
              options={rates.map((rate) => ({ value: String(rate.id), label: `${rate.department} — ${rate.level}${props.canSeeRates ? ` · ${money(rate.daily)}/${tri("วัน", "day", "日")}` : ""}` }))}
              required
              disabled={busy || props.ratesLoading || !rates.length}
              placeholder={tri("เลือกอัตรา", "Choose a rate", "単価を選択")}
              onChange={(next) => {
                const rate = rates.find((option) => String(option.id) === String(next));
                if (rate) patch({ department: rate.department, level: rate.level });
                clear("rate");
              }}
            />
            {!props.ratesLoading && !rates.length ? (
              <Notice tone="error">
                {tri(
                  "ยังไม่มีอัตราค่าแรงที่ใช้งานได้ ให้ผู้ดูแลเพิ่ม Engineering rate ที่มีผลวันนี้ก่อน",
                  "No engineering rate is available. Ask an administrator to add one in effect today.",
                  "利用できる技術単価がありません。本日有効な単価を管理者に登録してもらってください。",
                )}
              </Notice>
            ) : null}
          </KitField>
        ) : internal ? (
          <>
            {props.ratesError ? (
              <Notice tone="warning" className="sm:col-span-2">
                {tri(
                  "โหลด Rate Master ไม่สำเร็จ ตรวจแผนกและระดับก่อนบันทึก",
                  "Could not load the Rate Master. Check the department and level before saving.",
                  "単価マスターを読み込めませんでした。保存前に部門とレベルを確認してください。",
                )}{" "}
                {props.ratesError}
              </Notice>
            ) : null}
            <KitField id={id("department")} label={tri("แผนก", "Department", "部門")} required error={errors.department}>
              <Input id={id("department")} maxLength={100} disabled={busy} value={form.department} onChange={(event) => patch({ department: event.target.value })} />
            </KitField>
            <KitField id={id("level")} label={tri("ระดับวิศวกร", "Engineer level", "エンジニアレベル")} required error={errors.level}>
              <Input id={id("level")} maxLength={100} disabled={busy} value={form.level} onChange={(event) => patch({ level: event.target.value })} />
            </KitField>
          </>
        ) : null}
        {!internal ? (
          <>
            <KitField id={id("supplierId")} label={tri("ผู้ขาย", "Supplier", "仕入先")} required error={errors.supplierId} guide="estimate.laborSupplier">
              <SupplierPicker
                id={id("supplierId")}
                value={form.supplierId}
                suppliers={props.suppliers}
                required
                invalid={Boolean(errors.supplierId)}
                describedBy={errors.supplierId ? `${id("supplierId")}-error` : undefined}
                disabled={busy}
                ariaLabel={tri("ผู้ขาย", "Supplier", "仕入先")}
                onChange={(supplierId) => patch({ supplierId })}
              />
            </KitField>
            <KitField id={id("quotationNumber")} label={tri("เลขที่ใบเสนอราคา", "Quotation number", "見積番号")} required error={errors.quotationNumber}>
              <Input
                id={id("quotationNumber")}
                maxLength={100}
                disabled={busy}
                aria-invalid={Boolean(errors.quotationNumber) || undefined}
                value={form.quotationNumber ?? ""}
                onChange={(event) => patch({ quotationNumber: event.target.value })}
              />
            </KitField>
            <KitField id={id("priceDate")} label={tri("วันที่ใบเสนอราคา", "Quotation date", "見積日")} required error={errors.priceDate}>
              <Input
                id={id("priceDate")}
                type="date"
                disabled={busy}
                aria-invalid={Boolean(errors.priceDate) || undefined}
                value={form.priceDate ?? ""}
                onChange={(event) => patch({ priceDate: event.target.value })}
              />
            </KitField>
            <KitField id={id("dailyRate")} label={tri("อัตราต่อวันตามใบเสนอราคา (บาท)", "Quoted daily rate (THB)", "見積日額（THB）")} required error={errors.dailyRate}>
              <Input
                id={id("dailyRate")}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.0001"
                disabled={busy}
                aria-invalid={Boolean(errors.dailyRate) || undefined}
                value={shownNumber(form.dailyRate)}
                onChange={(event) => patch({ dailyRate: numberInput(event.target.value) })}
              />
            </KitField>
          </>
        ) : null}
      </div>
      <div className="grid grid-cols-3 gap-x-3">
        {numberField("engineers", tri("คน", "People", "人数"), "0.01", "10000")}
        {numberField("manDays", tri("วัน", "Days", "日数"), "0.01", "100000")}
        {numberField("hoursPerDay", tri("ชม./วัน", "Hours a day", "時間/日"), "0.01", "24")}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-md bg-muted/40 px-3 py-2 text-sm" aria-live="polite">
        <dt className="text-muted-foreground">{tri("ชั่วโมงรวม", "Man-hours", "総時間")}</dt>
        <dd className="text-right tabular-nums">{((form.engineers || 0) * (form.manDays || 0) * (form.hoursPerDay || 0)).toLocaleString()}</dd>
        <dt className="text-muted-foreground">{tri("ต้นทุน", "Line cost", "明細原価")}</dt>
        <dd className="text-right font-semibold tabular-nums">{lineCost === null ? tri("คำนวณตอนบันทึก", "Worked out on save", "保存時に計算") : money(lineCost)}</dd>
      </dl>
      <Collapsible open={more} onOpenChange={setMore} className="border-t pt-3">
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" size="sm" className="-ml-2" aria-expanded={more}>
            <NamedIcon name={more ? "chevron-down" : "chevron-right"} className="size-4" />
            {tri("รายละเอียดเพิ่มเติม", "More details", "詳細")}
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="grid grid-cols-1 gap-x-4 gap-y-3 pt-2 sm:grid-cols-2">
          <KitField id={id("ownerId")} label={tri("ผู้รับผิดชอบ", "Owner", "担当")} required error={errors.ownerId}>
            <OptionSelect
              id={id("ownerId")}
              ariaLabel={tri("ผู้รับผิดชอบ", "Owner", "担当")}
              value={form.ownerId ? String(form.ownerId) : null}
              options={props.owners.map((owner) => ({ value: String(owner.id), label: owner.label }))}
              required
              disabled={busy || props.ownerLocked}
              onChange={(next) => patch({ ownerId: Number(next) || 0 })}
            />
          </KitField>
          <KitField id={id("remark")} label={tri("หมายเหตุ", "Remark", "備考")} wide>
            <Textarea id={id("remark")} rows={2} maxLength={20000} disabled={busy} value={form.remark ?? ""} onChange={(event) => patch({ remark: event.target.value })} />
          </KitField>
        </CollapsibleContent>
      </Collapsible>
    </CrmDialog>
  );
}

/* ------------------------------------------------------------------ travel */

type TravelWords = { th: string; en: string; ja: string; unit: string; quantity: [string, string, string]; cost: [string, string, string]; example: [string, string, string] };
const TRAVEL_TYPES: Record<string, TravelWords> = {
  Travel: {
    th: "เดินทาง",
    en: "Travel",
    ja: "旅費",
    unit: "Trip",
    quantity: ["จำนวนเที่ยว", "Trips", "回数"],
    cost: ["ค่าใช้จ่ายต่อเที่ยว", "Cost per trip", "1回あたり"],
    example: ["เช่น ตั๋วเครื่องบิน กทม.–เชียงใหม่ ไป-กลับ", "e.g. Return flight BKK–CNX", "例：BKK–CNX往復航空券"],
  },
  Transportation: {
    th: "ค่ารถ / ขนส่ง",
    en: "Transportation",
    ja: "交通・輸送",
    unit: "Trip",
    quantity: ["จำนวนเที่ยว", "Trips", "回数"],
    cost: ["ค่าใช้จ่ายต่อเที่ยว", "Cost per trip", "1回あたり"],
    example: ["เช่น รถตู้ไปหน้างาน", "e.g. Van to site", "例：現場までのバン"],
  },
  Accommodation: {
    th: "ที่พัก",
    en: "Hotel",
    ja: "宿泊",
    unit: "Night",
    quantity: ["จำนวนห้อง-คืน", "Room-nights", "部屋泊数"],
    cost: ["ค่าห้องต่อคืน", "Cost per night", "1泊あたり"],
    example: ["เช่น โรงแรมใกล้หน้างาน 2 ห้อง 5 คืน", "e.g. Hotel near site, 2 rooms × 5 nights", "例：現場近くのホテル 2室×5泊"],
  },
  "Per Diem": {
    th: "เบี้ยเลี้ยง",
    en: "Per diem",
    ja: "日当",
    unit: "Day",
    quantity: ["จำนวนคน-วัน", "Person-days", "人日"],
    cost: ["อัตราต่อคนต่อวัน", "Rate per person-day", "1人1日あたり"],
    example: ["เช่น เบี้ยเลี้ยง 2 คน 5 วัน", "e.g. Per diem, 2 people × 5 days", "例：日当 2名×5日"],
  },
  "Equipment Rental": {
    th: "เช่าอุปกรณ์",
    en: "Equipment rental",
    ja: "機材レンタル",
    unit: "Day",
    quantity: ["จำนวนวัน", "Days", "日数"],
    cost: ["ค่าเช่าต่อวัน", "Rental per day", "1日あたり"],
    example: ["เช่น รถกระเช้า", "e.g. Boom lift", "例：高所作業車"],
  },
  Other: {
    th: "อื่น ๆ",
    en: "Other",
    ja: "その他",
    unit: "Lot",
    quantity: ["จำนวน", "Quantity", "数量"],
    cost: ["ราคาต่อหน่วย", "Unit cost", "単価"],
    example: ["อธิบายค่าใช้จ่าย", "Describe the cost", "費用の内容"],
  },
};
const travelWords = (type: string): TravelWords => TRAVEL_TYPES[type] ?? TRAVEL_TYPES.Other!;

export type TravelDialogProps = {
  line: EstimateExpenseLine | null;
  seed: { package?: string; costType?: EstimateExpenseInput["costType"]; discipline?: EstimateDiscipline };
  estimateRowVersion: string;
  /** Expense types this person may write (section permissions); the line's own type is included when editing. */
  types: readonly string[];
  units: readonly string[];
  owners: OwnerOption[];
  ownerLocked: boolean;
  defaultOwnerId: number;
  suppliers: BootstrapData["suppliers"];
  defaultPackage: (discipline: EstimateDiscipline) => string;
  onSave: (input: EstimateExpenseInput, lineId?: number) => Promise<void>;
  onClose: () => void;
  onReload: () => void;
};
const TRAVEL_ORDER = ["expenseType", "discipline", "package", "description", "quantity", "unit", "unitCost", "ownerId"];

export function EstimateTravelDialog(props: TravelDialogProps) {
  const { line, seed } = props;
  const tri = useTri();
  const money = useMoney();
  const formId = `travel-${useId().replace(/:/g, "")}`;
  const initialDiscipline = line ? (line.discipline ?? undefined) : seed.discipline;
  const firstType = line?.expenseType ?? props.types[0] ?? "Other";
  const [start] = useState<EstimateExpenseInput>(() => ({
    estimateRowVersion: props.estimateRowVersion,
    lineRowVersion: line?.rowVersion,
    package: line?.package ?? seed.package ?? (initialDiscipline ? props.defaultPackage(initialDiscipline) : ""),
    expenseType: firstType,
    description: line?.description ?? "",
    costType: line?.costType ?? seed.costType ?? (initialDiscipline ? costTypeOfDiscipline(initialDiscipline) : "Installation"),
    discipline: initialDiscipline,
    supplierId: line?.supplierId ?? undefined,
    referenceNumber: line?.referenceNumber ?? "",
    quantity: Number(line?.quantity) || 1,
    unit: line?.unit ?? travelWords(firstType).unit,
    unitCost: Number(line?.unitCost ?? 0),
    ownerId: line?.ownerId ?? props.defaultOwnerId,
    remark: line?.remark ?? "",
  }));
  const [form, setForm] = useState(start);
  const [unitTouched, setUnitTouched] = useState(Boolean(line));
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const { errors, failure, setFailure, clear, report } = useFormErrors(formId, TRAVEL_ORDER);
  const patch = (next: Partial<EstimateExpenseInput>) => {
    setForm((current) => ({ ...current, ...next }));
    Object.keys(next).forEach(clear);
  };
  const dirty = JSON.stringify(form) !== JSON.stringify(start);
  const words = travelWords(form.expenseType);
  const pick = (value: [string, string, string]) => tri(value[0], value[1], value[2]);

  const submit = async () => {
    if (busy) return;
    const problems: Record<string, string> = {};
    if (!form.expenseType) problems.expenseType = required(tri);
    if (!form.discipline) problems.discipline = tri("เลือกสาขา", "Choose a discipline.", "分野を選択してください。");
    if (!form.package.trim()) problems.package = required(tri);
    if (!form.description.trim()) problems.description = tri("อธิบายค่าใช้จ่าย", "Describe the cost.", "費用の内容を入力してください。");
    if (!(form.quantity > 0 && form.quantity <= 1_000_000_000 && fourDecimals(form.quantity)))
      problems.quantity = tri("จำนวนต้องมากกว่า 0", "The quantity must be more than 0.", "数量は0より大きくしてください。");
    if (!form.unit) problems.unit = required(tri);
    if (!(Number.isFinite(form.unitCost) && form.unitCost >= 0 && form.unitCost <= 1_000_000_000 && fourDecimals(form.unitCost)))
      problems.unitCost = tri("ราคาต้องไม่ติดลบ และทศนิยมไม่เกิน 4 ตำแหน่ง", "The cost cannot be negative or have more than 4 decimals.", "金額は負の値や小数4桁超にできません。");
    else if (form.quantity * form.unitCost > MAX_LINE_TOTAL)
      problems.unitCost = tri("ยอดรวมเกินขีดจำกัดของ Estimate", "The line total is above what an estimate can hold.", "明細合計が見積の上限を超えています。");
    if (!(form.ownerId > 0)) problems.ownerId = required(tri);
    if (report(problems, tri)) {
      if (problems.ownerId) setMore(true);
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      await props.onSave({ ...form, estimateRowVersion: props.estimateRowVersion, lineRowVersion: line?.rowVersion }, line?.id);
    } catch (error) {
      setFailure(failureOf(error, tri));
      setBusy(false);
    }
  };

  const id = (key: string) => `${formId}-${key}`;
  return (
    <CrmDialog
      title={line ? `${tri("แก้ไขค่าเดินทาง", "Edit travel cost", "旅費を編集")} ${line.description}` : tri("เพิ่มค่าเดินทาง ที่พัก หรือเบี้ยเลี้ยง", "Add travel, hotel or per diem", "旅費・宿泊・日当を追加")}
      description={tri(
        "เลือกประเภทก่อน แล้วกรอกจำนวนและราคาตามประเภทนั้น",
        "Choose the type first; the quantity and price follow how that type is counted.",
        "まず種類を選び、その種類の数え方で数量と金額を入力します。",
      )}
      size="lg"
      dirty={dirty}
      busy={busy}
      failure={failure}
      onReload={props.onReload}
      onSubmit={() => void submit()}
      onClose={props.onClose}
      submitLabel={line ? tri("บันทึกการแก้ไข", "Save changes", "変更を保存") : tri("บันทึกค่าใช้จ่าย", "Save expense", "費用を保存")}
      saveGuide="estimate.travelSave"
      fitVisibleViewport
      formId={formId}
    >
      {line && !line.discipline ? (
        <Notice tone="warning">{tri("บรรทัดนี้ยังไม่ระบุสาขา เลือกสาขาแล้วบันทึก", "This line has no discipline yet. Choose one and save.", "この行には分野がありません。選択して保存してください。")}</Notice>
      ) : null}
      <div role="radiogroup" id={id("expenseType")} tabIndex={-1} aria-label={tri("ประเภทค่าใช้จ่าย", "Expense type", "費用の種類")} className="flex flex-wrap gap-2" data-guide="estimate.travelType">
        {props.types.map((type) => (
          <button
            key={type}
            type="button"
            role="radio"
            aria-checked={form.expenseType === type}
            disabled={busy}
            onClick={() => patch({ expenseType: type, ...(unitTouched ? {} : { unit: travelWords(type).unit }) })}
            className={`h-8 rounded-full border px-3 text-sm focus-visible:ring-2 focus-visible:outline-none ${form.expenseType === type ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted/60"}`}
          >
            {tri(travelWords(type).th, travelWords(type).en, travelWords(type).ja)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        <KitField id={id("discipline")} label={tri("สาขา", "Discipline", "分野")} required error={errors.discipline}>
          <OptionSelect
            id={id("discipline")}
            ariaLabel={tri("สาขา", "Discipline", "分野")}
            ariaInvalid={Boolean(errors.discipline) || undefined}
            value={form.discipline ?? null}
            options={ESTIMATE_DISCIPLINES.map((discipline) => ({ value: discipline, label: disciplineName(discipline, tri) }))}
            required
            disabled={busy}
            placeholder={tri("เลือกสาขา", "Choose a discipline", "分野を選択")}
            onChange={(next) => {
              if (isEstimateDiscipline(next)) patch({ discipline: next, costType: costTypeOfDiscipline(next), ...(form.package.trim() ? {} : { package: props.defaultPackage(next) }) });
            }}
          />
        </KitField>
        <KitField id={id("package")} label={tri("Work package", "Work package", "ワークパッケージ")} required error={errors.package}>
          <Input
            id={id("package")}
            maxLength={200}
            disabled={busy}
            aria-invalid={Boolean(errors.package) || undefined}
            value={form.package}
            onChange={(event) => patch({ package: event.target.value })}
          />
        </KitField>
        <KitField id={id("description")} label={tri("รายละเอียด", "Description", "内容")} required error={errors.description} wide>
          <Input
            id={id("description")}
            maxLength={500}
            disabled={busy}
            placeholder={pick(words.example)}
            aria-invalid={Boolean(errors.description) || undefined}
            aria-describedby={describedBy(id("description"), false, errors.description)}
            value={form.description}
            onChange={(event) => patch({ description: event.target.value })}
          />
        </KitField>
        <div className="grid grid-cols-2 gap-x-3">
          <KitField id={id("quantity")} label={pick(words.quantity)} required error={errors.quantity}>
            <Input
              id={id("quantity")}
              type="number"
              inputMode="decimal"
              min="0.0001"
              step="0.0001"
              disabled={busy}
              aria-invalid={Boolean(errors.quantity) || undefined}
              value={shownNumber(form.quantity)}
              onChange={(event) => patch({ quantity: numberInput(event.target.value) })}
            />
          </KitField>
          <KitField id={id("unit")} label={tri("หน่วย", "Unit", "単位")} required error={errors.unit}>
            <OptionSelect
              id={id("unit")}
              ariaLabel={tri("หน่วย", "Unit", "単位")}
              value={form.unit}
              options={[...new Set([form.unit, ...props.units].filter(Boolean))].map((unit) => ({ value: unit, label: unit }))}
              required
              disabled={busy}
              onChange={(next) => {
                setUnitTouched(true);
                patch({ unit: next == null ? "" : String(next) });
              }}
            />
          </KitField>
        </div>
        <KitField id={id("unitCost")} label={`${pick(words.cost)} (${tri("บาท", "THB", "THB")})`} required error={errors.unitCost}>
          <Input
            id={id("unitCost")}
            type="number"
            inputMode="decimal"
            min="0"
            step="0.0001"
            disabled={busy}
            aria-invalid={Boolean(errors.unitCost) || undefined}
            value={shownNumber(form.unitCost)}
            onChange={(event) => patch({ unitCost: numberInput(event.target.value) })}
          />
        </KitField>
      </div>
      <div className="flex items-center justify-between rounded-md bg-muted/40 px-3 py-2 text-sm" aria-live="polite">
        <span className="text-muted-foreground">{tri("ยอดรวม", "Line total", "合計")}</span>
        <strong className="tabular-nums">{money((form.quantity || 0) * (form.unitCost || 0))}</strong>
      </div>
      <Collapsible open={more} onOpenChange={setMore} className="border-t pt-3">
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" size="sm" className="-ml-2" aria-expanded={more}>
            <NamedIcon name={more ? "chevron-down" : "chevron-right"} className="size-4" />
            {tri("ผู้ขาย อ้างอิง และรายละเอียดเพิ่มเติม", "Supplier, reference and more", "仕入先・参照・詳細")}
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="grid grid-cols-1 gap-x-4 gap-y-3 pt-2 sm:grid-cols-2">
          <KitField id={id("supplierId")} label={tri("ผู้ขาย (ไม่บังคับ)", "Supplier (optional)", "仕入先（任意）")}>
            <SupplierPicker
              id={id("supplierId")}
              value={form.supplierId}
              suppliers={props.suppliers}
              disabled={busy}
              ariaLabel={tri("ผู้ขาย", "Supplier", "仕入先")}
              onChange={(supplierId) => patch({ supplierId })}
            />
          </KitField>
          <KitField id={id("referenceNumber")} label={tri("เลขที่อ้างอิง", "Reference number", "参照番号")}>
            <Input id={id("referenceNumber")} maxLength={200} disabled={busy} value={form.referenceNumber ?? ""} onChange={(event) => patch({ referenceNumber: event.target.value })} />
          </KitField>
          <KitField id={id("ownerId")} label={tri("ผู้รับผิดชอบ", "Owner", "担当")} required error={errors.ownerId}>
            <OptionSelect
              id={id("ownerId")}
              ariaLabel={tri("ผู้รับผิดชอบ", "Owner", "担当")}
              value={form.ownerId ? String(form.ownerId) : null}
              options={props.owners.map((owner) => ({ value: String(owner.id), label: owner.label }))}
              required
              disabled={busy || props.ownerLocked}
              onChange={(next) => patch({ ownerId: Number(next) || 0 })}
            />
          </KitField>
          <KitField id={id("remark")} label={tri("หมายเหตุ", "Remark", "備考")} wide>
            <Textarea id={id("remark")} rows={2} maxLength={20000} disabled={busy} value={form.remark ?? ""} onChange={(event) => patch({ remark: event.target.value })} />
          </KitField>
        </CollapsibleContent>
      </Collapsible>
    </CrmDialog>
  );
}
