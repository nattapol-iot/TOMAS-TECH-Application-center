"use client";
/*
 * Use a labor package on @tomas-tc/ui (UX audit 2026-11-28, P1 "มือถือ": at 390 px the old 460 px dialog put Select
 * off the screen).
 *
 * The dialog is CRM's (CrmDialog with the phone frame), so it, its buttons and its pickers stay on a 360 or 390 px
 * screen. A package is chosen by tapping its whole row (a button: Tab, Enter and Space work). Each activity is a card:
 * people, duration, hours a day and the ERP group for every line; an in-house line shows the rate the master gives
 * today, and a supplier line asks for its own supplier, quotation number, quotation date and quoted daily rate, because
 * supplier facts belong to this estimate and never come from the library. A line that cannot be added says why and the
 * whole add waits until it is fixed or unticked. LaborPackagePicker.tsx sends the add with the owner rule.
 */
import { Badge, Button, Checkbox, Input, Label, NamedIcon, Notice, OptionSelect, Pagination, SearchInput, Skeleton } from "@tomas-tc/ui";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import {
  ApiClientError,
  listLaborPackages,
  listLaborRates,
  loadLaborPackage,
  type BootstrapData,
  type EstimateCostWorkspace,
  type LaborPackageDetail,
  type LaborPackageSummary,
  type LaborRate,
} from "../api-client";
import { estimateBusinessDate } from "../../../lib/estimate-ux";
import {
  applyOverrides,
  draftFromPackageLine,
  packageApplyBlocker,
  previewLaborLine,
  rateDailyFor,
  summarizeLaborApply,
  type LaborApplyOverride,
  type LaborCostType,
  type LaborLineDraft,
  type LaborPackageLinePreview,
} from "../../../lib/labor-master";
import type { CrmFailure } from "../production/crm-records";
import { CrmDialog } from "./CrmForms";
import { SupplierPicker, failureOf, numberInput, shownNumber, useMoney, useTri, type Tri } from "./EstimateKitParts";

const PAGE_SIZE = 25;
const ERP_CATEGORIES = ["Hardware", "Software", "Service", "Installation", "License", "Maintenance", "Training"] as const;

export type LaborPackageApply = { packageId: number; reference: string; package: string; lines: LaborApplyOverride[] };

function linePreviewShape(line: LaborPackageDetail["lines"][number]): LaborPackageLinePreview {
  return {
    id: line.id,
    activity: line.activity,
    department: line.department,
    level: line.level,
    costType: line.costType,
    provider: line.provider,
    rateBasis: line.rateBasis,
    defaultEngineers: line.defaultEngineers,
    defaultManDays: line.defaultManDays,
    defaultHours: line.defaultHours,
    defaultHoursPerDay: line.defaultHoursPerDay,
    referenceDailyRate: line.referenceDailyRate,
    defaultErpCategory: line.defaultErpCategory,
  };
}

