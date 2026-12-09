"use client";
/*
 * Create, copy and edit a Module Template on @tomas-tc/ui (owner follow-up 2026-11-28: the main forms of the Estimating
 * pages use the kit). One dialog like the CRM forms: the set's name, code, category and project type first, then the
 * items of ONE set as cards (code, description, quantity per set, unit and reference price first; brand, model,
 * specification, supplier and remark under "More"), then whether the template is ready to use. A card fits a phone; a
 * removed item can be put back; Save checks the form and says what to fix next to the field. The request is the one
 * the API has always taken (ModuleTemplateScreens.tsx sends it).
 */
import { Button, Collapsible, CollapsibleContent, CollapsibleTrigger, Input, Label, NamedIcon, Notice, OptionSelect, RadioGroup, RadioGroupItem, Textarea } from "@tomas-tc/ui";
import { useEffect, useId, useState } from "react";
import { listLaborPackages, type BootstrapData, type ModuleTemplateDetail, type ModuleTemplateInput, type ModuleTemplateLaborPackage, type ModuleTemplateLineInput } from "../api-client";
import { validCostItemNumbers } from "../../../lib/cost-item-validation";
import type { CrmFailure } from "../production/crm-records";
import { CrmDialog } from "./CrmForms";
import { KitField, SupplierPicker, describedBy, failureOf, numberInput, shownNumber, useMoney, useTri } from "./EstimateKitParts";

const PROJECT_TYPES = ["Automation", "IoT", "PLC", "Software", "Electrical", "Mechanical", "Robot", "AMR", "Auto Warehouse", "WMS", "WCS", "Traceability", "Vision", "Data Collection", "Other"];
const newLine = (categoryCode: string): ModuleTemplateLineInput => ({
  categoryCode,
  itemCode: "",
  description: "",
  quantityPerModule: 1,
  unit: "Set",
  referenceUnitCost: 0,
  referencePriceSource: "Manual Estimate",
});
type Row = { key: number; value: ModuleTemplateLineInput };

