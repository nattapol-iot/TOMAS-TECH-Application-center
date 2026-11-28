"use client";
/*
 * Upload and edit a supplier quotation on @tomas-tc/ui (owner follow-up 2026-11-28: the main forms of the Estimating
 * pages use the kit). One dialog shell like the CRM forms. Upload: the file first (a PDF is read by the parser when the
 * service runs, and every field it filled says whether to trust it), then the supplier, reference, inquiry, dates,
 * currency, total and the price lines. Edit (review and link): the same header and lines. Lines are cards that fit a
 * phone; a line already priced before shows that price and the change, and missing code/brand/model can be filled from
 * it. PlanningPricingScreens.tsx keeps the requests (upload with its lines in one call; edit saves the lines only once
 * they were loaded, so an unloaded list never erases stored prices).
 */
import { Button, Collapsible, CollapsibleContent, CollapsibleTrigger, Input, NamedIcon, Notice, OptionSelect } from "@tomas-tc/ui";
import { useEffect, useId, useRef, useState } from "react";
import { listInquiries, parsePdfViaBackend, type BootstrapData, type QuotationLineItem, type SupplierQuotationRecord } from "../api-client";
import { useMasterThbRate } from "../use-master-thb-rate";
import type { CrmFailure } from "../production/crm-records";
import { CrmDialog, EntityPicker } from "./CrmForms";
import { KitField, SupplierPicker, describedBy, failureOf, numberInput, shownNumber, useMoney, useTri, type Tri } from "./EstimateKitParts";
import {
  addIsoDays,
  blankQuotationLine,
  catalogueKeyOf,
  isoToday,
  priceChange,
  quotationLinesTotal,
  thbRateInvalid,
  thbRateOf,
  useCatalogueMatches,
  type QuotationInquiry,
} from "../production/PlanningPricingScreens";

type Currency = SupplierQuotationRecord["currency"];
const CURRENCIES: Currency[] = ["THB", "JPY", "USD", "EUR"];
export type QuotationHeader = {
  supplierId: number;
  newSupplierName: string;
  supplierReference: string;
  receivedDate: string;
  validUntil: string;
  currency: Currency;
  amount: number;
  thbRate: number | null;
  inquiryId: number | null;
  sourceUrl?: string;
  lines: QuotationLineItem[];
};