/** The reasons lib/labor-master.ts gives, in the reader's language. */
function blockerText(message: string, tri: Tri): string {
  if (message.startsWith("Engineers must")) return tri("จำนวนคนต้องมากกว่า 0", "People must be more than 0.", "人数は0より大きくしてください。");
  if (message.startsWith("Duration must")) return tri("ระยะเวลาต้องมากกว่า 0", "Duration must be more than 0.", "期間は0より大きくしてください。");
  if (message.startsWith("Hours per day")) return tri("ชั่วโมงต่อวันต้องอยู่ระหว่าง 0 ถึง 24", "Hours a day must be between 0 and 24.", "1日の時間は0〜24にしてください。");
  if (message.startsWith("A supplier activity needs a supplier"))
    return tri(
      "ค่าแรงผู้ขายต้องมีผู้ขาย เลขใบเสนอราคา และวันที่ใบเสนอราคาของงานนี้",
      "A supplier activity needs this job's supplier, quotation number and quotation date.",
      "外注作業にはこの案件の仕入先・見積番号・見積日が必要です。",
    );
  if (message.startsWith("A supplier activity needs its quoted")) return tri("ใส่อัตราต่อวันตามใบเสนอราคา", "Enter the quoted daily rate.", "見積の日額を入力してください。");
  if (message.startsWith("No effective rate master"))
    return tri("ไม่มีอัตราใน Rate Master ที่มีผลวันนี้สำหรับระดับและแผนกนี้", "No rate in today's Rate Master covers this level and department.", "本日有効な単価マスターにこのレベルと部門の単価がありません。");
  if (message.startsWith("You cannot add")) return tri("บัญชีนี้เพิ่มค่าแรงใน Estimate นี้ไม่ได้", "You cannot add labor lines to this estimate.", "この見積に工数を追加できません。");
  if (message.startsWith("This package has been retired")) return tri("ชุดนี้เลิกใช้แล้ว", "This package has been retired.", "このパッケージは廃止されています。");
  if (message.startsWith("Only published")) return tri("ใช้ได้เฉพาะชุดที่เผยแพร่แล้ว", "Only published packages can be used.", "公開済みのパッケージのみ使用できます。");
  if (message.startsWith("This package has no")) return tri("ชุดนี้ไม่มีกิจกรรม", "This package has no activities.", "このパッケージには作業がありません。");
  return message;
}

