"use client";
/*
 * Set price on @tomas-tc/ui (UX audit 2026-11-28, P1 "ความถูกต้องของแหล่งราคา").
 *
 * A set price replaces the prices of the chosen items, and saving it writes the set's supplier and quotation reference
 * onto every item. So the form shows where the items' prices come from today. When they come from more than one supplier
 * or quotation (an empty one counts), the supplier and reference start empty instead of copying the first row, each
 * source can be picked with one click, the items whose supplier or reference will change are listed, and Save asks for a
 * tick that the set's supplier and reference are right. Cancel writes nothing. EstimatePriceSetEditor.tsx sends the save.
 */
import { Button, Checkbox, Input, Label, NamedIcon, Notice, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@tomas-tc/ui";
import { useId, useMemo, useState } from "react";
import type { BootstrapData, EstimateCostItem } from "../api-client";
import { initialPriceSetSource, normalizePriceReference, priceSetChanges, priceSetSources } from "../../../lib/estimate-price-set-sources";
import type { CrmFailure } from "../production/crm-records";
import { CrmDialog } from "./CrmForms";
import { KitField, SupplierPicker, describedBy, failureOf, focusFirst, numberInput, shownNumber, useMoney, useTri } from "./EstimateKitParts";

export type PriceSetValues = {
  name: string;
  quantity: number;
  unitCost: number;
  supplierId: number;
  referenceNumber: string;
  components: { id: number; quantityPerSet: number; unit: string }[];
  newItems: { itemCode: string; description: string; quantityPerSet: number; unit: string }[];
  /** True when the items came from more than one source and the person ticked the confirmation. */
  confirmSourceChange: boolean;
};

const FIELD_ORDER = ["sources", "supplier", "reference", "confirm", "name", "price", "quantity"];

export function EstimatePriceSetDialog({
  members,
  header,
  suppliers,
  onSave,
  onClose,
}: {
  members: EstimateCostItem[];
  header?: EstimateCostItem;
  suppliers: BootstrapData["suppliers"];
  onSave: (values: PriceSetValues) => Promise<void>;
  onClose: () => void;
}) {
  const tri = useTri();
  const money = useMoney();
  const formId = `price-set-${useId().replace(/:/g, "")}`;
  const sources = useMemo(() => priceSetSources(members), [members]);
  const mixed = sources.length > 1;
  const start = useMemo(() => initialPriceSetSource(members, header), [members, header]);
  const piecesTotal = members.reduce((sum, line) => sum + (Number(line.lineTotal) || 0), 0);
  const [name, setName] = useState(header?.description ?? "");
  const [quantity, setQuantity] = useState<number>(Number(header?.quantity ?? 1));
  const [price, setPrice] = useState<number>(header ? Number(header.unitCost) : Math.round(piecesTotal * 10000) / 10000);
  const [supplier, setSupplier] = useState<number>(start.supplierId);
  const [reference, setReference] = useState(start.referenceNumber);
  const [confirmed, setConfirmed] = useState(false);
  const [components, setComponents] = useState(() => members.map((line) => ({ id: line.id, quantityPerSet: Number(line.quantityPerSet ?? line.quantity), unit: line.unit })));
  const [newItems, setNewItems] = useState<PriceSetValues["newItems"]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<CrmFailure | null>(null);
  const supplierName = (id: number | null) => (id ? (suppliers.find((item) => item.id === id)?.name ?? members.find((line) => line.supplierId === id)?.supplierName ?? `#${id}`) : null);
  const changes = supplier > 0 || reference.trim() ? priceSetChanges(members, supplier, reference) : [];
  const dirty =
    name !== (header?.description ?? "") ||
    supplier !== start.supplierId ||
    reference !== start.referenceNumber ||
    quantity !== Number(header?.quantity ?? 1) ||
    newItems.length > 0 ||
    components.some((row, index) => row.quantityPerSet !== Number(members[index]?.quantityPerSet ?? members[index]?.quantity) || row.unit !== members[index]?.unit);
  /* A confirmation belongs to the values it was given for: choosing another supplier or reference asks again. */
  const chooseSource = (nextSupplier: number, nextReference: string) => {
    setSupplier(nextSupplier);
    setReference(nextReference);
    setConfirmed(false);
    setErrors((current) => ({ ...current, supplier: "", reference: "", confirm: "" }));
  };
  const clear = (key: string) => setErrors((current) => (current[key] ? { ...current, [key]: "" } : current));

  const check = (): Record<string, string> => {
    const found: Record<string, string> = {};
    if (!(supplier > 0)) found.supplier = tri("เลือกผู้ขายที่เสนอราคาเซ็ตนี้", "Choose the supplier who quoted this set.", "このセットを見積もった仕入先を選択してください。");
    if (!reference.trim()) found.reference = tri("ใส่เลขที่ใบเสนอราคาของผู้ขาย", "Enter the supplier's quotation number.", "仕入先の見積番号を入力してください。");
    if (mixed && !confirmed)
      found.confirm = tri(
        "ติ๊กยืนยันผู้ขายและเลขใบเสนอราคาของทั้งเซ็ตก่อนบันทึก",
        "Tick to confirm the supplier and quotation reference for the whole set.",
        "セット全体の仕入先と見積番号を確認してチェックしてください。",
      );
    if (!name.trim()) found.name = tri("ตั้งชื่อเซ็ต", "Name the set.", "セット名を入力してください。");
    if (!(Number.isFinite(price) && price > 0 && price <= 1_000_000_000)) found.price = tri("ราคาต่อเซ็ตต้องมากกว่า 0", "The price per set must be more than 0.", "セット単価は0より大きくしてください。");
    if (!(Number.isInteger(quantity) && quantity > 0 && quantity <= 1_000_000))
      found.quantity = tri("จำนวนเซ็ตต้องเป็นจำนวนเต็มตั้งแต่ 1", "Sets must be a whole number from 1.", "セット数は1以上の整数にしてください。");
    const rowProblem = [...components, ...newItems].some(
      (row) => !(Number.isInteger(row.quantityPerSet) && row.quantityPerSet > 0 && row.quantityPerSet * quantity <= 1_000_000_000 && row.unit.trim()),
    );
    const newProblem = newItems.some((row) => !row.itemCode.trim() || !row.description.trim());
    if (rowProblem || newProblem)
      found.items = tri(
        "ทุกรายการในเซ็ตต้องมีจำนวนต่อเซ็ตเป็นจำนวนเต็มตั้งแต่ 1 และมีหน่วย รายการใหม่ต้องมีรหัสและรายละเอียด",
        "Every item in the set needs a whole quantity per set from 1 and a unit; a new item also needs a code and a description.",
        "セット内の各明細には1以上の整数のセット当たり数量と単位が必要です。新しい明細には品番と品名も必要です。",
      );
    return found;
  };

  const submit = async () => {
    if (busy) return;
    const found = check();
    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      setFailure({ key: tri("ตรวจช่องที่มีข้อความสีแดง", "Check the fields marked in red.", "赤で示した項目を確認してください。") });
      focusFirst(formId, FIELD_ORDER, found);
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      await onSave({ name: name.trim(), quantity, unitCost: price, supplierId: supplier, referenceNumber: reference.trim(), components, newItems, confirmSourceChange: mixed && confirmed });
    } catch (error) {
      setFailure(failureOf(error, tri));
      setBusy(false);
    }
  };

  const sourceLabel = (id: number | null, ref: string) => `${supplierName(id) ?? tri("ไม่ระบุผู้ขาย", "No supplier", "仕入先なし")} · ${ref || tri("ไม่มีเลขอ้างอิง", "No reference", "参照番号なし")}`;

  return (
    <CrmDialog
      title={header ? tri("แก้ไขราคาเซ็ต", "Edit set price", "セット価格を編集") : tri("รวมเป็นราคาเซ็ต", "Set price", "セット価格にまとめる")}
      description={tri(
        `ราคาเซ็ตแทนราคารายชิ้นของ ${members.length} รายการที่เลือก ไม่นับซ้ำ จำนวนด้านล่างเป็นจำนวนต่อ 1 เซ็ต`,
        `The set price replaces the prices of the ${members.length} chosen item(s), so nothing is counted twice. Quantities below are per set.`,
        `セット価格は選択した${members.length}件の単価を置き換え、二重計上しません。下の数量は1セット当たりです。`,
      )}
      size="xl"
      dirty={dirty}
      busy={busy}
      failure={failure}
      onReload={onClose}
      onSubmit={() => void submit()}
      onClose={onClose}
      submitLabel={tri("บันทึกเซ็ต", "Save set", "セットを保存")}
      saveGuide="estimate.priceSetSave"
      fitVisibleViewport
      formId={formId}
    >
      <section className="grid gap-3" data-guide="estimate.priceSetSources" aria-labelledby={`${formId}-sources-title`}>
        <h3 id={`${formId}-sources-title`} className="text-sm font-semibold">
          {tri("ราคามาจากไหน", "Where the price comes from", "価格の出所")}
        </h3>
        {mixed ? (
          <Notice tone="warning">
            <span className="block font-medium">
              {tri(
                `รายการที่เลือกมาจาก ${sources.length} แหล่งราคา (ผู้ขายหรือเลขใบเสนอราคาต่างกัน)`,
                `The chosen items come from ${sources.length} price sources (different suppliers or quotation references).`,
                `選択した明細は${sources.length}件の価格元（仕入先または見積番号が異なる）から来ています。`,
              )}
            </span>
            <span className="block text-xs">
              {tri(
                "เลือกผู้ขายและเลขใบเสนอราคาของทั้งเซ็ต รายการที่ต่างจากนี้จะถูกเปลี่ยนตามเซ็ตเมื่อบันทึก",
                "Choose the supplier and quotation reference for the whole set. Items that differ take the set's values when you save.",
                "セット全体の仕入先と見積番号を選んでください。異なる明細は保存時にセットの値になります。",
              )}
            </span>
          </Notice>
        ) : null}
        <ul className="grid gap-2" id={`${formId}-sources`} tabIndex={-1} aria-label={tri("แหล่งราคาของรายการที่เลือก", "Price sources of the chosen items", "選択した明細の価格元")}>
          {sources.map((source) => {
            const chosen = source.supplierId === (supplier || null) && source.referenceNumber === normalizePriceReference(reference);
            return (
              <li key={source.key} className={`flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm ${chosen ? "border-primary bg-primary/5" : ""}`}>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <strong className="truncate">{sourceLabel(source.supplierId, source.referenceNumber)}</strong>
                  <span className="text-muted-foreground truncate text-xs">
                    {tri(`${source.lineIds.length} รายการ`, `${source.lineIds.length} item(s)`, `${source.lineIds.length}件`)}: {source.itemCodes.join(", ")} · {money(source.total)}
                  </span>
                </span>
                {mixed && source.supplierId && source.referenceNumber && !chosen ? (
                  <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => chooseSource(source.supplierId ?? 0, source.referenceNumber)}>
                    {tri("ใช้แหล่งนี้", "Use this source", "この価格元を使う")}
                  </Button>
                ) : chosen ? (
                  <span className="text-primary text-xs font-medium">{tri("ใช้กับเซ็ต", "Used for the set", "セットに使用")}</span>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
          <KitField id={`${formId}-supplier`} label={tri("ผู้ขายของเซ็ต", "Supplier of the set", "セットの仕入先")} required error={errors.supplier}>
            <SupplierPicker
              id={`${formId}-supplier`}
              value={supplier}
              suppliers={suppliers}
              required
              invalid={Boolean(errors.supplier)}
              describedBy={errors.supplier ? `${formId}-supplier-error` : undefined}
              ariaLabel={tri("ผู้ขายของเซ็ต", "Supplier of the set", "セットの仕入先")}
              disabled={busy}
              onChange={(next) => chooseSource(next ?? 0, reference)}
            />
          </KitField>
          <KitField id={`${formId}-reference`} label={tri("เลขที่ใบเสนอราคา", "Quotation reference", "見積番号")} required error={errors.reference}>
            <Input
              id={`${formId}-reference`}
              maxLength={200}
              disabled={busy}
              aria-invalid={Boolean(errors.reference) || undefined}
              aria-describedby={describedBy(`${formId}-reference`, false, errors.reference)}
              value={reference}
              onChange={(event) => chooseSource(supplier, event.target.value)}
            />
          </KitField>
        </div>
        {changes.length ? (
          <div className="grid gap-1.5 rounded-md border border-dashed p-3" data-guide="estimate.priceSetChanges">
            <strong className="text-xs">
              {tri(
                `เมื่อบันทึก ${changes.length} รายการจะเปลี่ยนผู้ขายหรือเลขอ้างอิง`,
                `Saving changes the supplier or reference of ${changes.length} item(s)`,
                `保存すると${changes.length}件の仕入先または参照番号が変わります`,
              )}
            </strong>
            <ul className="grid gap-1 text-xs">
              {changes.slice(0, 12).map((change) => (
                <li key={change.lineId} className="flex flex-wrap gap-x-2">
                  <span className="font-medium">{change.itemCode}</span>
                  {change.supplierChanges ? (
                    <span>
                      {tri("ผู้ขาย", "Supplier", "仕入先")}: {supplierName(change.supplierFrom) ?? tri("ไม่ระบุ", "none", "なし")} → {supplierName(supplier || null) ?? tri("ไม่ระบุ", "none", "なし")}
                    </span>
                  ) : null}
                  {change.referenceChanges ? (
                    <span>
                      {tri("อ้างอิง", "Reference", "参照")}: {change.referenceFrom || tri("ไม่มี", "none", "なし")} → {reference.trim() || tri("ไม่มี", "none", "なし")}
                    </span>
                  ) : null}
                </li>
              ))}
              {changes.length > 12 ? <li className="text-muted-foreground">+{changes.length - 12}</li> : null}
            </ul>
          </div>
        ) : null}
        {mixed ? (
          <div className="grid gap-1">
            <div className="flex items-start gap-2">
              <Checkbox
                id={`${formId}-confirm`}
                checked={confirmed}
                disabled={busy}
                aria-invalid={Boolean(errors.confirm) || undefined}
                aria-describedby={describedBy(`${formId}-confirm`, false, errors.confirm)}
                onCheckedChange={(checked) => {
                  setConfirmed(checked === true);
                  clear("confirm");
                }}
              />
              <Label htmlFor={`${formId}-confirm`} className="leading-snug font-normal">
                {tri(
                  `ยืนยันว่าทั้ง ${members.length} รายการใช้ผู้ขายและเลขใบเสนอราคานี้`,
                  `I confirm all ${members.length} items use this supplier and quotation reference.`,
                  `${members.length}件すべてがこの仕入先と見積番号であることを確認しました。`,
                )}
              </Label>
            </div>
            {errors.confirm ? (
              <p id={`${formId}-confirm-error`} role="alert" className="text-destructive text-xs">
                {errors.confirm}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="grid gap-3 border-t pt-4" aria-labelledby={`${formId}-set-title`}>
        <h3 id={`${formId}-set-title`} className="text-sm font-semibold">
          {tri("ราคาเซ็ต", "Set price", "セット価格")}
        </h3>
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
          <KitField id={`${formId}-name`} label={tri("ชื่อเซ็ต", "Set name", "セット名")} required error={errors.name} wide>
            <Input
              id={`${formId}-name`}
              maxLength={500}
              disabled={busy}
              placeholder={tri("เช่น ชุดกล้อง Vision A", "e.g. Vision camera set A", "例：ビジョンカメラセットA")}
              aria-invalid={Boolean(errors.name) || undefined}
              aria-describedby={describedBy(`${formId}-name`, false, errors.name)}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                clear("name");
              }}
            />
          </KitField>
          <KitField id={`${formId}-price`} label={tri("ราคาต่อเซ็ต (บาท)", "Price per set (THB)", "セット単価（THB）")} required error={errors.price}>
            <Input
              id={`${formId}-price`}
              type="number"
              inputMode="decimal"
              min="0.0001"
              step="0.0001"
              disabled={busy}
              aria-invalid={Boolean(errors.price) || undefined}
              aria-describedby={describedBy(`${formId}-price`, false, errors.price)}
              value={shownNumber(price)}
              onChange={(event) => {
                setPrice(numberInput(event.target.value));
                clear("price");
              }}
            />
          </KitField>
          <KitField id={`${formId}-quantity`} label={tri("จำนวนเซ็ต", "Number of sets", "セット数")} required error={errors.quantity}>
            <Input
              id={`${formId}-quantity`}
              type="number"
              inputMode="numeric"
              min="1"
              step="1"
              disabled={busy}
              aria-invalid={Boolean(errors.quantity) || undefined}
              aria-describedby={describedBy(`${formId}-quantity`, false, errors.quantity)}
              value={shownNumber(quantity)}
              onChange={(event) => {
                setQuantity(numberInput(event.target.value));
                clear("quantity");
              }}
            />
          </KitField>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-md bg-muted/40 px-3 py-2 text-sm" data-guide="estimate.priceSetPreview">
          <dt className="text-muted-foreground">{tri("ราคารายชิ้นตอนนี้", "Item prices now", "現在の明細価格")}</dt>
          <dd className="text-right tabular-nums">{money(piecesTotal)}</dd>
          <dt className="text-muted-foreground">{tri("ราคาเซ็ตหลังบันทึก", "Set total after saving", "保存後のセット合計")}</dt>
          <dd className="text-right font-semibold tabular-nums">{money((Number.isFinite(price) ? price : 0) * (Number.isFinite(quantity) ? quantity : 0))}</dd>
          <dd className="text-muted-foreground col-span-2 text-xs">
            {tri(
              'รายการในเซ็ตจะแสดงเป็น 0 บาท "รวมในราคาเซ็ต" และยอดเซ็ตนับครั้งเดียว',
              'Items in the set show 0 THB "included in the set price"; the set total is counted once.',
              "セット内の明細は0 THB「セット価格に含む」と表示され、セット合計は1回だけ計上されます。",
            )}
          </dd>
        </dl>
      </section>

      <section className="grid gap-2 border-t pt-4" aria-labelledby={`${formId}-items-title`}>
        <h3 id={`${formId}-items-title`} className="text-sm font-semibold">
          {tri("รายการในเซ็ต", "Items in the set", "セット内の明細")}
        </h3>
        {errors.items ? (
          <p role="alert" className="text-destructive text-xs">
            {errors.items}
          </p>
        ) : null}
        <div className="min-w-0 overflow-x-auto">
          <Table aria-label={tri("รายการในเซ็ต", "Items in the set", "セット内の明細")}>
            <TableHeader>
              <TableRow>
                <TableHead>{tri("รายการ", "Item", "明細")}</TableHead>
                <TableHead className="w-28">{tri("จำนวน/เซ็ต", "Qty per set", "数量/セット")}</TableHead>
                <TableHead className="w-24">{tri("หน่วย", "Unit", "単位")}</TableHead>
                <TableHead className="w-24 text-right">{tri("จำนวนรวม", "Total qty", "合計数量")}</TableHead>
                <TableHead className="w-36 text-right">{tri("ราคาตอนนี้", "Price now", "現在の価格")}</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {members.map((line, index) => (
                <TableRow key={line.id}>
                  <TableCell className="min-w-48">
                    <span className="grid">
                      <strong className="font-mono text-xs">{line.itemCode}</strong>
                      <span className="text-muted-foreground text-xs">{line.description}</span>
                    </span>
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label={`${tri("จำนวนต่อเซ็ต", "Quantity per set", "セット当たり数量")} ${line.itemCode}`}
                      type="number"
                      inputMode="numeric"
                      min="1"
                      step="1"
                      disabled={busy}
                      value={shownNumber(components[index]!.quantityPerSet)}
                      onChange={(event) => setComponents((rows) => rows.map((row, i) => (i === index ? { ...row, quantityPerSet: numberInput(event.target.value) } : row)))}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label={`${tri("หน่วย", "Unit", "単位")} ${line.itemCode}`}
                      maxLength={50}
                      disabled={busy}
                      value={components[index]!.unit}
                      onChange={(event) => setComponents((rows) => rows.map((row, i) => (i === index ? { ...row, unit: event.target.value } : row)))}
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{(components[index]!.quantityPerSet || 0) * (quantity || 0)}</TableCell>
                  <TableCell className="text-right text-xs">
                    {header ? (
                      tri("รวมในราคาเซ็ต", "In the set price", "セット価格に含む")
                    ) : (
                      <span className="tabular-nums">
                        {money(Number(line.lineTotal) || 0)} → {tri("รวมในเซ็ต", "in the set", "セットに含む")}
                      </span>
                    )}
                  </TableCell>
                  <TableCell />
                </TableRow>
              ))}
              {newItems.map((row, index) => (
                <TableRow key={`new-${index}`}>
                  <TableCell className="min-w-48">
                    <span className="grid gap-1">
                      <Input
                        aria-label={`${tri("รหัสรายการใหม่", "New item code", "新しい品番")} ${index + 1}`}
                        placeholder={tri("รหัส", "Item code", "品番")}
                        maxLength={100}
                        disabled={busy}
                        value={row.itemCode}
                        onChange={(event) => setNewItems((rows) => rows.map((r, i) => (i === index ? { ...r, itemCode: event.target.value } : r)))}
                      />
                      <Input
                        aria-label={`${tri("รายละเอียดรายการใหม่", "New item description", "新しい品名")} ${index + 1}`}
                        placeholder={tri("รายละเอียด", "Description", "品名")}
                        maxLength={500}
                        disabled={busy}
                        value={row.description}
                        onChange={(event) => setNewItems((rows) => rows.map((r, i) => (i === index ? { ...r, description: event.target.value } : r)))}
                      />
                    </span>
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label={`${tri("จำนวนต่อเซ็ตของรายการใหม่", "New item quantity per set", "新しい明細のセット当たり数量")} ${index + 1}`}
                      type="number"
                      inputMode="numeric"
                      min="1"
                      step="1"
                      disabled={busy}
                      value={shownNumber(row.quantityPerSet)}
                      onChange={(event) => setNewItems((rows) => rows.map((r, i) => (i === index ? { ...r, quantityPerSet: numberInput(event.target.value) } : r)))}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label={`${tri("หน่วยของรายการใหม่", "New item unit", "新しい明細の単位")} ${index + 1}`}
                      maxLength={50}
                      disabled={busy}
                      value={row.unit}
                      onChange={(event) => setNewItems((rows) => rows.map((r, i) => (i === index ? { ...r, unit: event.target.value } : r)))}
                    />
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{(row.quantityPerSet || 0) * (quantity || 0)}</TableCell>
                  <TableCell className="text-right text-xs">{tri("รวมในราคาเซ็ต", "In the set price", "セット価格に含む")}</TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={busy}
                      aria-label={`${tri("ลบแถวใหม่", "Remove new row", "新しい行を削除")} ${index + 1}`}
                      onClick={() => setNewItems((rows) => rows.filter((_, i) => i !== index))}
                    >
                      <NamedIcon name="trash-2" className="size-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          disabled={busy || newItems.length + members.length >= 500}
          onClick={() => setNewItems((rows) => [...rows, { itemCode: "", description: "", quantityPerSet: 1, unit: "Pcs" }])}
        >
          <NamedIcon name="plus" className="size-4" />
          {tri("เพิ่มรายการในเซ็ต", "Add an item to the set", "セットに明細を追加")}
        </Button>
        <p className="text-muted-foreground text-xs">
          {tri(
            "รายการใหม่รวมอยู่ในราคาเซ็ตเดิม ถ้าผู้ขายเปลี่ยนราคา ให้แก้ราคาต่อเซ็ตด้านบนด้วย",
            "A new item is included in the set price. If the supplier's price changes, update the price per set above.",
            "新しい明細はセット価格に含まれます。仕入先の価格が変わった場合は上のセット単価も更新してください。",
          )}
        </p>
      </section>
    </CrmDialog>
  );
}