function useInquiryOptions(extra?: QuotationInquiry) {
  const [items, setItems] = useState<QuotationInquiry[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    void listInquiries({ page: 1, pageSize: 100 })
      .then((response) => {
        if (active) setItems(response.items.map((item) => ({ id: item.id, number: item.number, projectName: item.projectName, customerName: item.customerName })));
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);
  const all = extra && !items.some((item) => item.id === extra.id) ? [extra, ...items] : items;
  return { options: all.map((item) => ({ value: String(item.id), label: item.number, detail: `${item.projectName} · ${item.customerName}` })), failed };
}

/** The THB rate of a foreign quotation, with the company rate in force on the quotation's date one click away. */
function ThbRate({
  id,
  currency,
  date,
  value,
  onChange,
  error,
  disabled,
}: {
  id: string;
  currency: Currency;
  date: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
}) {
  const tri = useTri();
  const master = useMasterThbRate(currency, date);
  if (currency === "THB") return null;
  const offered = master && Number(value) !== master.rate ? master : null;
  return (
    <KitField
      id={id}
      label={tri(`1 ${currency} = กี่บาท`, `THB per 1 ${currency}`, `1 ${currency} = THB`)}
      required
      hint={tri("ใช้แปลงราคาเป็นบาทเมื่อนำรายการเข้า Estimate", "Converts the prices to baht when lines are added to an estimate.", "見積へ明細を入れるとき円をバーツに換算します。")}
      error={error}
      guide="quotation.thbRate"
    >
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min="0.000001"
        max="100000"
        step="0.0001"
        disabled={disabled}
        placeholder={currency === "JPY" ? "0.24" : "35.5"}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy(id, true, error)}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {offered ? (
        <Button type="button" variant="link" size="sm" className="h-auto justify-self-start p-0 text-xs" data-guide="quotation.masterRate" onClick={() => onChange(String(offered.rate))}>
          {tri(
            `ใช้อัตรากลาง ${offered.rate} (ตั้งแต่ ${offered.effectiveFrom})`,
            `Use the company rate ${offered.rate} (from ${offered.effectiveFrom})`,
            `会社レート ${offered.rate} を使う（${offered.effectiveFrom}から）`,
          )}
        </Button>
      ) : null}
    </KitField>
  );
}

/** The price lines as cards; the Price Library takes its prices from them. */
function LineCards({ lines, currency, disabled, onChange }: { lines: QuotationLineItem[]; currency: string; disabled?: boolean; onChange: (lines: QuotationLineItem[]) => void }) {
  const tri = useTri();
  const money = useMoney();
  const matches = useCatalogueMatches(lines);
  const renumber = (next: QuotationLineItem[]) => next.map((line, index) => ({ ...line, lineNo: index + 1 }));
  const update = (index: number, patch: Partial<QuotationLineItem>) => onChange(lines.map((line, position) => (position === index ? { ...line, ...patch } : line)));
  const incomplete = lines.filter((line) => !line.description.trim() || !(line.unitPrice > 0)).length;
  const fillable = lines.filter((line) => {
    const key = catalogueKeyOf(line);
    const match = key ? matches[key] : undefined;
    return line.currency === "THB" && match && ((!line.itemCode.trim() && match.itemCode) || (!line.brand.trim() && match.brand) || (!line.model.trim() && match.model));
  }).length;
  const fill = () =>
    onChange(
      lines.map((line) => {
        const key = catalogueKeyOf(line);
        const match = key && line.currency === "THB" ? matches[key] : undefined;
        return match
          ? { ...line, itemCode: line.itemCode.trim() ? line.itemCode : match.itemCode, brand: line.brand.trim() ? line.brand : match.brand, model: line.model.trim() ? line.model : match.model }
          : line;
      }),
    );
  return (
    <section className="grid gap-2 border-t pt-4" data-guide="quote.lines" aria-label={tri("รายการราคา", "Price lines", "価格明細")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-sm">{tri("รายการราคา", "Price lines", "価格明細")}</strong>
        <span className="text-muted-foreground text-xs" aria-live="polite">
          {lines.length
            ? tri(
                `${lines.length} รายการ · รวม ${money(quotationLinesTotal(lines))}`,
                `${lines.length} line(s) · total ${quotationLinesTotal(lines).toLocaleString()} ${currency}`,
                `${lines.length}行 · 合計 ${quotationLinesTotal(lines).toLocaleString()} ${currency}`,
              )
            : tri("ยังไม่มีรายการ — ใบนี้จะไม่เพิ่มราคาในคลังราคา", "No line yet — this quotation adds no price to the Price Library.", "明細なし — 価格ライブラリに価格は入りません。")}
        </span>
      </div>
      {fillable ? (
        <Notice tone="info">
          {tri(
            `${fillable} รายการเคยมีราคาแล้วแต่ยังไม่มีรหัส ยี่ห้อ หรือรุ่น`,
            `${fillable} line(s) were priced before but miss a code, brand or model.`,
            `${fillable}行は過去に価格がありますが品番・ブランド・型式が空です。`,
          )}{" "}
          <Button type="button" variant="link" size="sm" className="h-auto p-0" disabled={disabled} onClick={fill}>
            {tri("เติมจากราคาเดิม", "Fill them from the earlier price", "過去の価格から補完")}
          </Button>
        </Notice>
      ) : null}
      <ol className="grid gap-2">
        {lines.map((line, index) => {
          const key = catalogueKeyOf(line);
          const match = key && line.currency === "THB" ? matches[key] : undefined;
          const change = match ? priceChange(line, match) : null;
          return (
            <li key={index} className="grid gap-2 rounded-md border p-3" aria-label={`${tri("รายการ", "Line", "明細")} ${line.lineNo}`}>
              <div className="flex items-center justify-between gap-2">
                <strong className="text-xs">
                  {tri("รายการ", "Line", "明細")} {line.lineNo}
                </strong>
                <span className="flex items-center gap-2">
                  <span className="text-xs tabular-nums">
                    {((Number(line.qty) || 0) * (Number(line.unitPrice) || 0)).toLocaleString(undefined, { maximumFractionDigits: 2 })} {line.currency}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={disabled}
                    aria-label={`${tri("ลบรายการ", "Remove line", "明細を削除")} ${line.lineNo}`}
                    onClick={() => onChange(renumber(lines.filter((_, position) => position !== index)))}
                  >
                    <NamedIcon name="trash-2" className="size-4" />
                  </Button>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                <label className="col-span-2 grid gap-1 text-xs sm:col-span-4">
                  {tri("รายละเอียด", "Description", "品名")}
                  <Input maxLength={500} disabled={disabled} value={line.description} onChange={(event) => update(index, { description: event.target.value })} />
                </label>
                <label className="col-span-2 grid gap-1 text-xs">
                  {tri("รหัส", "Item code", "品番")}
                  <Input maxLength={200} disabled={disabled} value={line.itemCode} onChange={(event) => update(index, { itemCode: event.target.value })} />
                </label>
                <label className="grid gap-1 text-xs">
                  {tri("จำนวน", "Qty", "数量")}
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0.0001"
                    step="1"
                    disabled={disabled}
                    value={shownNumber(line.qty)}
                    onChange={(event) => update(index, { qty: numberInput(event.target.value) })}
                  />
                </label>
                <label className="grid gap-1 text-xs">
                  {tri("หน่วย", "Unit", "単位")}
                  <Input maxLength={50} disabled={disabled} value={line.unit} onChange={(event) => update(index, { unit: event.target.value })} />
                </label>
                <label className="grid gap-1 text-xs sm:col-span-2">
                  {tri("ราคาต่อหน่วย", "Unit price", "単価")}
                  <Input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    disabled={disabled}
                    value={shownNumber(line.unitPrice)}
                    onChange={(event) => update(index, { unitPrice: numberInput(event.target.value) })}
                  />
                </label>
                <div className="grid gap-1 text-xs">
                  <span>{tri("สกุลเงิน", "Currency", "通貨")}</span>
                  <OptionSelect
                    ariaLabel={`${tri("สกุลเงิน", "Currency", "通貨")} ${line.lineNo}`}
                    value={line.currency}
                    options={CURRENCIES.map((value) => ({ value, label: value }))}
                    required
                    disabled={disabled}
                    onChange={(next) => update(index, { currency: String(next ?? currency) })}
                  />
                </div>
                <label className="grid gap-1 text-xs">
                  {tri("ยี่ห้อ", "Brand", "ブランド")}
                  <Input maxLength={100} disabled={disabled} value={line.brand} onChange={(event) => update(index, { brand: event.target.value })} />
                </label>
              </div>
              {match ? (
                <p className="text-muted-foreground text-xs">
                  {tri("ราคาเดิม", "Earlier price", "過去の価格")}: {money(match.unitCost)} ({match.sourceNumber}){change === null ? "" : ` · ${change >= 0 ? "+" : ""}${change.toFixed(1)}%`}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
      {incomplete ? (
        <p className="text-xs font-medium text-amber-800">
          {tri(`${incomplete} รายการยังไม่มีชื่อหรือราคา`, `${incomplete} line(s) have no name or price yet.`, `${incomplete}行に品名か価格がありません。`)}
        </p>
      ) : null}
      <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={disabled} onClick={() => onChange([...lines, blankQuotationLine(lines.length + 1, currency)])}>
        <NamedIcon name="plus" className="size-4" />
        {lines.length ? tri("เพิ่มรายการ", "Add line", "明細を追加") : tri("เพิ่มรายการราคาแรก", "Add the first price line", "最初の価格明細を追加")}
      </Button>
    </section>
  );
}

type HeaderState = {
  supplierId: number;
  newSupplierName: string;
  supplierReference: string;
  receivedDate: string;
  validUntil: string;
  currency: Currency;
  amount: string;
  thbRate: string;
  inquiryId: string;
  sourceUrl: string;
};

function headerProblems(state: HeaderState, tri: Tri, opts: { needsFile?: boolean; hasFile?: boolean; isReference?: boolean }): Record<string, string> {
  const found: Record<string, string> = {};
  if (opts.needsFile && !opts.hasFile) found.file = tri("เลือกไฟล์ใบเสนอราคา", "Choose the quotation file.", "見積ファイルを選択してください。");
  if (!state.supplierId && !state.newSupplierName.trim())
    found.supplierId = tri("เลือกผู้ขาย หรือพิมพ์ชื่อผู้ขายใหม่", "Choose the supplier, or type a new supplier's name.", "仕入先を選ぶか新しい仕入先名を入力してください。");
  if (!state.receivedDate) found.receivedDate = tri("ใส่วันที่ได้รับ", "Enter the received date.", "受領日を入力してください。");
  if (!state.validUntil) found.validUntil = tri("ใส่วันหมดอายุ", "Enter the valid-until date.", "有効期限を入力してください。");
  else if (state.receivedDate && state.validUntil < state.receivedDate)
    found.validUntil = tri("วันหมดอายุต้องไม่ก่อนวันที่ได้รับ", "Valid until cannot be before the received date.", "有効期限は受領日より前にできません。");
  const amount = Number(state.amount);
  if (!state.amount.trim() || !Number.isFinite(amount) || amount <= 0)
    found.amount = tri("ใส่ยอดใบเสนอราคา (มากกว่า 0)", "Enter the quotation total (more than 0).", "見積合計（0より大きい）を入力してください。");
  if (thbRateInvalid(state.currency, state.thbRate)) found.thbRate = tri("ใส่อัตราแลกเปลี่ยนเป็นบาท", "Enter the baht rate.", "バーツ換算レートを入力してください。");
  if (opts.isReference && !/^https?:\/\/[^\s<>"']+$/i.test(state.sourceUrl.trim()))
    found.sourceUrl = tri("ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://", "The link must start with http:// or https://", "リンクは http:// または https:// で始めてください。");
  return found;
}

function HeaderFields({
  formId,
  state,
  set,
  errors,
  suppliers,
  inquiryOptions,
  inquiriesFailed,
  confidenceHint,
  busy,
  isReference,
  allowNewSupplier,
}: {
  formId: string;
  state: HeaderState;
  set: (patch: Partial<HeaderState>) => void;
  errors: Record<string, string>;
  suppliers: BootstrapData["suppliers"];
  inquiryOptions: { value: string; label: string; detail: string }[];
  inquiriesFailed: boolean;
  confidenceHint: (key: string) => string | undefined;
  busy: boolean;
  isReference?: boolean;
  allowNewSupplier?: boolean;
}) {
  const tri = useTri();
  const id = (key: string) => `${formId}-${key}`;
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
      <KitField id={id("supplierId")} label={tri("ผู้ขาย", "Supplier", "仕入先")} required error={errors.supplierId} guide="quote.supplier">
        <SupplierPicker
          id={id("supplierId")}
          value={state.supplierId || undefined}
          suppliers={suppliers}
          required
          invalid={Boolean(errors.supplierId)}
          describedBy={errors.supplierId ? `${id("supplierId")}-error` : undefined}
          disabled={busy}
          ariaLabel={tri("ผู้ขาย", "Supplier", "仕入先")}
          onChange={(supplierId) => set({ supplierId: supplierId ?? 0, ...(supplierId ? { newSupplierName: "" } : {}) })}
        />
        {allowNewSupplier && !state.supplierId ? (
          <Input
            aria-label={tri("ชื่อผู้ขายใหม่", "New supplier's name", "新しい仕入先名")}
            placeholder={tri("ไม่มีในทะเบียน? พิมพ์ชื่อผู้ขายใหม่", "Not in the register? Type the new supplier's name", "登録にない場合は新しい仕入先名を入力")}
            maxLength={200}
            disabled={busy}
            value={state.newSupplierName}
            onChange={(event) => set({ newSupplierName: event.target.value })}
          />
        ) : null}
      </KitField>
      <KitField id={id("supplierReference")} label={tri("เลขที่ใบเสนอราคาของผู้ขาย", "Supplier's quotation number", "仕入先の見積番号")} hint={confidenceHint("quotationNumber")}>
        <Input
          id={id("supplierReference")}
          maxLength={200}
          disabled={busy}
          placeholder="QT-2609-001"
          value={state.supplierReference}
          onChange={(event) => set({ supplierReference: event.target.value })}
        />
      </KitField>
      <KitField
        id={id("inquiryId")}
        label={tri("Inquiry ที่เกี่ยวข้อง", "Related inquiry", "関連する引合")}
        hint={
          inquiriesFailed
            ? tri("โหลดรายการ Inquiry ไม่สำเร็จ", "The inquiry list could not be loaded.", "引合一覧を読み込めませんでした。")
            : tri("ผูกแล้วใบนี้จะขึ้นในแท็บเพิ่มรายการของ Estimate นั้น", "Linked, it shows in that estimate's add-items dialog.", "紐付けると、その見積の明細追加に表示されます。")
        }
        guide="quote.inquiry"
      >
        <EntityPicker
          id={id("inquiryId")}
          value={state.inquiryId}
          options={inquiryOptions}
          ariaLabel={tri("Inquiry ที่เกี่ยวข้อง", "Related inquiry", "関連する引合")}
          placeholder={tri("ยังไม่ผูก", "Not linked", "未紐付け")}
          clearable
          disabled={busy}
          onChange={(next) => set({ inquiryId: next })}
        />
      </KitField>
      <KitField id={id("currency")} label={tri("สกุลเงิน", "Currency", "通貨")} required>
        <OptionSelect
          id={id("currency")}
          ariaLabel={tri("สกุลเงิน", "Currency", "通貨")}
          value={state.currency}
          options={CURRENCIES.map((value) => ({ value, label: value }))}
          required
          disabled={busy}
          onChange={(next) => set({ currency: (next ?? "THB") as Currency })}
        />
      </KitField>
      <KitField id={id("receivedDate")} label={tri("วันที่ได้รับ", "Received date", "受領日")} required hint={confidenceHint("receivedDate")} error={errors.receivedDate}>
        <Input
          id={id("receivedDate")}
          type="date"
          disabled={busy}
          aria-invalid={Boolean(errors.receivedDate) || undefined}
          value={state.receivedDate}
          onChange={(event) => set({ receivedDate: event.target.value, ...(event.target.value && state.validUntil < event.target.value ? { validUntil: addIsoDays(event.target.value, 30) } : {}) })}
        />
      </KitField>
      <KitField id={id("validUntil")} label={tri("ใช้ได้ถึง", "Valid until", "有効期限")} required hint={confidenceHint("validUntil")} error={errors.validUntil}>
        <Input
          id={id("validUntil")}
          type="date"
          min={state.receivedDate || undefined}
          disabled={busy}
          aria-invalid={Boolean(errors.validUntil) || undefined}
          aria-describedby={describedBy(id("validUntil"), confidenceHint("validUntil"), errors.validUntil)}
          value={state.validUntil}
          onChange={(event) => set({ validUntil: event.target.value })}
        />
      </KitField>
      <KitField id={id("amount")} label={tri("ยอดใบเสนอราคา", "Quotation total", "見積合計")} required hint={confidenceHint("totalAmount")} error={errors.amount}>
        <Input
          id={id("amount")}
          type="number"
          inputMode="decimal"
          min="0.0001"
          step="0.01"
          disabled={busy}
          aria-invalid={Boolean(errors.amount) || undefined}
          aria-describedby={describedBy(id("amount"), confidenceHint("totalAmount"), errors.amount)}
          value={state.amount}
          onChange={(event) => set({ amount: event.target.value })}
        />
      </KitField>
      <ThbRate id={id("thbRate")} currency={state.currency} date={state.receivedDate} value={state.thbRate} error={errors.thbRate} disabled={busy} onChange={(thbRate) => set({ thbRate })} />
      {isReference ? (
        <KitField id={id("sourceUrl")} label={tri("ลิงก์ที่มา", "Source link", "参照リンク")} required wide error={errors.sourceUrl}>
          <Input id={id("sourceUrl")} inputMode="url" maxLength={1000} disabled={busy} placeholder="https://..." value={state.sourceUrl} onChange={(event) => set({ sourceUrl: event.target.value })} />
        </KitField>
      ) : null}
    </div>
  );
}

function MismatchNotice({ lines, amount, onUse }: { lines: QuotationLineItem[]; amount: string; onUse: (total: string) => void }) {
  const tri = useTri();
  const parsed = Number(amount),
    total = quotationLinesTotal(lines);
  if (!(lines.length > 0 && parsed > 0 && Math.abs(total - parsed) > parsed * 0.01)) return null;
  return (
    <Notice tone="warning">
      {tri(
        `ผลรวมรายการ (${total.toLocaleString()}) ไม่ตรงกับยอดใบเสนอราคา (${parsed.toLocaleString()}) ต่างกันได้ถ้ามีค่าขนส่ง ส่วนลด หรือภาษี`,
        `The lines total (${total.toLocaleString()}) differs from the quotation total (${parsed.toLocaleString()}); freight, discount or tax can explain it.`,
        `明細合計（${total.toLocaleString()}）と見積合計（${parsed.toLocaleString()}）が異なります。運賃・値引・税の場合があります。`,
      )}{" "}
      <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => onUse(String(Number(total.toFixed(4))))}>
        {tri("ใช้ยอดรวมรายการ", "Use the lines total", "明細合計を使う")}
      </Button>
    </Notice>
  );
}

/* ------------------------------------------------------------------ upload */

export function QuotationUploadDialog({
  suppliers,
  defaultInquiry,
  onSave,
  onClose,
}: {
  suppliers: BootstrapData["suppliers"];
  defaultInquiry?: QuotationInquiry;
  /** Sends the upload; resolves when the quotation and its lines are stored. */
  onSave: (file: File, header: QuotationHeader) => Promise<string | void>;
  onClose: () => void;
}) {
  const tri = useTri();
  const formId = `quotation-${useId().replace(/:/g, "")}`;
  const { options, failed } = useInquiryOptions(defaultInquiry);
  const [state, setState] = useState<HeaderState>(() => ({
    supplierId: 0,
    newSupplierName: "",
    supplierReference: "",
    receivedDate: isoToday(),
    validUntil: addIsoDays(isoToday(), 30),
    currency: "THB",
    amount: "",
    thbRate: "",
    inquiryId: defaultInquiry ? String(defaultInquiry.id) : "",
    sourceUrl: "",
  }));
  const [lines, setLines] = useState<QuotationLineItem[]>([]);
  const [amountPinned, setAmountPinned] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [showPdf, setShowPdf] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseNote, setParseNote] = useState("");
  const [confidence, setConfidence] = useState<Record<string, "high" | "low" | "none">>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<CrmFailure | null>(null);
  const urlRef = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    [],
  );
  const set = (patch: Partial<HeaderState>) => {
    if ("amount" in patch) setAmountPinned(true);
    setState((current) => ({ ...current, ...patch }));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in patch))));
  };
  const applyLines = (next: QuotationLineItem[]) => {
    setLines(next);
    if (amountPinned) return;
    const total = quotationLinesTotal(next);
    setState((current) => ({ ...current, amount: total > 0 ? String(Number(total.toFixed(4))) : "" }));
  };
  const confidenceHint = (key: string) => {
    if (!Object.keys(confidence).length) return undefined;
    const level = confidence[key];
    return level === "high"
      ? tri("✓ อ่านจาก PDF ได้", "✓ Read from the PDF", "✓ PDFから読み取り")
      : level === "low"
        ? tri("⚠ ตรวจกับ PDF อีกครั้ง", "⚠ Check it against the PDF", "⚠ PDFと照合してください")
        : tri("ไม่พบใน PDF — กรอกเอง", "Not found in the PDF — enter it", "PDFにありません — 入力してください");
  };
  const parse = async (target: File) => {
    setParsing(true);
    setParseNote("");
    setConfidence({});
    try {
      const result = await parsePdfViaBackend(target);
      setConfidence(result.confidence ?? {});
      const matched = result.supplierName
        ? suppliers.find((supplier) => supplier.name.toLowerCase() === result.supplierName.toLowerCase().trim() || supplier.name.toLowerCase().includes(result.supplierName.toLowerCase().trim()))
        : undefined;
      setState((current) => ({
        ...current,
        supplierReference: result.quotationNumber || current.supplierReference,
        receivedDate: result.receivedDate || current.receivedDate,
        validUntil: result.validUntil || current.validUntil,
        currency: (result.currency as Currency) || current.currency,
        amount: result.totalAmount > 0 ? String(result.totalAmount) : current.amount,
        supplierId: matched ? matched.id : current.supplierId,
        newSupplierName: matched ? "" : result.supplierName || current.newSupplierName,
      }));
      if (result.totalAmount > 0) setAmountPinned(true);
      if (result.lines?.length) applyLines(result.lines.map((line, index) => ({ ...line, lineNo: index + 1, currency: line.currency || result.currency })));
      if (result.requiresOcr)
        setParseNote(
          tri("PDF เป็นไฟล์สแกน อ่านได้บางส่วน ตรวจทุกช่อง", "The PDF is a scan and was only partly read; check every field.", "スキャンPDFのため一部のみ読み取りました。全項目を確認してください。"),
        );
    } catch {
      // The parser is a separate service; when it is not running the person enters the details by hand.
      setParseNote(
        tri(
          "อ่าน PDF อัตโนมัติไม่ได้ (บริการอ่าน PDF ไม่พร้อม) กรอกรายละเอียดเองได้เลย",
          "The PDF could not be read automatically (the reader service is not available); enter the details by hand.",
          "PDFを自動で読めませんでした（読取サービス停止中）。手入力してください。",
        ),
      );
    } finally {
      setParsing(false);
    }
  };
  const choose = (selected: File | null) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setFile(selected);
    setErrors((current) => ({ ...current, file: "" }));
    if (selected?.name.toLowerCase().endsWith(".pdf")) {
      urlRef.current = URL.createObjectURL(selected);
      setPdfUrl(urlRef.current);
      setShowPdf(true);
      void parse(selected);
    } else {
      setPdfUrl(null);
      setShowPdf(false);
    }
  };
  const submit = async () => {
    if (busy) return;
    const found = headerProblems(state, tri, { needsFile: true, hasFile: Boolean(file) });
    setErrors(found);
    if (Object.keys(found).length) {
      setFailure({ key: tri("ตรวจช่องที่มีข้อความสีแดง", "Check the fields marked in red.", "赤で示した項目を確認してください。") });
      window.setTimeout(() => document.getElementById(`${formId}-${["file", "supplierId", "receivedDate", "validUntil", "amount", "thbRate"].find((key) => found[key])}`)?.focus(), 0);
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      const note = await onSave(file!, {
        ...state,
        amount: Number(state.amount),
        thbRate: thbRateOf(state.currency, state.thbRate),
        inquiryId: state.inquiryId ? Number(state.inquiryId) : null,
        lines,
      });
      if (note) setParseNote(note);
    } catch (error) {
      setFailure(failureOf(error, tri));
      setBusy(false);
    }
  };
  const dirty = Boolean(file) || lines.length > 0 || Boolean(state.supplierId || state.supplierReference || state.amount);
  return (
    <CrmDialog
      title={tri("อัปโหลดใบเสนอราคา", "Upload a quotation", "見積をアップロード")}
      description={tri(
        "เลือกไฟล์ก่อน PDF จะถูกอ่านอัตโนมัติเมื่อบริการพร้อม แล้วตรวจผู้ขาย วันที่ ยอด และรายการราคา",
        "Choose the file first; a PDF is read automatically when the reader service runs. Then check the supplier, dates, total and price lines.",
        "まずファイルを選びます。PDFは読取サービスがあれば自動で読み取ります。その後、仕入先・日付・合計・価格明細を確認します。",
      )}
      size="xl"
      dirty={dirty}
      busy={busy || parsing}
      failure={failure}
      onSubmit={() => void submit()}
      onClose={onClose}
      submitLabel={tri("อัปโหลดใบเสนอราคา", "Upload quotation", "見積をアップロード")}
      saveGuide="quote.save"
      fitVisibleViewport
      formId={formId}
    >
      <KitField
        id={`${formId}-file`}
        label={tri("ไฟล์ใบเสนอราคา", "Quotation file", "見積ファイル")}
        required
        hint={tri("PDF อ่านอัตโนมัติ · Excel CSV JPG PNG · ไม่เกิน 50 MB", "PDF is read automatically · Excel, CSV, JPG, PNG · up to 50 MB", "PDFは自動読取 · Excel・CSV・JPG・PNG · 50MBまで")}
        error={errors.file}
        guide="quote.file"
      >
        <Input
          id={`${formId}-file`}
          type="file"
          accept=".pdf,.xlsx,.xls,.csv,.jpg,.jpeg,.png"
          disabled={busy || parsing}
          aria-invalid={Boolean(errors.file) || undefined}
          aria-describedby={describedBy(`${formId}-file`, true, errors.file)}
          onChange={(event) => choose(event.target.files?.[0] ?? null)}
        />
      </KitField>
      {parsing ? (
        <p role="status" className="text-muted-foreground flex items-center gap-2 text-xs">
          <NamedIcon name="loader-circle" className="size-4 animate-spin" />
          {tri("กำลังอ่าน PDF…", "Reading the PDF…", "PDFを読み取り中…")}
        </p>
      ) : null}
      {parseNote ? <Notice tone="warning">{parseNote}</Notice> : null}
      {pdfUrl ? (
        <Collapsible open={showPdf} onOpenChange={setShowPdf}>
          <CollapsibleTrigger asChild>
            <Button type="button" variant="ghost" size="sm" className="-ml-2" aria-expanded={showPdf}>
              <NamedIcon name={showPdf ? "chevron-down" : "chevron-right"} className="size-4" />
              {tri("ดู PDF", "Show the PDF", "PDFを表示")}
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <iframe src={pdfUrl} title={tri("ตัวอย่าง PDF", "PDF preview", "PDFプレビュー")} className="h-[50vh] w-full rounded-md border" />
          </CollapsibleContent>
        </Collapsible>
      ) : null}
      <HeaderFields
        formId={formId}
        state={state}
        set={set}
        errors={errors}
        suppliers={suppliers}
        inquiryOptions={options}
        inquiriesFailed={failed}
        confidenceHint={confidenceHint}
        busy={busy}
        allowNewSupplier
      />
      <MismatchNotice lines={lines} amount={state.amount} onUse={(amount) => set({ amount })} />
      <LineCards lines={lines} currency={state.currency} disabled={busy} onChange={applyLines} />
    </CrmDialog>
  );
}

/* ------------------------------------------------------------------ edit (review and link) */

export function QuotationEditDialog({
  record,
  suppliers,
  lines: loadedLines,
  linesLoaded,
  linesError,
  onSave,
  onClose,
}: {
  record: SupplierQuotationRecord;
  suppliers: BootstrapData["suppliers"];
  lines: QuotationLineItem[];
  linesLoaded: boolean;
  linesError: string;
  onSave: (header: QuotationHeader) => Promise<void>;
  onClose: () => void;
}) {
  const tri = useTri();
  const formId = `quotation-edit-${useId().replace(/:/g, "")}`;
  const isReference = record.sourceKind === "WebReference";
  const linked = record.inquiryId ? { id: record.inquiryId, number: record.inquiryNumber ?? `#${record.inquiryId}`, projectName: record.projectName ?? "", customerName: "" } : undefined;
  const { options, failed } = useInquiryOptions(linked);
  const [start] = useState<HeaderState>(() => ({
    supplierId: record.supplierId,
    newSupplierName: "",
    supplierReference: record.supplierReference,
    receivedDate: record.receivedDate.slice(0, 10),
    validUntil: record.validUntil.slice(0, 10),
    currency: record.currency,
    amount: String(record.amount),
    thbRate: record.thbRate ? String(record.thbRate) : "",
    inquiryId: record.inquiryId ? String(record.inquiryId) : "",
    sourceUrl: record.sourceUrl,
  }));
  const [state, setState] = useState(start);
  const [lines, setLines] = useState<QuotationLineItem[] | null>(null);
  const shownLines = lines ?? loadedLines;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<CrmFailure | null>(
    linesError
      ? {
          key: tri("โหลดรายการราคาไม่สำเร็จ บันทึกได้เฉพาะหัวใบเสนอราคา", "The price lines could not be loaded; only the header can be saved.", "価格明細を読み込めませんでした。ヘッダーのみ保存できます。"),
          detail: linesError,
        }
      : null,
  );
  const set = (patch: Partial<HeaderState>) => {
    setState((current) => ({ ...current, ...patch }));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in patch))));
  };
  const submit = async () => {
    if (busy) return;
    const found = headerProblems(state, tri, { isReference });
    setErrors(found);
    if (Object.keys(found).length) {
      setFailure({ key: tri("ตรวจช่องที่มีข้อความสีแดง", "Check the fields marked in red.", "赤で示した項目を確認してください。") });
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      await onSave({
        ...state,
        amount: Number(state.amount),
        thbRate: thbRateOf(state.currency, state.thbRate),
        inquiryId: state.inquiryId ? Number(state.inquiryId) : null,
        sourceUrl: isReference ? state.sourceUrl.trim() : undefined,
        lines: shownLines,
      });
    } catch (error) {
      setFailure(failureOf(error, tri));
      setBusy(false);
    }
  };
  return (
    <CrmDialog
      title={`${tri("แก้ไข", "Edit", "編集")} ${record.quotationNumber}`}
      description={tri(
        "แก้หัวใบเสนอราคา ผูก Inquiry และแก้รายการราคา รายการที่บันทึกคือสิ่งที่เข้าคลังราคา",
        "Review the header, link the inquiry and correct the price lines; the saved lines are what the Price Library uses.",
        "ヘッダーの確認・引合の紐付け・価格明細の修正。保存した明細が価格ライブラリに入ります。",
      )}
      size="xl"
      dirty={JSON.stringify(state) !== JSON.stringify(start) || lines !== null}
      busy={busy}
      failure={failure}
      onSubmit={() => void submit()}
      onClose={onClose}
      submitLabel={tri("บันทึกการแก้ไข", "Save changes", "変更を保存")}
      saveGuide="quote.editSave"
      fitVisibleViewport
      formId={formId}
    >
      <HeaderFields
        formId={formId}
        state={state}
        set={set}
        errors={errors}
        suppliers={suppliers}
        inquiryOptions={options}
        inquiriesFailed={failed}
        confidenceHint={() => undefined}
        busy={busy}
        isReference={isReference}
      />
      <MismatchNotice lines={shownLines} amount={state.amount} onUse={(amount) => set({ amount })} />
      {linesLoaded ? (
        <LineCards lines={shownLines} currency={state.currency} disabled={busy} onChange={setLines} />
      ) : linesError ? null : (
        <p role="status" className="text-muted-foreground flex items-center gap-2 text-xs">
          <NamedIcon name="loader-circle" className="size-4 animate-spin" />
          {tri("กำลังโหลดรายการราคา…", "Loading the price lines…", "価格明細を読み込み中…")}
        </p>
      )}
    </CrmDialog>
  );
}