export function ModuleTemplateDialog({
  template,
  duplicate,
  suppliers,
  canPublish = false,
  categories,
  units,
  priceSources,
  onClose,
  onSave,
}: {
  template?: ModuleTemplateDetail;
  duplicate?: boolean;
  suppliers: BootstrapData["suppliers"];
  canPublish?: boolean;
  categories: ReadonlyArray<readonly [string, string]>;
  units: readonly string[];
  priceSources: readonly string[];
  onClose: () => void;
  onSave: (input: ModuleTemplateInput) => Promise<void>;
}) {
  const tri = useTri();
  const money = useMoney();
  const formId = `template-${useId().replace(/:/g, "")}`;
  const isEdit = Boolean(template && !duplicate);
  const [start] = useState(() => ({
    code: isEdit
      ? template!.code
      : `TPL-${Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase()}`,
    name: template ? `${template.name}${duplicate ? tri(" (สำเนา)", " (copy)", "（コピー）") : ""}`.slice(0, 200) : "",
    categoryCode: template?.categoryCode ?? "01",
    projectType: template?.projectType ?? "",
    description: duplicate && template ? `Source: ${template.code} R${template.revision}\n${template.description ?? ""}`.slice(0, 1000) : (template?.description ?? ""),
    status: isEdit ? template!.status : "Draft",
    laborPackageId: template?.laborPackage?.id ?? null,
  }));
  /* Labor packages the template may bring with it (phase 2 of the library merge, owner 2026-12-09): any that is not
     retired, so a draft package can be prepared alongside; the estimate offers it once it is published. */
  const [laborPackages, setLaborPackages] = useState<ModuleTemplateLaborPackage[]>(() => (template?.laborPackage ? [template.laborPackage] : []));
  const [laborPackagesFailed, setLaborPackagesFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void Promise.all([listLaborPackages({ status: "Active", pageSize: 200 }), listLaborPackages({ status: "Draft", pageSize: 200 })])
      .then((pages) => {
        if (!live) return;
        const found = pages.flatMap((page) => page.items.map(({ id, code, name, status }) => ({ id, code, name, status })));
        setLaborPackages((current) => [...current.filter((known) => !found.some((item) => item.id === known.id)), ...found]);
      })
      .catch(() => {
        if (live) setLaborPackagesFailed(true);
      });
    return () => {
      live = false;
    };
  }, []);
  const [form, setForm] = useState(start);
  const [lines, setLines] = useState<Row[]>(() => (template?.lines ?? [newLine("01")]).map((line, index) => ({ key: index, value: { ...line } })));
  const [startLines] = useState(() => JSON.stringify(lines.map((row) => row.value)));
  const [nextKey, setNextKey] = useState(lines.length);
  const [removed, setRemoved] = useState<{ index: number; row: Row } | null>(null);
  const [open, setOpen] = useState<number[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<CrmFailure | null>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(start) || JSON.stringify(lines.map((row) => row.value)) !== startLines;
  const total = lines.reduce(
    (sum, row) => sum + (Number.isFinite(row.value.quantityPerModule) ? row.value.quantityPerModule : 0) * (Number.isFinite(row.value.referenceUnitCost ?? 0) ? (row.value.referenceUnitCost ?? 0) : 0),
    0,
  );
  const patch = (next: Partial<typeof form>) => {
    setForm((current) => ({ ...current, ...next }));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in next))));
  };
  const updateLine = (key: number, change: Partial<ModuleTemplateLineInput>) => {
    setLines((current) => current.map((row) => (row.key === key ? { ...row, value: { ...row.value, ...change } } : row)));
    setErrors((current) => (current[`line-${key}`] ? Object.fromEntries(Object.entries(current).filter(([name]) => name !== `line-${key}`)) : current));
  };

  const submit = async () => {
    if (busy) return;
    const found: Record<string, string> = {};
    if (!form.name.trim()) found.name = tri("ตั้งชื่อ Template", "Name the template.", "テンプレート名を入力してください。");
    if (!/^[A-Z0-9][A-Z0-9._/-]*$/.test(form.code.trim().toUpperCase()))
      found.code = tri("รหัสเริ่มด้วย A–Z หรือ 0–9 และใช้ได้เฉพาะ A–Z 0–9 . _ / -", "Start with A–Z or 0–9 and use only A–Z, 0–9, . _ / -", "A–Zまたは0–9で始め、A–Z・0–9・. _ / - のみ使用してください。");
    if (!lines.length) found.lines = tri("เพิ่มอย่างน้อย 1 รายการ", "Add at least one item.", "明細を1件以上追加してください。");
    for (const row of lines) {
      const value = row.value;
      if (!value.itemCode.trim() || !value.description.trim() || !value.unit.trim())
        found[`line-${row.key}`] = tri("ใส่รหัส รายละเอียด และหน่วย", "Enter the code, description and unit.", "品番・品名・単位を入力してください。");
      else if (!validCostItemNumbers(value.quantityPerModule, value.referenceUnitCost ?? 0))
        found[`line-${row.key}`] = tri(
          "จำนวนต่อชุดต้องมากกว่า 0 ราคาไม่ติดลบ ทศนิยมไม่เกิน 4 ตำแหน่ง",
          "Quantity per set above 0, price not negative, up to 4 decimals.",
          "セット当たり数量は0超、価格は負でなく小数4桁まで。",
        );
    }
    setErrors(found);
    if (Object.keys(found).length) {
      setFailure({ key: tri("ตรวจช่องที่มีข้อความสีแดง", "Check the fields marked in red.", "赤で示した項目を確認してください。") });
      const first = ["name", "code"].find((key) => found[key]) ?? Object.keys(found)[0]!;
      window.setTimeout(() => document.getElementById(`${formId}-${first}`)?.focus(), 0);
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      await onSave({
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        categoryCode: form.categoryCode,
        projectType: form.projectType,
        description: form.description.trim(),
        status: form.status,
        laborPackageId: form.laborPackageId,
        lines: lines.map(({ value }) => ({ ...value, itemCode: value.itemCode.trim(), description: value.description.trim(), unit: value.unit.trim() })),
      });
    } catch (error) {
      setFailure(failureOf(error, tri));
      setBusy(false);
    }
  };

  const id = (key: string) => `${formId}-${key}`;
  return (
    <CrmDialog
      title={
        isEdit
          ? tri("แก้ไข Template", "Edit template", "テンプレートを編集")
          : duplicate
            ? tri("คัดลอกเป็น Template ใหม่", "Copy as a new template", "新しいテンプレートとしてコピー")
            : tri("สร้าง Template ใหม่", "Create a template", "テンプレートを作成")
      }
      description={tri(
        "กำหนดรายการต่อ 1 ชุด ตอนใช้ใน Estimate เลือกจำนวนชุดได้",
        "Define the items of ONE set; an estimate chooses how many sets.",
        "1セット分の明細を定義します。見積でセット数を選びます。",
      )}
      size="xl"
      dirty={dirty}
      busy={busy}
      failure={failure}
      onSubmit={() => void submit()}
      onClose={onClose}
      submitLabel={form.status === "Draft" ? tri("บันทึกฉบับร่าง", "Save draft", "下書き保存") : tri("บันทึกพร้อมใช้งาน", "Save as ready to use", "使用可で保存")}
      saveGuide="template.save"
      fitVisibleViewport
      formId={formId}
    >
      <section className="grid gap-3" aria-labelledby={id("set-title")}>
        <h3 id={id("set-title")} className="text-sm font-semibold">
          {tri("1. ข้อมูลชุด", "1. The set", "1. セット情報")}
        </h3>
        <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
          <KitField id={id("name")} label={tri("ชื่อ Template", "Template name", "テンプレート名")} required error={errors.name} guide="template.name">
            <Input
              id={id("name")}
              maxLength={200}
              disabled={busy}
              placeholder={tri("เช่น ชุด PLC ควบคุมสายพาน", "e.g. Conveyor PLC set", "例：コンベアPLCセット")}
              aria-invalid={Boolean(errors.name) || undefined}
              aria-describedby={describedBy(id("name"), false, errors.name)}
              value={form.name}
              onChange={(event) => patch({ name: event.target.value })}
            />
          </KitField>
          <KitField
            id={id("code")}
            label={tri("รหัส Template", "Template code", "テンプレートコード")}
            required
            hint={tri("ระบบตั้งให้แล้ว เปลี่ยนได้", "Suggested; you may change it.", "自動設定。変更できます。")}
            error={errors.code}
          >
            <Input
              id={id("code")}
              maxLength={40}
              disabled={busy || isEdit}
              aria-invalid={Boolean(errors.code) || undefined}
              aria-describedby={describedBy(id("code"), true, errors.code)}
              value={form.code}
              onChange={(event) => patch({ code: event.target.value.toUpperCase() })}
            />
          </KitField>
          <KitField id={id("categoryCode")} label={tri("หมวดหลัก", "Main category", "主カテゴリ")}>
            <OptionSelect
              id={id("categoryCode")}
              ariaLabel={tri("หมวดหลัก", "Main category", "主カテゴリ")}
              value={form.categoryCode}
              options={categories.map(([code, name]) => ({ value: code, label: `${code} ${name}` }))}
              required
              disabled={busy}
              onChange={(next) => patch({ categoryCode: String(next ?? "01") })}
            />
          </KitField>
          <KitField id={id("projectType")} label={tri("ประเภทโครงการ", "Project type", "案件種別")}>
            <OptionSelect
              id={id("projectType")}
              ariaLabel={tri("ประเภทโครงการ", "Project type", "案件種別")}
              value={form.projectType || null}
              options={PROJECT_TYPES.map((type) => ({ value: type, label: type }))}
              clearable
              disabled={busy}
              placeholder={tri("ไม่ระบุ", "Not set", "未指定")}
              onChange={(next) => patch({ projectType: next == null ? "" : String(next) })}
            />
          </KitField>
          <KitField
            id={id("laborPackage")}
            label={tri("ชุดค่าแรงที่ใช้คู่กัน", "Labor package that goes with it", "一緒に使う工数パッケージ")}
            hint={
              laborPackagesFailed
                ? tri("โหลดรายการชุดค่าแรงไม่สำเร็จ ลองเปิดหน้าต่างนี้ใหม่", "The labor packages could not be loaded; open this window again.", "工数パッケージを読み込めませんでした。開き直してください。")
                : tri(
                    "เลือกไว้แล้ว ตอนใส่ Template นี้เข้า Estimate จะเพิ่มกิจกรรมค่าแรงของชุดนี้ให้ด้วยในคลิกเดียว",
                    "When this template is added to an estimate, the package's labour activities can go in with it in the same step.",
                    "このテンプレートを見積に追加するとき、パッケージの工数作業も同時に追加できます。",
                  )
            }
            wide
            guide="template.labor"
          >
            <OptionSelect
              id={id("laborPackage")}
              ariaLabel={tri("ชุดค่าแรงที่ใช้คู่กัน", "Labor package that goes with it", "一緒に使う工数パッケージ")}
              value={form.laborPackageId === null ? null : String(form.laborPackageId)}
              options={laborPackages.map((item) => ({
                value: String(item.id),
                label: `${item.code} · ${item.name}${item.status === "Active" ? "" : ` (${item.status === "Draft" ? tri("ฉบับร่าง", "draft", "下書き") : tri("เลิกใช้งาน", "retired", "廃止")})`}`,
              }))}
              clearable
              disabled={busy}
              placeholder={tri("ไม่มี — Template นี้ไม่มีค่าแรง", "None — this template brings no labour", "なし（工数なし）")}
              onChange={(next) => patch({ laborPackageId: next == null ? null : Number(next) })}
            />
          </KitField>
          <KitField id={id("description")} label={tri("ใช้กับงานแบบไหน", "What it is for", "用途")} wide>
            <Textarea id={id("description")} rows={2} maxLength={1000} disabled={busy} value={form.description} onChange={(event) => patch({ description: event.target.value })} />
          </KitField>
        </div>
      </section>

      <section className="grid gap-2 border-t pt-4" aria-labelledby={id("items-title")} data-guide="template.items">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={id("items-title")} className="text-sm font-semibold">
            {tri("2. รายการต่อ 1 ชุด", "2. Items in one set", "2. 1セット分の明細")}
          </h3>
          <span className="text-muted-foreground text-xs" aria-live="polite">
            {tri(`${lines.length} รายการ · ${money(total)} ต่อชุด`, `${lines.length} item(s) · ${money(total)} per set`, `${lines.length}件 · 1セット ${money(total)}`)}
          </span>
        </div>
        <p className="text-muted-foreground text-xs">
          {tri(
            "จำนวนคือจำนวนต่อ 1 ชุด เช่น Sensor 4 ตัว × 3 ชุด = 12 ตัว โมดูลและผู้รับผิดชอบกำหนดตอนนำไปใช้",
            "Quantities are per set: 4 sensors × 3 sets = 12. The module and owner are set when it is applied.",
            "数量は1セット当たり：センサー4個×3セット=12個。モジュールと担当は適用時に決めます。",
          )}
        </p>
        {errors.lines ? (
          <p role="alert" className="text-destructive text-xs">
            {errors.lines}
          </p>
        ) : null}
        {removed ? (
          <Notice tone="info">
            {tri("นำรายการออกแล้ว", "Item removed.", "明細を外しました。")}{" "}
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0"
              onClick={() => {
                const restored = [...lines];
                restored.splice(removed.index, 0, removed.row);
                setLines(restored);
                setRemoved(null);
              }}
            >
              {tri("เลิกทำ", "Undo", "元に戻す")}
            </Button>
          </Notice>
        ) : null}
        <ol className="grid gap-2">
          {lines.map((row, index) => {
            const value = row.value;
            const lineId = `${formId}-line-${row.key}`;
            const error = errors[`line-${row.key}`];
            const more = open.includes(row.key);
            return (
              <li
                key={row.key}
                id={`${formId}-line-${row.key}`}
                tabIndex={-1}
                className={`grid gap-2 rounded-md border p-3 ${error ? "border-destructive" : ""}`}
                aria-label={`${tri("รายการ", "Item", "明細")} ${index + 1}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="text-xs">
                    {tri("รายการ", "Item", "明細")} {index + 1}
                  </strong>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={busy}
                    aria-label={`${tri("นำรายการออก", "Remove item", "明細を外す")} ${index + 1}`}
                    onClick={() => {
                      setRemoved({ index, row });
                      setLines(lines.filter((line) => line.key !== row.key));
                    }}
                  >
                    <NamedIcon name="trash-2" className="size-4" />
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                  <label className="col-span-2 grid gap-1 text-xs sm:col-span-2">
                    {tri("รหัส", "Item code", "品番")} *
                    <Input
                      maxLength={100}
                      disabled={busy}
                      aria-invalid={(error && !value.itemCode.trim()) || undefined}
                      aria-describedby={error ? `${lineId}-error` : undefined}
                      value={value.itemCode}
                      onChange={(event) => updateLine(row.key, { itemCode: event.target.value })}
                    />
                  </label>
                  <label className="col-span-2 grid gap-1 text-xs sm:col-span-4">
                    {tri("รายละเอียด", "Description", "品名")} *
                    <Input
                      maxLength={500}
                      disabled={busy}
                      aria-invalid={(error && !value.description.trim()) || undefined}
                      aria-describedby={error ? `${lineId}-error` : undefined}
                      value={value.description}
                      onChange={(event) => updateLine(row.key, { description: event.target.value })}
                    />
                  </label>
                  <label className="grid gap-1 text-xs">
                    {tri("จำนวน/ชุด", "Qty per set", "数量/セット")} *
                    <Input
                      type="number"
                      inputMode="decimal"
                      min="0.0001"
                      step="0.0001"
                      disabled={busy}
                      value={shownNumber(value.quantityPerModule)}
                      onChange={(event) => updateLine(row.key, { quantityPerModule: numberInput(event.target.value) })}
                    />
                  </label>
                  <div className="grid gap-1 text-xs">
                    <span>{tri("หน่วย", "Unit", "単位")} *</span>
                    <OptionSelect
                      ariaLabel={`${tri("หน่วย", "Unit", "単位")} ${index + 1}`}
                      value={value.unit}
                      options={[...new Set([value.unit, ...units].filter(Boolean))].map((unit) => ({ value: unit, label: unit }))}
                      required
                      disabled={busy}
                      onChange={(next) => updateLine(row.key, { unit: next == null ? "" : String(next) })}
                    />
                  </div>
                  <label className="grid gap-1 text-xs sm:col-span-2">
                    {tri("ราคาอ้างอิง/หน่วย (บาท)", "Reference unit price (THB)", "参考単価（THB）")}
                    <Input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.0001"
                      disabled={busy}
                      value={shownNumber(value.referenceUnitCost ?? 0)}
                      onChange={(event) => updateLine(row.key, { referenceUnitCost: numberInput(event.target.value) })}
                    />
                  </label>
                  <div className="grid gap-1 text-xs sm:col-span-2">
                    <span>{tri("แหล่งราคา", "Price source", "価格元")}</span>
                    <OptionSelect
                      ariaLabel={`${tri("แหล่งราคา", "Price source", "価格元")} ${index + 1}`}
                      value={value.referencePriceSource || null}
                      options={[...new Set([value.referencePriceSource ?? "", ...priceSources].filter(Boolean))].map((source) => ({ value: source, label: source }))}
                      clearable
                      disabled={busy}
                      onChange={(next) => updateLine(row.key, { referencePriceSource: next == null ? "" : String(next) })}
                    />
                  </div>
                </div>
                {error ? (
                  <p id={`${lineId}-error`} role="alert" className="text-destructive text-xs">
                    {error}
                  </p>
                ) : null}
                <Collapsible open={more} onOpenChange={(next) => setOpen((current) => (next ? [...current, row.key] : current.filter((key) => key !== row.key)))}>
                  <CollapsibleTrigger asChild>
                    <Button type="button" variant="ghost" size="sm" className="-ml-2 h-7" aria-expanded={more}>
                      <NamedIcon name={more ? "chevron-down" : "chevron-right"} className="size-4" />
                      {tri("ผู้ขาย ยี่ห้อ สเปค และอื่น ๆ", "Supplier, brand, specification and more", "仕入先・ブランド・仕様など")}
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                    <div className="grid gap-1 text-xs">
                      <span>{tri("ผู้ขาย", "Supplier", "仕入先")}</span>
                      <SupplierPicker
                        id={`${lineId}-supplier`}
                        value={value.supplierId ?? undefined}
                        suppliers={suppliers}
                        disabled={busy}
                        ariaLabel={`${tri("ผู้ขาย", "Supplier", "仕入先")} ${index + 1}`}
                        onChange={(supplierId) => updateLine(row.key, { supplierId: supplierId ?? null })}
                      />
                    </div>
                    <label className="grid gap-1 text-xs">
                      {tri("วันที่ราคา", "Price date", "価格日")}
                      <Input
                        type="date"
                        disabled={busy}
                        value={value.referencePriceDate?.slice(0, 10) ?? ""}
                        onChange={(event) => updateLine(row.key, { referencePriceDate: event.target.value || null })}
                      />
                    </label>
                    <label className="grid gap-1 text-xs">
                      {tri("ยี่ห้อ", "Brand", "ブランド")}
                      <Input maxLength={100} disabled={busy} value={value.brand ?? ""} onChange={(event) => updateLine(row.key, { brand: event.target.value })} />
                    </label>
                    <label className="grid gap-1 text-xs">
                      {tri("รุ่น", "Model", "型式")}
                      <Input maxLength={200} disabled={busy} value={value.model ?? ""} onChange={(event) => updateLine(row.key, { model: event.target.value })} />
                    </label>
                    <label className="grid gap-1 text-xs sm:col-span-2">
                      {tri("สเปค", "Specification", "仕様")}
                      <Textarea rows={2} maxLength={20000} disabled={busy} value={value.specification ?? ""} onChange={(event) => updateLine(row.key, { specification: event.target.value })} />
                    </label>
                    <label className="grid gap-1 text-xs sm:col-span-2">
                      {tri("หมายเหตุ", "Remark", "備考")}
                      <Textarea rows={2} maxLength={20000} disabled={busy} value={value.remark ?? ""} onChange={(event) => updateLine(row.key, { remark: event.target.value })} />
                    </label>
                  </CollapsibleContent>
                </Collapsible>
              </li>
            );
          })}
        </ol>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          disabled={busy || lines.length >= 500}
          data-guide="template.addLine"
          onClick={() => {
            setLines([...lines, { key: nextKey, value: newLine(form.categoryCode) }]);
            setNextKey(nextKey + 1);
            window.setTimeout(() => document.querySelector<HTMLInputElement>(`#${formId}-line-${nextKey} input`)?.focus(), 0);
          }}
        >
          <NamedIcon name="plus" className="size-4" />
          {tri("เพิ่มรายการ", "Add an item", "明細を追加")}
        </Button>
      </section>

      <section className="grid gap-2 border-t pt-4" aria-labelledby={id("status-title")} data-guide="template.status.choice">
        <h3 id={id("status-title")} className="text-sm font-semibold">
          {tri("3. สถานะการใช้งาน", "3. Ready to use?", "3. 使用状態")}
        </h3>
        <RadioGroup value={form.status} onValueChange={(next) => patch({ status: next })} aria-labelledby={id("status-title")} className="grid gap-2">
          <div className="flex items-start gap-2">
            <RadioGroupItem id={id("draft")} value="Draft" disabled={busy} />
            <Label htmlFor={id("draft")} className="leading-snug font-normal">
              {tri("ฉบับร่าง — เตรียมข้อมูลก่อน ยังไม่แสดงใน Estimate", "Draft — still being prepared; not offered in estimates", "下書き — 準備中。見積には表示されません")}
            </Label>
          </div>
          <div className="flex items-start gap-2">
            <RadioGroupItem id={id("active")} value="Active" disabled={busy || !canPublish} />
            <Label htmlFor={id("active")} className="leading-snug font-normal">
              {tri("พร้อมใช้งาน — ทีมเลือกใช้ใน Estimate ได้", "Ready to use — the team can pick it in an estimate", "使用可 — 見積で選べます")}
              {!canPublish ? (
                <span className="text-muted-foreground block text-xs">
                  {tri("บัญชีนี้บันทึกเป็นพร้อมใช้งานไม่ได้", "This account cannot mark templates ready to use.", "このアカウントでは使用可にできません。")}
                </span>
              ) : null}
            </Label>
          </div>
        </RadioGroup>
        <p className="text-muted-foreground text-xs">
          {tri("ระบบบันทึกผู้สร้าง ผู้แก้ไข และเวลาให้อัตโนมัติ", "Who created and changed it, and when, is recorded.", "作成者・更新者・日時は自動で記録されます。")}
          {isEdit
            ? ` ${tri("การแก้ไขเพิ่ม Revision และไม่เปลี่ยนรายการใน Estimate ที่ใช้ไปแล้ว", "Editing adds a revision and does not change estimates that already used it.", "編集すると版が増え、既に使った見積は変わりません。")}`
            : ""}
        </p>
      </section>
    </CrmDialog>
  );
}