export function EstimateLaborPackageDialog({
  workspace,
  suppliers,
  onApply,
  onClose,
  onManageLibrary,
}: {
  workspace: EstimateCostWorkspace;
  suppliers: BootstrapData["suppliers"];
  /** Sends the add; resolves when the lines are written. */
  onApply: (input: LaborPackageApply) => Promise<void>;
  onClose: () => void;
  onManageLibrary?: () => void;
}) {
  const tri = useTri();
  const money = useMoney();
  const formId = `labor-package-${useId().replace(/:/g, "")}`;
  const [today] = useState(() => estimateBusinessDate(new Date()));
  const [search, setSearch] = useState("");
  const [costType, setCostType] = useState<LaborCostType | "">("");
  const [page, setPage] = useState(1);
  const [packages, setPackages] = useState<LaborPackageSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [unavailable, setUnavailable] = useState("");
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<LaborPackageDetail | null>(null);
  const [choosing, setChoosing] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<LaborLineDraft[]>([]);
  const [workPackage, setWorkPackage] = useState("");
  const [rates, setRates] = useState<LaborRate[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<CrmFailure | null>(null);
  const [nameError, setNameError] = useState("");

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      void listLaborPackages({ status: "Active", search: search || undefined, costType: costType || undefined, page, pageSize: PAGE_SIZE })
        .then((result) => {
          if (!active) return;
          setPackages(result.items);
          setTotal(result.total);
          setListError("");
          setUnavailable("");
        })
        .catch((error) => {
          if (!active) return;
          setPackages([]);
          setTotal(0);
          /* Migration 044 missing: an environment fact, not an empty library. */
          if (error instanceof ApiClientError && error.code === "labor_packages_unavailable") setUnavailable(error.message);
          else setListError(error instanceof Error ? error.message : String(error));
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [costType, page, search, reload]);

  const choose = async (summary: LaborPackageSummary) => {
    if (choosing !== null) return;
    setFailure(null);
    setChoosing(summary.id);
    try {
      const detail = await loadLaborPackage(summary.id);
      const result = await listLaborRates({ costType: detail.costType, on: today, effectiveOnly: true, pageSize: 200 });
      setSelected(detail);
      setDrafts(detail.lines.map((line) => draftFromPackageLine(linePreviewShape(line), today)));
      setWorkPackage(detail.name);
      setRates(result.items);
      // The work package name gets the focus once the activities are drawn, so a keyboard user lands where the work is.
      window.setTimeout(() => document.getElementById(`${formId}-name`)?.focus(), 60);
    } catch (error) {
      setFailure(failureOf(error, tri));
    } finally {
      setChoosing(null);
    }
  };
  const back = () => {
    setSelected(null);
    setDrafts([]);
    setRates([]);
    setWorkPackage("");
    setFailure(null);
    setNameError("");
  };

  const masterRateFor = useCallback(
    (line: LaborPackageDetail["lines"][number]): number | null => {
      const match = rates.find((rate) => rate.level === line.level && rate.department === line.department && rate.status === "Effective");
      return match ? rateDailyFor(line.costType, match) : null;
    },
    [rates],
  );
  const lines = useMemo(() => selected?.lines ?? [], [selected]);
  const previews = useMemo(
    () => lines.map((line, index) => previewLaborLine(linePreviewShape(line), drafts[index] ?? draftFromPackageLine(linePreviewShape(line), today), masterRateFor(line))),
    [drafts, lines, masterRateFor, today],
  );
  const summary = useMemo(() => summarizeLaborApply(previews, drafts), [drafts, previews]);
  const blocker = selected ? packageApplyBlocker(selected.status, selected.lineCount, workspace.capabilities.canEditManhour) : null;
  const updateDraft = (index: number, change: Partial<LaborLineDraft>) => setDrafts((current) => current.map((draft, position) => (position === index ? { ...draft, ...change } : draft)));

  const submit = async () => {
    if (!selected || busy) return;
    if (!workPackage.trim()) {
      setNameError(tri("ตั้งชื่อ Work package ใน Estimate นี้", "Name the work package in this estimate.", "この見積でのワークパッケージ名を入力してください。"));
      setFailure({ key: tri("ตรวจช่องที่มีข้อความสีแดง", "Check the fields marked in red.", "赤で示した項目を確認してください。") });
      window.setTimeout(() => document.getElementById(`${formId}-name`)?.focus(), 0);
      return;
    }
    if (blocker || !summary.canApply) {
      setFailure({
        key: blocker
          ? blockerText(blocker, tri)
          : summary.included === 0
            ? tri("ติ๊กอย่างน้อย 1 กิจกรรม", "Tick at least one activity.", "作業を1つ以上チェックしてください。")
            : tri(
                `${summary.blocked} กิจกรรมยังเพิ่มไม่ได้ แก้ตามข้อความในการ์ด หรือเอาติ๊กออก`,
                `${summary.blocked} activity line(s) cannot be added yet. Fix them as the card says, or untick them.`,
                `${summary.blocked}件の作業はまだ追加できません。カードの説明どおり修正するか、チェックを外してください。`,
              ),
      });
      const firstBlocked = previews.findIndex((preview, index) => preview.blocker && !drafts[index]?.skip);
      if (firstBlocked >= 0) window.setTimeout(() => document.getElementById(`${formId}-line-${firstBlocked}`)?.focus(), 0);
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      await onApply({ packageId: selected.id, reference: selected.code, package: workPackage.trim(), lines: applyOverrides(lines.map(linePreviewShape), drafts, today) });
    } catch (error) {
      setFailure(failureOf(error, tri));
      setBusy(false);
    }
  };

  const costTypeLabel = (value: string) => (value === "Installation" ? tri("ติดตั้งและบริการ", "Installation & service", "据付・サービス") : tri("วิศวกรรม", "Engineering", "エンジニアリング"));

  return (
    <CrmDialog
      title={tri("ใช้ชุดค่าแรง", "Use a labor package", "工数パッケージを使用")}
      description={
        selected
          ? tri("ปรับคนและระยะเวลา แล้วเพิ่มกิจกรรมทั้งหมดในครั้งเดียว", "Adjust people and duration, then add the activities in one go.", "人数と期間を調整し、作業をまとめて追加します。")
          : tri("เลือกชุดกิจกรรมที่เผยแพร่แล้ว แตะที่แถวเพื่อเลือก", "Pick a published set of activities; tap a row to choose it.", "公開済みの作業セットを選びます。行をタップして選択します。")
      }
      size="xl"
      dirty={false}
      busy={busy}
      failure={failure}
      onReload={onClose}
      onSubmit={() => void submit()}
      onClose={onClose}
      submitLabel={selected ? `${tri("เพิ่มกิจกรรม", "Add activities", "作業を追加")}${summary.included ? ` · ${summary.included}` : ""}` : tri("เพิ่มกิจกรรม", "Add activities", "作業を追加")}
      submitDisabled={!selected}
      saveGuide="estimate.laborPackageAdd"
      fitVisibleViewport
      formId={formId}
    >
      {unavailable ? (
        <Notice tone="warning">
          <span className="block font-medium">
            {tri("คลังชุดค่าแรงยังไม่พร้อมบนฐานข้อมูลนี้", "The labor package library is not available on this database.", "このデータベースでは工数パッケージライブラリを使用できません。")}
          </span>
          <span className="block text-xs">{unavailable}</span>
        </Notice>
      ) : !selected ? (
        <div className="grid gap-3" data-guide="estimate.laborPackageList">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              className="min-w-0 flex-1 basis-56"
              value={search}
              aria-label={tri("ค้นหาชุดค่าแรง", "Search labor packages", "工数パッケージを検索")}
              placeholder={tri("ค้นหารหัส ชื่อ กิจกรรม หรือระดับ", "Search code, name, activity or level", "コード・名称・作業・レベルで検索")}
              onValueChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
            />
            <div role="group" aria-label={tri("ประเภทต้นทุน", "Cost type", "原価種別")} className="flex flex-wrap gap-1.5">
              {(["", "Engineering", "Installation"] as const).map((value) => (
                <Button
                  key={value || "all"}
                  type="button"
                  size="sm"
                  variant={costType === value ? "default" : "outline"}
                  aria-pressed={costType === value}
                  onClick={() => {
                    setCostType(value);
                    setPage(1);
                  }}
                >
                  {value ? costTypeLabel(value) : tri("ทุกประเภท", "All types", "すべての種別")}
                </Button>
              ))}
            </div>
          </div>
          {listError ? (
            <Notice tone="error">
              <span>{listError}</span>{" "}
              <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setReload((value) => value + 1)}>
                {tri("ลองอีกครั้ง", "Try again", "再試行")}
              </Button>
            </Notice>
          ) : null}
          {loading && !packages.length ? (
            <div role="status" aria-label={tri("กำลังโหลดชุดค่าแรง", "Loading labor packages", "工数パッケージを読み込み中")} className="grid gap-2">
              {[0, 1, 2].map((index) => (
                <Skeleton key={index} className="h-14 w-full" />
              ))}
            </div>
          ) : packages.length ? (
            <ul className={`grid gap-2 ${loading ? "opacity-60" : ""}`} aria-label={tri("ชุดค่าแรงที่เผยแพร่", "Published labor packages", "公開済み工数パッケージ")}>
              {packages.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={choosing !== null}
                    onClick={() => void choose(item)}
                    className="hover:bg-muted/60 focus-visible:ring-ring grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2.5 text-left focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60"
                  >
                    <span className="grid min-w-0 gap-0.5">
                      <strong className="truncate text-sm">{item.name}</strong>
                      <span className="text-muted-foreground truncate text-xs">
                        {item.description || `${tri("ฉบับ", "Revision", "版")} ${item.revision} · ${item.department || tri("ทุกแผนก", "all departments", "全部門")}`}
                      </span>
                      <span className="flex flex-wrap gap-1.5 pt-0.5 text-xs">
                        <Badge variant="outline">{costTypeLabel(item.costType)}</Badge>
                        <Badge variant="outline">{tri(`${item.lineCount} กิจกรรม`, `${item.lineCount} activities`, `作業 ${item.lineCount}`)}</Badge>
                        <Badge variant="outline">{item.referenceManDays.toLocaleString()} MD</Badge>
                      </span>
                    </span>
                    <span className="text-primary inline-flex items-center gap-1 text-xs font-medium">
                      {choosing === item.id ? <NamedIcon name="loader-circle" className="size-4 animate-spin" /> : null}
                      {tri("เลือก", "Select", "選択")}
                      <NamedIcon name="chevron-right" className="size-4" />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : !listError ? (
            <div className="grid justify-items-center gap-2 px-4 py-8 text-center">
              <NamedIcon name="layers" className="text-muted-foreground size-8" />
              <strong className="text-sm">{tri("ยังไม่มีชุดค่าแรงที่เผยแพร่", "No published labor package", "公開済みの工数パッケージはありません")}</strong>
              <p className="text-muted-foreground max-w-md text-xs">
                {tri(
                  'สร้างจาก Work package ที่มีอยู่ด้วย "บันทึกเป็นชุดค่าแรง" แล้วให้ผู้ดูแลเผยแพร่',
                  'Build one from an existing work package with "Save as labor package", then have it published.',
                  "既存のワークパッケージから「工数パッケージとして保存」で作成し、公開してもらってください。",
                )}
              </p>
            </div>
          ) : null}
          {total > PAGE_SIZE ? <Pagination page={page} perPage={PAGE_SIZE} total={total} perPageOptions={[PAGE_SIZE]} onPageChange={setPage} onPerPageChange={() => setPage(1)} /> : null}
          {onManageLibrary ? (
            <Button type="button" variant="link" size="sm" className="h-auto justify-self-start p-0" onClick={onManageLibrary}>
              <NamedIcon name="layers" className="size-4" />
              {tri("จัดการคลังชุดค่าแรง", "Manage the library", "ライブラリを管理")}
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-3">
          <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 px-3 py-2">
            <span className="grid min-w-0 flex-1">
              <strong className="truncate text-sm">{selected.name}</strong>
              <span className="text-muted-foreground text-xs">
                {tri("ฉบับ", "Revision", "版")} {selected.revision} · {tri("อัตราภายในอ่านจาก Rate Master วันที่", "In-house rates are read from the Rate Master on", "社内単価は次の日の単価マスターから")}{" "}
                {today}
              </span>
            </span>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={back}>
              <NamedIcon name="chevron-left" className="size-4" />
              {tri("เลือกชุดอื่น", "Choose another package", "別のパッケージを選ぶ")}
            </Button>
          </div>
          {blocker ? <Notice tone="error">{blockerText(blocker, tri)}</Notice> : null}
          <div className="grid gap-1.5">
            <Label htmlFor={`${formId}-name`}>
              {tri("ชื่อ Work package ใน Estimate นี้", "Work package name in this estimate", "この見積でのワークパッケージ名")}
              <span aria-hidden="true" className="text-destructive">
                {" "}
                *
              </span>
            </Label>
            <Input
              id={`${formId}-name`}
              maxLength={200}
              disabled={busy}
              aria-invalid={Boolean(nameError) || undefined}
              aria-describedby={nameError ? `${formId}-name-error` : undefined}
              value={workPackage}
              onChange={(event) => {
                setWorkPackage(event.target.value);
                setNameError("");
              }}
            />
            {nameError ? (
              <p id={`${formId}-name-error`} role="alert" className="text-destructive text-xs">
                {nameError}
              </p>
            ) : null}
          </div>
          <ol className="grid gap-2" data-guide="estimate.laborPackageLines" aria-label={tri("กิจกรรมในชุด", "Activities in the package", "パッケージ内の作業")}>
            {lines.map((line, index) => {
              const draft = drafts[index],
                preview = previews[index];
              if (!draft || !preview) return null;
              const supplier = line.provider === "Supplier";
              const rate = masterRateFor(line);
              const id = `${formId}-line-${index}`;
              return (
                <li
                  key={line.id}
                  id={id}
                  tabIndex={-1}
                  className={`grid gap-2 rounded-md border p-3 ${draft.skip ? "bg-muted/40 opacity-70" : preview.blocker ? "border-amber-400" : ""}`}
                  aria-label={line.activity}
                >
                  <div className="flex items-start gap-2">
                    <Checkbox
                      id={`${id}-use`}
                      checked={!draft.skip}
                      disabled={busy}
                      onCheckedChange={(checked) => updateDraft(index, { skip: checked !== true })}
                      aria-label={`${tri("ใช้", "Use", "使用")} ${line.activity}`}
                    />
                    <label htmlFor={`${id}-use`} className="grid min-w-0 flex-1 gap-0.5">
                      <strong className="text-sm">{line.activity}</strong>
                      <span className="text-muted-foreground text-xs">
                        {line.department} · {line.level} · {supplier ? tri("ค่าแรงผู้ขาย", "Supplier man-hour", "外注工数") : tri("วิศวกรในทีม", "In-house engineer", "社内エンジニア")}
                        {line.rateId && line.rateStillEffective === false ? ` · ${tri("อัตราเดิมถูกแทนที่แล้ว", "its old rate was superseded", "旧単価は置き換え済み")}` : ""}
                      </span>
                    </label>
                    <strong className="text-sm tabular-nums">{preview.estimatedCost === null ? "—" : money(preview.estimatedCost)}</strong>
                  </div>
                  {draft.skip ? null : (
                    <>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <label className="grid gap-1 text-xs">
                          {tri("คน", "People", "人数")}
                          <Input
                            type="number"
                            inputMode="decimal"
                            min="0.01"
                            max="10000"
                            step="0.01"
                            disabled={busy}
                            value={shownNumber(draft.engineers)}
                            onChange={(event) => updateDraft(index, { engineers: numberInput(event.target.value) })}
                          />
                        </label>
                        <label className="grid gap-1 text-xs">
                          {draft.hours === null ? tri("วัน (MD)", "Days (MD)", "日数（MD）") : tri("ชั่วโมง", "Hours", "時間")}
                          <Input
                            type="number"
                            inputMode="decimal"
                            min="0.01"
                            max="100000"
                            step="0.01"
                            disabled={busy}
                            value={shownNumber(draft.hours === null ? draft.manDays : draft.hours)}
                            onChange={(event) => updateDraft(index, draft.hours === null ? { manDays: numberInput(event.target.value) } : { hours: numberInput(event.target.value) })}
                          />
                        </label>
                        <label className="grid gap-1 text-xs">
                          {tri("ชม./วัน", "Hours a day", "時間/日")}
                          <Input
                            type="number"
                            inputMode="decimal"
                            min="0.01"
                            max="24"
                            step="0.01"
                            disabled={busy}
                            value={shownNumber(draft.hoursPerDay)}
                            onChange={(event) => updateDraft(index, { hoursPerDay: numberInput(event.target.value) })}
                          />
                        </label>
                        <div className="grid gap-1 text-xs">
                          <span id={`${id}-erp-label`}>{tri("กลุ่ม ERP", "ERP group", "ERPグループ")}</span>
                          <OptionSelect
                            ariaLabel={`${tri("กลุ่ม ERP", "ERP group", "ERPグループ")} ${line.activity}`}
                            value={draft.erpCategory}
                            options={ERP_CATEGORIES.map((category) => ({ value: category, label: category }))}
                            clearable
                            disabled={busy}
                            placeholder={tri("เลือกตอนส่งตรวจ", "Decide at submit", "提出時に決める")}
                            onChange={(next) => updateDraft(index, { erpCategory: next == null ? null : String(next) })}
                          />
                        </div>
                      </div>
                      {supplier ? (
                        <div className="grid grid-cols-1 gap-2 rounded-md bg-muted/40 p-2 sm:grid-cols-2" data-guide="estimate.laborPackageSupplier">
                          <div className="grid gap-1 text-xs">
                            <span>
                              {tri("ผู้ขาย", "Supplier", "仕入先")}
                              <span aria-hidden="true" className="text-destructive">
                                {" "}
                                *
                              </span>
                            </span>
                            <SupplierPicker
                              id={`${id}-supplier`}
                              value={draft.supplierId}
                              suppliers={suppliers}
                              required
                              invalid={!draft.supplierId}
                              disabled={busy}
                              ariaLabel={`${tri("ผู้ขาย", "Supplier", "仕入先")} ${line.activity}`}
                              onChange={(next) => updateDraft(index, { supplierId: next ?? null })}
                            />
                          </div>
                          <label className="grid gap-1 text-xs">
                            <span>
                              {tri("เลขที่ใบเสนอราคา", "Quotation number", "見積番号")}
                              <span aria-hidden="true" className="text-destructive">
                                {" "}
                                *
                              </span>
                            </span>
                            <Input
                              maxLength={100}
                              disabled={busy}
                              aria-invalid={!draft.quotationNumber.trim() || undefined}
                              value={draft.quotationNumber}
                              onChange={(event) => updateDraft(index, { quotationNumber: event.target.value })}
                            />
                          </label>
                          <label className="grid gap-1 text-xs">
                            <span>
                              {tri("วันที่ใบเสนอราคา", "Quotation date", "見積日")}
                              <span aria-hidden="true" className="text-destructive">
                                {" "}
                                *
                              </span>
                            </span>
                            <Input
                              type="date"
                              disabled={busy}
                              aria-invalid={!draft.priceDate || undefined}
                              value={draft.priceDate}
                              onChange={(event) => updateDraft(index, { priceDate: event.target.value })}
                            />
                          </label>
                          <label className="grid gap-1 text-xs">
                            <span>
                              {tri("อัตราต่อวันตามใบเสนอราคา (บาท)", "Quoted daily rate (THB)", "見積日額（THB）")}
                              <span aria-hidden="true" className="text-destructive">
                                {" "}
                                *
                              </span>
                            </span>
                            <Input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.0001"
                              disabled={busy}
                              value={shownNumber(draft.dailyRate ?? Number.NaN)}
                              onChange={(event) => updateDraft(index, { dailyRate: Number.isNaN(numberInput(event.target.value)) ? null : numberInput(event.target.value) })}
                            />
                          </label>
                        </div>
                      ) : (
                        <p className="text-muted-foreground text-xs">
                          {tri("อัตราจาก Rate Master", "Rate Master rate", "単価マスターの単価")}: {rate === null ? tri("ไม่มีอัตรา", "no rate", "単価なし") : `${money(rate)} / ${tri("วัน", "day", "日")}`}
                          {draft.hours !== null ? ` · ${preview.manDays.toLocaleString()} MD` : ""}
                        </p>
                      )}
                      {preview.blocker ? (
                        <p className="text-xs font-medium text-amber-800" role="status">
                          <NamedIcon name="triangle-alert" className="mr-1 inline size-3.5" />
                          {blockerText(preview.blocker, tri)}
                        </p>
                      ) : null}
                    </>
                  )}
                </li>
              );
            })}
          </ol>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-md border px-3 py-2 text-sm sm:grid-cols-4" aria-live="polite">
            <dt className="text-muted-foreground text-xs">{tri("จะเพิ่ม", "To add", "追加")}</dt>
            <dd className="tabular-nums">{summary.included}</dd>
            <dt className="text-muted-foreground text-xs">{tri("ไม่ใช้", "Left out", "除外")}</dt>
            <dd className="tabular-nums">{summary.skipped}</dd>
            <dt className="text-muted-foreground text-xs">{tri("วันทำงาน", "Man-days", "人日")}</dt>
            <dd className="tabular-nums">{summary.manDays.toLocaleString()} MD</dd>
            <dt className="text-muted-foreground text-xs">{tri("เพิ่มเข้า Estimate", "Added to the estimate", "見積へ追加")}</dt>
            <dd className="font-semibold tabular-nums">{money(summary.estimatedCost)}</dd>
          </dl>
        </div>
      )}
    </CrmDialog>
  );
}
