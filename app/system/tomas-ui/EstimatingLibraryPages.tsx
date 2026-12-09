"use client";
/*
 * The supporting Estimating pages on @tomas-tc/ui (owner 2026-11-28: "อยาก Lean และอัพเดท UI พวกนี้ด้วย"): Price
 * Library, Supplier Quotation, Waiting Supplier Price and Engineering rates.
 *
 * Every page: one heading with its one main action, one search, the essential filter as counted chips (each chip is the
 * filter it names), the rest under "Filters", a list with its loading, empty and failed states, and a table that scrolls
 * inside its card so the page never scrolls sideways on a phone. The screens in production/ keep the data, the
 * permissions, the dialogs (uploading, editing, new rate) and the URL names of their filters (#/price?q=…&age=…), so
 * bookmarks and the menu still open the same place.
 */
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  NamedIcon,
  Notice,
  SearchInput,
} from "@tomas-tc/ui";
import { useState, type ReactNode } from "react";
import type { SupplierQuotationRecord } from "../api-client";
import { useLanguage } from "../i18n";
import { useLinkedControl } from "../screen-link";
import { Chips, EmptyBlock, OpenLink, RecordTable, type Column, type Paging } from "./CrmKitParts";
import { TONE_BADGE, type KitTone } from "./tones";
import { TomasUi } from "./TomasUi";
import { useMoney, useTri, type Tri } from "./EstimateKitParts";

/* ------------------------------------------------------------------ shared */

function useDay() {
  const { lang } = useLanguage();
  const locale = lang === "TH" ? "th-TH" : lang === "JP" ? "ja-JP" : "en-GB";
  return (value: string | null | undefined) => {
    if (!value) return "—";
    const parsed = new Date(`${value.slice(0, 10)}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? value : new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(parsed);
  };
}
const states = (tri: Tri) => ({
  loading: tri("กำลังโหลด", "Loading", "読み込み中"),
  failed: tri("โหลดรายการไม่สำเร็จ", "The list could not be loaded.", "一覧を読み込めませんでした。"),
  retry: tri("ลองอีกครั้ง", "Try again", "再試行"),
});
export function Tag({ tone, children }: { tone: KitTone; children: ReactNode }) {
  return (
    <Badge variant="outline" className={TONE_BADGE[tone]}>
      {children}
    </Badge>
  );
}

/** One heading and the page's actions (the main one last, as everywhere in the kit). */
export function PageHead({ title, subtitle, actions, guide }: { title: string; subtitle?: string; actions?: ReactNode; guide?: string }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3" data-guide={guide}>
      <div className="grid min-w-0 gap-0.5">
        <h1 className="text-foreground text-xl font-semibold">{title}</h1>
        {subtitle ? <p className="text-muted-foreground text-sm">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export type FilterGroup = { key: string; label: string; value: string; allValue: string; options: { value: string; label: string }[]; onChange: (value: string) => void };
/** The less used filters in one menu; its button counts the filters in use. */
export function FiltersMenu({ groups, guide }: { groups: FilterGroup[]; guide?: string }) {
  const tri = useTri();
  const used = groups.filter((group) => group.value !== group.allValue).length;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" data-guide={guide}>
          <NamedIcon name="sliders-horizontal" className="size-4" />
          {tri("ตัวกรอง", "Filters", "絞り込み")}
          {used ? <span className="bg-primary text-primary-foreground rounded-full px-1.5 text-xs tabular-nums">{used}</span> : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[70vh] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto">
        {groups.map((group, index) => (
          <div key={group.key}>
            {index ? <DropdownMenuSeparator /> : null}
            <DropdownMenuLabel className="text-muted-foreground text-xs">{group.label}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={group.value} onValueChange={group.onChange}>
              {group.options.map((option) => (
                <DropdownMenuRadioItem key={option.value} value={option.value}>
                  <span className="truncate">{option.label}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </div>
        ))}
        {used ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => groups.forEach((group) => group.onChange(group.allValue))}>{tri("ล้างตัวกรอง", "Clear filters", "絞り込みを解除")}</DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SearchBox({ value, onChange, placeholder, link, guide }: { value: string; onChange: (value: string) => void; placeholder: string; link: string; guide?: string }) {
  // The search keeps its name on the screen's link (#/…?q=), as before; it is not remembered.
  useLinkedControl(link, value, onChange);
  return (
    <div className="min-w-0 flex-1 basis-64" data-guide={guide}>
      <SearchInput value={value} onValueChange={onChange} placeholder={placeholder} aria-label={placeholder} />
    </div>
  );
}

/* ------------------------------------------------------------------ price records */

export type LibraryPrice = {
  key: string;
  sourceKind: "Estimate" | "Historical Purchase" | "Supplier Quotation" | "Web Reference";
  estimateId: number;
  estimateNo: string;
  estimateStatus: string;
  projectName: string;
  itemId: number;
  itemCode: string;
  description: string;
  brand: string;
  model: string;
  supplierId: number | null;
  supplierName: string | null;
  quantity: number;
  unit: string;
  unitCost: number;
  priceSource: string;
  referenceNumber: string | null;
  priceDate: string | null;
  ownerName: string;
  lineStatus: string;
  ageDays: number | null;
  sourceUrl: string | null;
};
type Age = "all" | "fresh" | "aging" | "stale";
const AGES: Age[] = ["all", "fresh", "aging", "stale"];
const ageOf = (record: LibraryPrice): Exclude<Age, "all"> => (record.ageDays === null || record.ageDays > 180 ? "stale" : record.ageDays > 90 ? "aging" : "fresh");
function AgeTag({ record }: { record: LibraryPrice }) {
  const tri = useTri();
  if (record.ageDays === null) return <Tag tone="amber">{tri("ไม่มีวันที่", "No date", "日付なし")}</Tag>;
  const tone: KitTone = record.ageDays <= 90 ? "green" : record.ageDays <= 180 ? "amber" : "red";
  return <Tag tone={tone}>{tri(`${record.ageDays} วัน`, `${record.ageDays} days`, `${record.ageDays}日`)}</Tag>;
}
const hostOf = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};
function LoadWarning({ estimateCount, skipped }: { estimateCount: number; skipped: number }) {
  const tri = useTri();
  if (!skipped) return null;
  return (
    <Notice tone="warning">
      {tri(
        `อ่านได้ ${estimateCount} Estimate · ข้าม ${skipped} ใบที่บัญชีนี้ไม่มีสิทธิ์อ่านหรือโหลดไม่สำเร็จ`,
        `Read ${estimateCount} estimates · ${skipped} skipped (no access or could not be loaded).`,
        `${estimateCount}件の見積を読み込み · ${skipped}件はスキップ（権限なしまたは読み込み失敗）。`,
      )}
    </Notice>
  );
}

/** Waiting Supplier Price: a follow-up queue of estimate lines whose supplier price is missing, undated or old. */
export function WaitingSupplierPriceView({
  records,
  estimateCount,
  skippedWorkspaces,
  loading,
  error,
  onReload,
  openEstimate,
}: {
  records: LibraryPrice[];
  estimateCount: number;
  skippedWorkspaces: number;
  loading: boolean;
  error: string;
  onReload: () => void;
  openEstimate?: (estimateId: number) => void;
}) {
  const tri = useTri();
  const money = useMoney();
  const day = useDay();
  const [search, setSearchValue] = useState("");
  const [reason, setReasonValue] = useState("");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(50);
  const setSearch = (value: string) => (setSearchValue(value), setPage(1));
  const setReason = (value: string) => (setReasonValue(value), setPage(1));
  useLinkedControl("reason", reason, setReason, { remember: true, valid: (value) => ["", "missing", "undated", "stale"].includes(value) });
  const why = (record: LibraryPrice) => (record.unitCost <= 0 ? "missing" : record.ageDays === null ? "undated" : "stale");
  const waiting = records.filter((record) => record.sourceKind === "Estimate" && record.supplierId !== null && (record.unitCost <= 0 || record.ageDays === null || record.ageDays > 180));
  const count = (key: string) => waiting.filter((record) => why(record) === key).length;
  const typed = search.trim().toLowerCase();
  const rows = waiting.filter(
    (record) =>
      (!reason || why(record) === reason) &&
      `${record.supplierName ?? ""} ${record.itemCode} ${record.description} ${record.estimateNo} ${record.projectName} ${record.ownerName}`.toLowerCase().includes(typed),
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  const current = Math.min(page, pageCount);
  const pageRows = rows.slice((current - 1) * perPage, current * perPage);
  const paging: Paging = { page: current, perPage, total: rows.length, onPage: setPage, onPerPage: (value) => (setPerPage(value), setPage(1)) };
  const reasonText = (record: LibraryPrice) =>
    why(record) === "missing"
      ? tri("ยังไม่มีราคา", "No price yet", "価格なし")
      : why(record) === "undated"
        ? tri("ไม่มีวันที่ราคา", "No price date", "価格日なし")
        : tri(`ราคาเก่า ${record.ageDays} วัน`, `Price ${record.ageDays} days old`, `${record.ageDays}日前の価格`);
  const columns: Column<LibraryPrice>[] = [
    {
      key: "item",
      label: tri("รายการ", "Item", "明細"),
      className: "min-w-56",
      render: (record) => (
        <span className="grid min-w-0">
          <strong className="font-mono text-xs">{record.itemCode || `LINE-${record.itemId}`}</strong>
          <span className="text-muted-foreground line-clamp-2 text-xs whitespace-normal">{record.description}</span>
        </span>
      ),
    },
    { key: "why", label: tri("ต้องติดตามเพราะ", "Why it waits", "理由"), render: (record) => <Tag tone={why(record) === "missing" ? "red" : "amber"}>{reasonText(record)}</Tag> },
    { key: "supplier", label: tri("ผู้ขาย", "Supplier", "仕入先"), render: (record) => record.supplierName ?? "—" },
    {
      key: "estimate",
      label: tri("Estimate", "Estimate", "見積"),
      className: "min-w-44",
      render: (record) => (
        <span className="grid">
          {openEstimate ? (
            <OpenLink onOpen={() => openEstimate(record.estimateId)} title={tri("เปิด Estimate นี้", "Open this estimate", "この見積を開く")}>
              <span className="font-mono text-xs">{record.estimateNo}</span>
            </OpenLink>
          ) : (
            <strong className="font-mono text-xs">{record.estimateNo}</strong>
          )}
          <span className="text-muted-foreground truncate text-xs">{record.projectName}</span>
        </span>
      ),
    },
    {
      key: "owner",
      label: tri("ผู้รับผิดชอบ / สถานะ", "Owner / status", "担当 / 状態"),
      render: (record) => (
        <span className="grid">
          <span>{record.ownerName}</span>
          <span className="text-muted-foreground text-xs">
            {record.estimateStatus} · {record.lineStatus}
          </span>
        </span>
      ),
    },
    {
      key: "price",
      label: tri("ราคาปัจจุบัน", "Current price", "現在の価格"),
      className: "text-right",
      render: (record) => (
        <span className="grid justify-items-end">
          <span className="tabular-nums">{record.unitCost > 0 ? money(record.unitCost) : "—"}</span>
          <span className="text-muted-foreground text-xs">{day(record.priceDate)}</span>
        </span>
      ),
    },
  ];
  return (
    <TomasUi className="grid gap-3">
      <PageHead
        title={tri("รอราคาผู้ขาย", "Waiting Supplier Price", "仕入先価格待ち")}
        subtitle={tri(
          "รายการใน Estimate ที่มีผู้ขายแต่ยังไม่มีราคา ไม่มีวันที่ราคา หรือราคาเก่ากว่า 180 วัน",
          "Estimate lines with a supplier whose price is missing, undated or older than 180 days.",
          "仕入先はあるが、価格なし・価格日なし・180日超の見積明細。",
        )}
        actions={
          <Button type="button" variant="outline" size="sm" disabled={loading} onClick={onReload}>
            <NamedIcon name="refresh-cw" className="size-4" />
            {tri("โหลดใหม่", "Refresh", "再読み込み")}
          </Button>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox
          link="q"
          value={search}
          onChange={setSearch}
          placeholder={tri("ค้นหาผู้ขาย รายการ Estimate โครงการ หรือผู้รับผิดชอบ", "Search supplier, item, estimate, project or owner", "仕入先・明細・見積・案件・担当で検索")}
          guide="missing.search"
        />
        <Chips
          label={tri("เหตุที่ต้องติดตาม", "Why lines wait", "待ちの理由")}
          guide="missing.reasons"
          active={reason}
          onPick={setReason}
          items={[
            { key: "missing", label: tri("ยังไม่มีราคา", "No price", "価格なし"), value: count("missing"), tone: "red" },
            { key: "undated", label: tri("ไม่มีวันที่", "No date", "日付なし"), value: count("undated"), tone: "amber" },
            { key: "stale", label: tri("เก่ากว่า 180 วัน", "Older than 180 days", "180日超"), value: count("stale"), tone: "amber" },
          ]}
        />
      </div>
      <LoadWarning estimateCount={estimateCount} skipped={skippedWorkspaces} />
      <section className="bg-card grid min-w-0 grid-cols-[minmax(0,1fr)] rounded-md border" data-guide="missing.list">
        <div className="text-muted-foreground border-b px-4 py-2 text-xs">
          {tri(`${rows.length} จาก ${waiting.length} รายการที่ต้องติดตาม`, `${rows.length} of ${waiting.length} lines to follow up`, `要フォロー ${waiting.length}件中 ${rows.length}件`)}
        </div>
        <RecordTable
          label={tri("รายการรอราคาผู้ขาย", "Lines waiting for a supplier price", "仕入先価格待ちの明細")}
          columns={columns}
          rows={pageRows}
          rowKey={(record) => record.key}
          loading={loading}
          failed={Boolean(error)}
          onRetry={onReload}
          states={states(tri)}
          paging={paging}
          empty={
            <EmptyBlock
              icon="circle-check"
              title={tri("ไม่มีราคาผู้ขายที่ต้องติดตาม", "No supplier price needs follow-up", "フォローが必要な仕入先価格はありません")}
              hint={search || reason ? tri("ลองล้างคำค้นหรือตัวกรอง", "Try clearing the search or the filter.", "検索や絞り込みを解除してください。") : undefined}
            />
          }
        />
      </section>
    </TomasUi>
  );
}

/** Price Library: one search, the price age as chips, source and supplier under Filters. */
export function PriceLibraryView({
  records,
  estimateCount,
  historicalCount,
  quotationLineCount,
  skippedWorkspaces,
  loading,
  error,
  onReload,
  canAdd,
  onUpload,
  onAddPrice,
}: {
  records: LibraryPrice[];
  estimateCount: number;
  historicalCount: number;
  quotationLineCount: number;
  skippedWorkspaces: number;
  loading: boolean;
  error: string;
  onReload: () => void;
  canAdd: boolean;
  onUpload: () => void;
  onAddPrice: () => void;
}) {
  const tri = useTri();
  const money = useMoney();
  const day = useDay();
  const ALL_SOURCES = "All sources",
    ALL_SUPPLIERS = "All suppliers";
  const [search, setSearch] = useState("");
  const [age, setAge] = useState<Age>("all");
  const [source, setSource] = useState(ALL_SOURCES);
  const [supplier, setSupplier] = useState(ALL_SUPPLIERS);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(50);
  const priced = records.filter((record) => record.unitCost > 0);
  const sources = [ALL_SOURCES, ...Array.from(new Set(priced.map((record) => record.priceSource).filter(Boolean))).sort()];
  const suppliers = [ALL_SUPPLIERS, ...Array.from(new Set(priced.map((record) => record.supplierName).filter((value): value is string => Boolean(value)))).sort()];
  useLinkedControl("age", age === "all" ? "" : age, (value) => setAge(AGES.includes(value as Age) ? (value as Age) : "all"), { remember: true, valid: (value) => AGES.includes(value as Age) });
  useLinkedControl("source", source, setSource, { remember: true, empty: ALL_SOURCES });
  useLinkedControl("supplier", supplier, setSupplier, { remember: true, empty: ALL_SUPPLIERS });
  const typed = search.trim().toLowerCase();
  const rows = priced.filter(
    (record) =>
      `${record.itemCode} ${record.description} ${record.brand} ${record.model} ${record.supplierName ?? ""} ${record.estimateNo} ${record.projectName} ${record.referenceNumber ?? ""}`
        .toLowerCase()
        .includes(typed) &&
      (age === "all" || ageOf(record) === age) &&
      (source === ALL_SOURCES || record.priceSource === source) &&
      (supplier === ALL_SUPPLIERS || record.supplierName === supplier),
  );
  const pageCount = Math.max(1, Math.ceil(rows.length / perPage));
  const current = Math.min(page, pageCount);
  const pageRows = rows.slice((current - 1) * perPage, current * perPage);
  const paging: Paging = { page: current, perPage, total: rows.length, onPage: setPage, onPerPage: (value) => (setPerPage(value), setPage(1)) };
  const reset =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };
  const columns: Column<LibraryPrice>[] = [
    {
      key: "item",
      label: tri("รายการ", "Item", "明細"),
      className: "min-w-60",
      render: (record) => (
        <span className="grid min-w-0">
          <strong className="font-mono text-xs">{record.itemCode || `LINE-${record.itemId}`}</strong>
          <span className="line-clamp-2 text-xs whitespace-normal">{record.description}</span>
          {record.brand || record.model ? <span className="text-muted-foreground text-xs">{[record.brand, record.model].filter(Boolean).join(" · ")}</span> : null}
        </span>
      ),
    },
    {
      key: "price",
      label: tri("ราคาล่าสุด", "Latest price", "最新価格"),
      className: "text-right",
      render: (record) => (
        <span className="grid justify-items-end">
          <strong className="tabular-nums">{money(record.unitCost)}</strong>
          <span className="text-muted-foreground text-xs">
            {tri("ต่อ", "per", "単位")} {record.unit}
          </span>
        </span>
      ),
    },
    {
      key: "age",
      label: tri("วันที่ราคา", "Price date", "価格日"),
      render: (record) => (
        <span className="grid gap-0.5">
          <span className="text-xs">{day(record.priceDate)}</span>
          <AgeTag record={record} />
        </span>
      ),
    },
    {
      key: "source",
      label: tri("แหล่งราคา", "Source", "価格元"),
      className: "min-w-44",
      render: (record) => (
        <span className="grid min-w-0">
          <span>{record.priceSource || tri("ไม่ระบุ", "Unspecified", "未指定")}</span>
          {record.sourceUrl ? (
            <a className="text-primary truncate font-mono text-xs hover:underline" href={record.sourceUrl} target="_blank" rel="noopener noreferrer" title={record.sourceUrl}>
              {record.referenceNumber || "—"} · {hostOf(record.sourceUrl)}
            </a>
          ) : (
            <span className="text-muted-foreground truncate font-mono text-xs">
              {record.referenceNumber || "—"} · {record.sourceKind}
            </span>
          )}
        </span>
      ),
    },
    { key: "supplier", label: tri("ผู้ขาย", "Supplier", "仕入先"), render: (record) => record.supplierName || "—" },
    {
      key: "estimate",
      label: tri("Estimate / โครงการ", "Estimate / project", "見積 / 案件"),
      className: "min-w-44",
      render: (record) => (
        <span className="grid min-w-0">
          <span className="font-mono text-xs">{record.estimateNo}</span>
          <span className="text-muted-foreground truncate text-xs">{record.projectName}</span>
        </span>
      ),
    },
  ];
  return (
    <TomasUi className="grid gap-3">
      <PageHead
        title={tri("คลังราคา", "Price Library", "価格ライブラリ")}
        subtitle={tri(
          `ราคาที่ใช้จริงจาก ${estimateCount} Estimate · ราคาซื้อ ${historicalCount} รายการ · ใบเสนอราคา ${quotationLineCount} บรรทัด`,
          `Prices in use from ${estimateCount} estimates · ${historicalCount} purchases · ${quotationLineCount} quotation lines`,
          `${estimateCount}件の見積・購買${historicalCount}件・見積明細${quotationLineCount}行の価格`,
        )}
        actions={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={onReload}>
              <NamedIcon name="refresh-cw" className="size-4" />
              {tri("โหลดใหม่", "Refresh", "再読み込み")}
            </Button>
            {canAdd ? (
              <Button type="button" variant="outline" size="sm" onClick={onUpload}>
                <NamedIcon name="upload" className="size-4" />
                {tri("อัปโหลดใบเสนอราคา", "Upload quotation", "見積をアップロード")}
              </Button>
            ) : null}
            {canAdd ? (
              <Button type="button" size="sm" data-guide="price.add" onClick={onAddPrice}>
                <NamedIcon name="plus" className="size-4" />
                {tri("เพิ่มราคา", "Add price", "価格を追加")}
              </Button>
            ) : null}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox
          link="q"
          value={search}
          onChange={reset(setSearch)}
          placeholder={tri("ค้นหารายการ ยี่ห้อ รุ่น ผู้ขาย โครงการ หรือเลขอ้างอิง", "Search item, brand, model, supplier, project or reference", "明細・ブランド・型式・仕入先・案件・参照番号で検索")}
          guide="price.search"
        />
        <FiltersMenu
          guide="price.filters"
          groups={[
            {
              key: "source",
              label: tri("แหล่งราคา", "Price source", "価格元"),
              value: source,
              allValue: ALL_SOURCES,
              options: sources.map((value) => ({ value, label: value === ALL_SOURCES ? tri("ทุกแหล่ง", "All sources", "すべての価格元") : value })),
              onChange: reset(setSource),
            },
            {
              key: "supplier",
              label: tri("ผู้ขาย", "Supplier", "仕入先"),
              value: supplier,
              allValue: ALL_SUPPLIERS,
              options: suppliers.map((value) => ({ value, label: value === ALL_SUPPLIERS ? tri("ผู้ขายทั้งหมด", "All suppliers", "すべての仕入先") : value })),
              onChange: reset(setSupplier),
            },
          ]}
        />
      </div>
      <Chips
        label={tri("อายุราคา", "Price age", "価格の経過")}
        guide="price.age"
        active={age === "all" ? "" : age}
        onPick={(key) => reset(setAge)((key || "all") as Age)}
        items={[
          { key: "fresh", label: tri("ใหม่ 0–90 วัน", "Fresh 0–90 days", "新しい 0–90日"), value: priced.filter((record) => ageOf(record) === "fresh").length, tone: "green" },
          { key: "aging", label: tri("91–180 วัน", "91–180 days", "91–180日"), value: priced.filter((record) => ageOf(record) === "aging").length, tone: "amber" },
          { key: "stale", label: tri("เก่าหรือไม่มีวันที่", "Old or undated", "古い・日付なし"), value: priced.filter((record) => ageOf(record) === "stale").length, tone: "red" },
        ]}
      />
      <LoadWarning estimateCount={estimateCount} skipped={skippedWorkspaces} />
      <section className="bg-card grid min-w-0 grid-cols-[minmax(0,1fr)] rounded-md border" data-guide="price.list">
        <div className="text-muted-foreground border-b px-4 py-2 text-xs">
          {tri(
            `${rows.length} ราคา · ทุกแถวย้อนไปถึง Estimate หรือเอกสารซื้อได้`,
            `${rows.length} prices · each row traces back to its estimate or purchase`,
            `${rows.length}件の価格 · 各行は見積または購買に遡れます`,
          )}
        </div>
        <RecordTable
          label={tri("คลังราคา", "Price Library", "価格ライブラリ")}
          columns={columns}
          rows={pageRows}
          rowKey={(record) => record.key}
          loading={loading}
          failed={Boolean(error)}
          onRetry={onReload}
          states={states(tri)}
          paging={paging}
          empty={
            <EmptyBlock
              icon="book-open"
              title={tri("ไม่พบราคา", "No price found", "価格が見つかりません")}
              hint={tri("ลองล้างคำค้นหรือตัวกรอง", "Try clearing the search or the filters.", "検索や絞り込みを解除してください。")}
            />
          }
        />
      </section>
    </TomasUi>
  );
}

/* ------------------------------------------------------------------ supplier quotations */

const QUOTE_STATUSES = ["All statuses", "Valid", "Expiring", "Expired", "Superseded"] as const;
const quoteTone = (status: SupplierQuotationRecord["status"]): KitTone => (status === "Valid" ? "green" : status === "Expiring" ? "amber" : status === "Expired" ? "red" : "slate");

/** Supplier Quotation: upload first, what still needs price lines or a link in plain sight, each row's actions in its menu. */
export function SupplierQuotationsView({
  items,
  total,
  paging,
  search,
  onSearch,
  status,
  onStatus,
  supplierId,
  onSupplier,
  suppliers,
  loading,
  error,
  onReload,
  canUpload,
  onUpload,
  onAddPrice,
  onDownload,
  onEdit,
  onDelete,
  busyId,
  amountText,
}: {
  items: SupplierQuotationRecord[];
  total: number;
  paging: Paging;
  search: string;
  onSearch: (value: string) => void;
  status: string;
  onStatus: (value: string) => void;
  supplierId: string;
  onSupplier: (value: string) => void;
  suppliers: { id: number; code: string; name: string }[];
  loading: boolean;
  error: string;
  onReload: () => void;
  canUpload: boolean;
  onUpload: () => void;
  onAddPrice: () => void;
  onDownload: (record: SupplierQuotationRecord) => void;
  onEdit: (record: SupplierQuotationRecord) => void;
  onDelete: (record: SupplierQuotationRecord) => void;
  busyId: number | null;
  amountText: (record: SupplierQuotationRecord) => string;
}) {
  const tri = useTri();
  const day = useDay();
  useLinkedControl("status", status, onStatus, { remember: true, empty: QUOTE_STATUSES[0], valid: (value) => (QUOTE_STATUSES as readonly string[]).includes(value) });
  const [needs, setNeeds] = useState("");
  const noLines = items.filter((record) => record.lineCount === 0).length;
  const notLinked = items.filter((record) => !record.inquiryNumber).length;
  const noRate = items.filter((record) => record.currency !== "THB" && !record.thbRate).length;
  const shown = items.filter((record) =>
    needs === "lines" ? record.lineCount === 0 : needs === "link" ? !record.inquiryNumber : needs === "rate" ? record.currency !== "THB" && !record.thbRate : true,
  );
  const statusLabel = (value: string) =>
    value === "Valid"
      ? tri("ใช้ได้", "Valid", "有効")
      : value === "Expiring"
        ? tri("ใกล้หมดอายุ", "Expiring", "期限間近")
        : value === "Expired"
          ? tri("หมดอายุ", "Expired", "期限切れ")
          : value === "Superseded"
            ? tri("ถูกแทนที่", "Superseded", "差替済")
            : tri("ทุกสถานะ", "All statuses", "すべての状態");
  const columns: Column<SupplierQuotationRecord>[] = [
    {
      key: "quotation",
      label: tri("ใบเสนอราคา", "Quotation", "見積"),
      className: "min-w-52",
      render: (record) => (
        <span className="grid min-w-0">
          <strong className="font-mono text-xs">{record.quotationNumber}</strong>
          <span className="truncate text-xs">{record.supplierName}</span>
          {record.supplierReference ? <span className="text-muted-foreground truncate font-mono text-xs">{record.supplierReference}</span> : null}
        </span>
      ),
    },
    {
      key: "waiting",
      label: tri("ต้องทำต่อ", "Still to do", "残作業"),
      render: (record) => (
        <span className="flex flex-wrap gap-1">
          {record.lineCount === 0 ? (
            <Tag tone="amber">{tri("ยังไม่มีบรรทัดราคา", "No price line", "価格行なし")}</Tag>
          ) : (
            <Tag tone="green">{tri(`${record.lineCount} บรรทัด`, `${record.lineCount} line(s)`, `${record.lineCount}行`)}</Tag>
          )}
          {!record.inquiryNumber ? <Tag tone="slate">{tri("ยังไม่ผูก Inquiry", "Not linked", "未紐付け")}</Tag> : null}
          {record.currency !== "THB" && !record.thbRate ? <Tag tone="amber">{tri("ยังไม่มีอัตราบาท", "No THB rate", "THBレート未設定")}</Tag> : null}
        </span>
      ),
    },
    { key: "status", label: tri("สถานะ", "Status", "状態"), render: (record) => <Tag tone={quoteTone(record.status)}>{statusLabel(record.status)}</Tag> },
    {
      key: "dates",
      label: tri("รับ / ใช้ได้ถึง", "Received / valid until", "受領 / 有効期限"),
      render: (record) => (
        <span className="grid text-xs">
          <span>{day(record.receivedDate)}</span>
          <span className="text-muted-foreground">{day(record.validUntil)}</span>
        </span>
      ),
    },
    {
      key: "link",
      label: tri("Inquiry / โครงการ", "Inquiry / project", "引合 / 案件"),
      className: "min-w-40",
      render: (record) => (
        <span className="grid min-w-0">
          <span className="font-mono text-xs">{record.inquiryNumber || "—"}</span>
          <span className="text-muted-foreground truncate text-xs">{record.projectName || ""}</span>
        </span>
      ),
    },
    { key: "amount", label: tri("ยอด", "Amount", "金額"), className: "text-right", render: (record) => <span className="tabular-nums">{amountText(record)}</span> },
    {
      key: "actions",
      label: tri("จัดการ", "Actions", "操作"),
      className: "w-12",
      render: (record) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" disabled={busyId === record.id} aria-label={`${tri("จัดการ", "Actions", "操作")} ${record.quotationNumber}`}>
              {busyId === record.id ? <NamedIcon name="loader-circle" className="size-4 animate-spin" /> : <NamedIcon name="ellipsis" className="size-4" />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {record.sourceKind === "Document" ? (
              <DropdownMenuItem onSelect={() => onDownload(record)}>
                <NamedIcon name="download" className="size-4" />
                {tri("ดาวน์โหลดไฟล์", "Download the file", "ファイルをダウンロード")}
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem asChild>
                <a href={record.sourceUrl} target="_blank" rel="noopener noreferrer">
                  <NamedIcon name="external-link" className="size-4" />
                  {tri("เปิดหน้าเว็บอ้างอิง", "Open the referenced page", "参照ページを開く")}
                </a>
              </DropdownMenuItem>
            )}
            {canUpload ? (
              <DropdownMenuItem onSelect={() => onEdit(record)}>
                <NamedIcon name="pencil" className="size-4" />
                {record.lineCount ? tri("แก้ไขบรรทัดราคาและการผูก", "Edit price lines and link", "価格行と紐付けを編集") : tri("เพิ่มบรรทัดราคา", "Add price lines", "価格行を追加")}
              </DropdownMenuItem>
            ) : null}
            {canUpload ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => onDelete(record)}>
                  <NamedIcon name="trash-2" className="size-4" />
                  {tri("ลบ", "Delete", "削除")}
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];
  return (
    <TomasUi className="grid gap-3">
      <PageHead
        title={tri("ใบเสนอราคาผู้ขาย", "Supplier Quotation", "仕入先見積")}
        subtitle={tri(
          "ใบเสนอราคาพร้อมไฟล์ต้นฉบับ และราคาอ้างอิงจากหน้าเว็บ บรรทัดราคาเข้าคลังราคาเมื่อบันทึก",
          "Supplier quotations with their original files, and prices read from web pages. Their price lines feed the Price Library.",
          "原本ファイル付きの仕入先見積とWeb参照価格。価格行は価格ライブラリに入ります。",
        )}
        actions={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={onReload}>
              <NamedIcon name="refresh-cw" className="size-4" />
              {tri("โหลดใหม่", "Refresh", "再読み込み")}
            </Button>
            {canUpload ? (
              <Button type="button" variant="outline" size="sm" onClick={onAddPrice}>
                <NamedIcon name="globe" className="size-4" />
                {tri("เพิ่มราคาจากหน้าเว็บ", "Add a web price", "Web価格を追加")}
              </Button>
            ) : null}
            {canUpload ? (
              <Button type="button" size="sm" data-guide="quote.upload" onClick={onUpload}>
                <NamedIcon name="upload" className="size-4" />
                {tri("อัปโหลดใบเสนอราคา", "Upload quotation", "見積をアップロード")}
              </Button>
            ) : null}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox
          link="q"
          value={search}
          onChange={onSearch}
          placeholder={tri("ค้นหาเลขใบเสนอราคา ผู้ขาย Inquiry โครงการ หรือไฟล์", "Search quotation no., supplier, inquiry, project or file", "見積番号・仕入先・引合・案件・ファイルで検索")}
          guide="quote.search"
        />
        <FiltersMenu
          guide="quote.filters"
          groups={[
            {
              key: "status",
              label: tri("สถานะ", "Status", "状態"),
              value: status,
              allValue: QUOTE_STATUSES[0],
              options: QUOTE_STATUSES.map((value) => ({ value, label: statusLabel(value) })),
              onChange: onStatus,
            },
            {
              key: "supplier",
              label: tri("ผู้ขาย", "Supplier", "仕入先"),
              value: supplierId,
              allValue: "",
              options: [{ value: "", label: tri("ผู้ขายทั้งหมด", "All suppliers", "すべての仕入先") }, ...suppliers.map((item) => ({ value: String(item.id), label: `${item.code} · ${item.name}` }))],
              onChange: onSupplier,
            },
          ]}
        />
      </div>
      <Chips
        label={tri("ต้องทำต่อในหน้านี้", "Still to do on this page", "このページの残作業")}
        guide="quote.waiting"
        active={needs}
        onPick={setNeeds}
        items={[
          { key: "lines", label: tri("ยังไม่มีบรรทัดราคา", "No price line", "価格行なし"), value: noLines, tone: "amber" },
          { key: "link", label: tri("ยังไม่ผูก Inquiry", "Not linked", "未紐付け"), value: notLinked, tone: "slate" },
          { key: "rate", label: tri("ยังไม่มีอัตราบาท", "No THB rate", "THBレート未設定"), value: noRate, tone: "amber" },
        ]}
      />
      <section className="bg-card grid min-w-0 grid-cols-[minmax(0,1fr)] rounded-md border" data-guide="quote.list">
        <div className="text-muted-foreground border-b px-4 py-2 text-xs">{tri(`${total} ใบเสนอราคา`, `${total} quotation(s)`, `見積 ${total}件`)}</div>
        <RecordTable
          label={tri("ใบเสนอราคาผู้ขาย", "Supplier quotations", "仕入先見積")}
          columns={columns}
          rows={shown}
          rowKey={(record) => String(record.id)}
          loading={loading}
          failed={Boolean(error)}
          onRetry={onReload}
          states={states(tri)}
          paging={paging}
          empty={
            <EmptyBlock
              icon="file-text"
              title={tri("ยังไม่มีใบเสนอราคา", "No quotation yet", "見積はまだありません")}
              hint={canUpload ? tri("อัปโหลดใบเสนอราคาแรกจากปุ่มด้านบน", "Upload the first quotation with the button above.", "上のボタンから最初の見積をアップロードしてください。") : undefined}
            />
          }
        />
      </section>
    </TomasUi>
  );
}

/* ------------------------------------------------------------------ engineering rates */

export type RateRow = {
  id: number;
  level: string;
  department: string;
  engineeringHourly: number;
  engineeringDaily: number;
  installationHourly: number;
  installationDaily: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  createdByName: string;
  createdAt: string;
};

/** Engineering rates: the rate in effect and its unit first; history (ended, scheduled, disabled) one chip away. */
export function EngineeringRatesView({
  items,
  total,
  paging,
  search,
  onSearch,
  activeOnly,
  onActiveOnly,
  loading,
  error,
  onReload,
  canWrite,
  onCreate,
  embedded,
  today,
}: {
  items: RateRow[];
  total: number;
  paging: Paging;
  search: string;
  onSearch: (value: string) => void;
  activeOnly: boolean;
  onActiveOnly: (value: boolean) => void;
  loading: boolean;
  error: string;
  onReload: () => void;
  canWrite: boolean;
  onCreate: () => void;
  embedded?: boolean;
  today: string;
}) {
  const tri = useTri();
  const money = useMoney();
  const day = useDay();
  const stateOf = (rate: RateRow): { tone: KitTone; label: string } =>
    !rate.isActive
      ? { tone: "slate", label: tri("ปิดใช้", "Disabled", "無効") }
      : rate.effectiveFrom.slice(0, 10) > today
        ? { tone: "blue", label: tri("เริ่มในอนาคต", "Starts later", "開始前") }
        : rate.effectiveTo && rate.effectiveTo.slice(0, 10) < today
          ? { tone: "slate", label: tri("สิ้นสุดแล้ว", "Ended", "終了") }
          : { tone: "green", label: tri("มีผลวันนี้", "In effect today", "本日有効") };
  const rateCell = (daily: number, hourly: number) => (
    <span className="grid justify-items-end">
      <strong className="tabular-nums">
        {money(daily)}
        <span className="text-muted-foreground text-xs font-normal"> / {tri("วัน", "day", "日")}</span>
      </strong>
      <span className="text-muted-foreground text-xs tabular-nums">
        {money(hourly)} / {tri("ชม.", "hour", "時間")}
      </span>
    </span>
  );
  const columns: Column<RateRow>[] = [
    {
      key: "who",
      label: tri("ระดับ · แผนก", "Level · department", "レベル · 部門"),
      className: "min-w-44",
      render: (rate) => (
        <span className="grid">
          <strong>{rate.level}</strong>
          <span className="text-muted-foreground text-xs">{rate.department}</span>
        </span>
      ),
    },
    { key: "engineering", label: tri("วิศวกรรม", "Engineering", "エンジニアリング"), className: "text-right", render: (rate) => rateCell(rate.engineeringDaily, rate.engineeringHourly) },
    {
      key: "installation",
      label: tri("ติดตั้งและบริการ", "Installation & service", "据付・サービス"),
      className: "text-right",
      render: (rate) => rateCell(rate.installationDaily, rate.installationHourly),
    },
    {
      key: "window",
      label: tri("ช่วงที่มีผล", "In effect", "有効期間"),
      render: (rate) => (
        <span className="grid gap-0.5 text-xs">
          <span>
            {day(rate.effectiveFrom)} – {rate.effectiveTo ? day(rate.effectiveTo) : tri("ไม่กำหนด", "open", "無期限")}
          </span>
          <Tag tone={stateOf(rate).tone}>{stateOf(rate).label}</Tag>
        </span>
      ),
    },
    {
      key: "by",
      label: tri("บันทึกโดย", "Recorded by", "登録者"),
      render: (rate) => (
        <span className="grid text-xs">
          <span>{rate.createdByName}</span>
          <span className="text-muted-foreground">{day(rate.createdAt)}</span>
        </span>
      ),
    },
  ];
  const create = canWrite ? (
    <Button type="button" size="sm" data-guide="rates.create" onClick={onCreate}>
      <NamedIcon name="plus" className="size-4" />
      {tri("อัตราใหม่", "New rate", "新しい単価")}
    </Button>
  ) : null;
  return (
    <TomasUi className="grid gap-3">
      {embedded ? null : (
        <PageHead
          title={tri("อัตราค่าแรงวิศวกรรม", "Engineering rates", "技術単価")}
          subtitle={tri(
            "อัตราต่อวันและต่อชั่วโมงตามระดับและแผนก แต่ละอัตรามีช่วงวันที่มีผล Estimate ใช้อัตราที่มีผลในวันที่บันทึก",
            "Daily and hourly rates by level and department, each with the dates it is in effect. An estimate uses the rate in effect on the day a line is saved.",
            "レベルと部門ごとの日額・時間単価。各単価には有効期間があり、見積は明細保存日に有効な単価を使います。",
          )}
          actions={create}
        />
      )}
      <div className="flex flex-wrap items-center gap-2">
        {embedded ? create : null}
        <SearchBox
          link="q"
          value={search}
          onChange={onSearch}
          placeholder={tri("ค้นหาระดับ แผนก หรือผู้บันทึก", "Search level, department or who recorded it", "レベル・部門・登録者で検索")}
          guide="rates.search"
        />
        <div role="group" aria-label={tri("แสดงอัตรา", "Rates shown", "表示する単価")} className="flex gap-1.5" data-guide="rates.scope">
          <Button type="button" size="sm" variant={activeOnly ? "default" : "outline"} aria-pressed={activeOnly} onClick={() => onActiveOnly(true)}>
            {tri("ที่เปิดใช้", "Enabled", "有効のみ")}
          </Button>
          <Button type="button" size="sm" variant={activeOnly ? "outline" : "default"} aria-pressed={!activeOnly} onClick={() => onActiveOnly(false)}>
            {tri("ทั้งหมดรวมประวัติ", "All, with history", "履歴を含むすべて")}
          </Button>
        </div>
        <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={onReload}>
          <NamedIcon name="refresh-cw" className="size-4" />
          {tri("โหลดใหม่", "Refresh", "再読み込み")}
        </Button>
      </div>
      <section className="bg-card grid min-w-0 grid-cols-[minmax(0,1fr)] rounded-md border" data-guide="rates.list">
        <div className="text-muted-foreground border-b px-4 py-2 text-xs">{tri(`${total} อัตรา`, `${total} rate(s)`, `単価 ${total}件`)}</div>
        <RecordTable
          label={tri("อัตราค่าแรงวิศวกรรม", "Engineering rates", "技術単価")}
          columns={columns}
          rows={items}
          rowKey={(rate) => String(rate.id)}
          loading={loading}
          failed={Boolean(error)}
          onRetry={onReload}
          states={states(tri)}
          paging={paging}
          empty={
            <EmptyBlock
              icon="chart-column"
              title={tri("ยังไม่มีอัตรา", "No engineering rate", "技術単価はありません")}
              hint={canWrite ? tri("เพิ่มอัตราแรกจากปุ่มอัตราใหม่", "Add the first one with New rate.", "「新しい単価」から最初の単価を追加してください。") : undefined}
            />
          }
        />
      </section>
    </TomasUi>
  );
}

/* ------------------------------------------------------------------ module templates */

export type TemplateRow = {
  id: number;
  code: string;
  name: string;
  description: string;
  categoryCode: string;
  category: string;
  projectType: string;
  status: string;
  revision: number;
  lineCount: number;
  referenceTotal: number;
  oldestPriceDate: string | null;
  usageCount: number;
  updatedByName: string;
  updatedAt: string;
};
const TEMPLATE_STATUSES = ["", "Active", "Draft", "Retired"] as const;

/** Module Templates: what each template brings into an estimate (lines, reference total per set, price age) at a glance. */
export function ModuleTemplateListView({
  items,
  total,
  paging,
  search,
  onSearch,
  status,
  onStatus,
  discipline,
  onDiscipline,
  categories,
  loading,
  failed,
  onReload,
  canCreate,
  onCreate,
  onOpen,
  today,
}: {
  items: TemplateRow[];
  total: number;
  paging: Paging;
  search: string;
  onSearch: (value: string) => void;
  status: string;
  onStatus: (value: string) => void;
  discipline: string;
  onDiscipline: (value: string) => void;
  categories: ReadonlyArray<readonly [string, string]>;
  loading: boolean;
  failed: boolean;
  onReload: () => void;
  canCreate: boolean;
  onCreate: () => void;
  onOpen: (id: number) => void;
  today: number;
}) {
  const tri = useTri();
  const money = useMoney();
  const day = useDay();
  const statusLabel = (value: string) =>
    value === "Active"
      ? tri("พร้อมใช้", "Ready to use", "使用可")
      : value === "Draft"
        ? tri("ฉบับร่าง", "Draft", "下書き")
        : value === "Retired"
          ? tri("เลิกใช้", "Retired", "廃止")
          : tri("ทุกสถานะ", "All", "すべて");
  const statusTone = (value: string): KitTone => (value === "Active" ? "green" : value === "Draft" ? "amber" : "slate");
  const ageDays = (value: string | null) => (value ? Math.floor((today - new Date(value).getTime()) / 86_400_000) : null);
  const columns: Column<TemplateRow>[] = [
    {
      key: "template",
      label: tri("Template", "Template", "テンプレート"),
      className: "min-w-60",
      render: (row) => (
        <span className="grid min-w-0">
          <OpenLink onOpen={() => onOpen(row.id)} title={tri("เปิดรายละเอียด", "Open the details", "詳細を開く")}>
            {row.name}
          </OpenLink>
          <span className="text-muted-foreground font-mono text-xs">{row.code}</span>
          {row.description ? <span className="text-muted-foreground line-clamp-1 text-xs whitespace-normal">{row.description}</span> : null}
        </span>
      ),
    },
    {
      key: "discipline",
      label: tri("หมวด", "Category", "カテゴリ"),
      render: (row) => (
        <span className="grid">
          <span>
            {row.categoryCode} {row.category}
          </span>
          {row.projectType ? <span className="text-muted-foreground text-xs">{row.projectType}</span> : null}
        </span>
      ),
    },
    {
      key: "applies",
      label: tri("ใส่เข้า Estimate แล้วได้", "Brings into an estimate", "見積へ追加される内容"),
      className: "text-right",
      render: (row) => (
        <span className="grid justify-items-end">
          <strong className="tabular-nums">{money(row.referenceTotal)}</strong>
          <span className="text-muted-foreground text-xs">{tri(`${row.lineCount} รายการ ต่อ 1 ชุด`, `${row.lineCount} item(s) per set`, `1セット ${row.lineCount}件`)}</span>
        </span>
      ),
    },
    {
      key: "age",
      label: tri("ราคาเก่าสุด", "Oldest price", "最古の価格"),
      render: (row) => {
        const age = ageDays(row.oldestPriceDate);
        return (
          <span className="grid gap-0.5 text-xs">
            <span>{day(row.oldestPriceDate)}</span>
            {age !== null && age > 180 ? <Tag tone="amber">{tri(`${age} วัน`, `${age} days`, `${age}日`)}</Tag> : null}
          </span>
        );
      },
    },
    { key: "used", label: tri("ใช้ใน Estimate", "Used", "使用"), className: "text-right", render: (row) => <span className="tabular-nums">{row.usageCount}</span> },
    { key: "status", label: tri("สถานะ", "Status", "状態"), render: (row) => <Tag tone={statusTone(row.status)}>{statusLabel(row.status)}</Tag> },
    {
      key: "updated",
      label: tri("แก้ไขล่าสุด", "Last updated", "最終更新"),
      render: (row) => (
        <span className="grid text-xs">
          <span>{row.updatedByName}</span>
          <span className="text-muted-foreground">
            {day(row.updatedAt)} · {tri("ฉบับ", "rev.", "版")} {row.revision}
          </span>
        </span>
      ),
    },
  ];
  return (
    <TomasUi className="grid gap-3">
      <PageHead
        title={tri("Template โมดูล", "Module Templates", "モジュールテンプレート")}
        subtitle={tri(
          "ชุดอุปกรณ์ที่ทีมสร้างไว้ ใส่เข้า Estimate ได้ทั้งชุด: สร้างชุด → เพิ่มรายการต่อ 1 ชุด → พร้อมใช้ → เลือกใน Estimate",
          "Sets of items the team keeps ready for any estimate: create a set → add items per set → mark it ready → pick it in an estimate.",
          "どの見積にも入れられる明細セット：作成 → 1セット分の明細を追加 → 使用可 → 見積で選択。",
        )}
        actions={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={onReload}>
              <NamedIcon name="refresh-cw" className="size-4" />
              {tri("โหลดใหม่", "Refresh", "再読み込み")}
            </Button>
            {canCreate ? (
              <Button type="button" size="sm" data-guide="template.create" onClick={onCreate}>
                <NamedIcon name="plus" className="size-4" />
                {tri("สร้าง Template", "Create template", "テンプレートを作成")}
              </Button>
            ) : null}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox
          link="q"
          value={search}
          onChange={onSearch}
          placeholder={tri("ค้นหารหัส ชื่อ รายการ หรือยี่ห้อ", "Search code, name, item or brand", "コード・名称・明細・ブランドで検索")}
          guide="template.search"
        />
        <div role="group" aria-label={tri("สถานะ", "Status", "状態")} className="flex flex-wrap gap-1.5" data-guide="template.status">
          {TEMPLATE_STATUSES.map((value) => (
            <Button key={value || "all"} type="button" size="sm" variant={status === value ? "default" : "outline"} aria-pressed={status === value} onClick={() => onStatus(value)}>
              {statusLabel(value)}
            </Button>
          ))}
        </div>
        <FiltersMenu
          guide="template.filters"
          groups={[
            {
              key: "discipline",
              label: tri("หมวด", "Category", "カテゴリ"),
              value: discipline,
              allValue: "",
              options: [{ value: "", label: tri("ทุกหมวด", "All categories", "すべてのカテゴリ") }, ...categories.map(([code, name]) => ({ value: code, label: `${code} ${name}` }))],
              onChange: onDiscipline,
            },
          ]}
        />
      </div>
      <section className="bg-card grid min-w-0 grid-cols-[minmax(0,1fr)] rounded-md border" data-guide="template.list">
        <div className="text-muted-foreground border-b px-4 py-2 text-xs">{tri(`${total} Template`, `${total} template(s)`, `テンプレート ${total}件`)}</div>
        <RecordTable
          label={tri("Template โมดูล", "Module Templates", "モジュールテンプレート")}
          columns={columns}
          rows={items}
          rowKey={(row) => String(row.id)}
          loading={loading}
          failed={failed}
          onRetry={onReload}
          states={states(tri)}
          paging={paging}
          empty={
            <EmptyBlock
              icon="package"
              title={
                search || status || discipline
                  ? tri("ไม่พบ Template ที่ตรงกัน", "No matching template", "一致するテンプレートはありません")
                  : tri("ยังไม่มี Template", "No template yet", "テンプレートはまだありません")
              }
              hint={search || status || discipline ? tri("ลองเปลี่ยนคำค้นหรือตัวกรอง", "Try another search or filter.", "検索や絞り込みを変えてください。") : undefined}
            />
          }
        />
      </section>
    </TomasUi>
  );
}

/* ------------------------------------------------------------------ labor packages */

type LaborPackageRow = {
  id: number;
  code: string;
  name: string;
  description: string;
  costType: string;
  department: string;
  projectType: string;
  status: string;
  revision: number;
  lineCount: number;
  referenceManDays: number;
  updatedByName: string;
  updatedAt: string;
};
const LABOR_STATUSES = ["", "Active", "Draft", "Retired"] as const;

/**
 * Labor Packages in the Module Templates look (owner 2026-12-09: "ใช้ UI ของแม่แบบโมดูล"): one heading, one search, the
 * status chips and a table; a package opens in a dialog, as a template does. The page (production/LaborPackageMaster.tsx)
 * keeps the data, the permissions and the details form. A package never shows a price here: internal lines are priced
 * from the rate master when they are applied.
 */
export function LaborPackageListView({
  items,
  total,
  paging,
  search,
  onSearch,
  status,
  onStatus,
  loading,
  failed,
  onReload,
  canInstall,
  onInstall,
  onOpen,
}: {
  items: LaborPackageRow[];
  total: number;
  paging: Paging;
  search: string;
  onSearch: (value: string) => void;
  status: string;
  onStatus: (value: string) => void;
  loading: boolean;
  failed: boolean;
  onReload: () => void;
  canInstall: boolean;
  onInstall: () => void;
  onOpen: (id: number) => void;
}) {
  const tri = useTri();
  const day = useDay();
  const statusLabel = (value: string) =>
    value === "Active"
      ? tri("พร้อมใช้งาน", "Ready to use", "使用可")
      : value === "Draft"
        ? tri("ฉบับร่าง", "Draft", "下書き")
        : value === "Retired"
          ? tri("เลิกใช้งาน", "Retired", "廃止")
          : tri("ทั้งหมด", "All", "すべて");
  const statusTone = (value: string): KitTone => (value === "Active" ? "green" : value === "Draft" ? "amber" : "slate");
  const columns: Column<LaborPackageRow>[] = [
    {
      key: "package",
      label: tri("ชุดค่าแรง", "Package", "パッケージ"),
      className: "min-w-60",
      render: (row) => (
        <span className="grid min-w-0">
          <OpenLink onOpen={() => onOpen(row.id)} title={tri("เปิดรายละเอียด", "Open the details", "詳細を開く")}>
            {row.name}
          </OpenLink>
          <span className="text-muted-foreground font-mono text-xs">{row.code}</span>
          {row.description ? <span className="text-muted-foreground line-clamp-1 text-xs whitespace-normal">{row.description}</span> : null}
        </span>
      ),
    },
    {
      key: "type",
      label: tri("ประเภท", "Type", "種別"),
      render: (row) => (
        <span className="grid">
          <span>{row.costType === "Installation" ? tri("งานติดตั้ง", "Installation", "据付") : tri("งานวิศวกรรม", "Engineering", "エンジニアリング")}</span>
          <span className="text-muted-foreground text-xs">{[row.department, row.projectType].filter(Boolean).join(" · ") || tri("ทุกแผนก", "All departments", "全部門")}</span>
        </span>
      ),
    },
    {
      key: "applies",
      label: tri("ใส่เข้า Estimate แล้วได้", "Brings into an estimate", "見積へ追加される内容"),
      className: "text-right",
      render: (row) => (
        <span className="grid justify-items-end">
          <strong className="tabular-nums">{tri(`${row.referenceManDays} คน-วัน`, `${row.referenceManDays} person-days`, `${row.referenceManDays} 人日`)}</strong>
          <span className="text-muted-foreground text-xs">{tri(`${row.lineCount} กิจกรรม`, `${row.lineCount} activities`, `${row.lineCount} 作業`)}</span>
        </span>
      ),
    },
    { key: "status", label: tri("สถานะ", "Status", "状態"), render: (row) => <Tag tone={statusTone(row.status)}>{statusLabel(row.status)}</Tag> },
    {
      key: "updated",
      label: tri("แก้ไขล่าสุด", "Last updated", "最終更新"),
      render: (row) => (
        <span className="grid text-xs">
          <span>{row.updatedByName}</span>
          <span className="text-muted-foreground">
            {day(row.updatedAt)} · {tri("ฉบับ", "rev.", "版")} {row.revision}
          </span>
        </span>
      ),
    },
  ];
  return (
    <TomasUi className="grid gap-3">
      <PageHead
        title={tri("ชุดค่าแรง", "Labor Packages", "工数パッケージ")}
        subtitle={tri(
          "กิจกรรม จำนวนคน และคน-วันที่ใช้ซ้ำได้: บันทึกจาก Estimate → ตรวจและเผยแพร่ → เลือกใช้ในแท็บค่าแรงของ Estimate · ราคาคิดจากอัตราค่าวิศวกรรมตอนนำไปใช้",
          "Reusable activities, staffing and person-days: save one from an estimate → review and publish → pick it on an estimate's labour tab. Prices come from the engineering rates when it is applied.",
          "再利用できる作業・人数・人日：見積から保存 → 確認して公開 → 見積の工数タブで選択。単価は適用時に技術単価から決まります。",
        )}
        actions={
          <>
            <Button type="button" variant="ghost" size="sm" disabled={loading} onClick={onReload}>
              <NamedIcon name="refresh-cw" className="size-4" />
              {tri("โหลดใหม่", "Refresh", "再読み込み")}
            </Button>
            {canInstall ? (
              <Button type="button" variant="outline" size="sm" data-guide="labor.install" onClick={onInstall}>
                <NamedIcon name="layers" className="size-4" />
                {tri("เพิ่มชุดมาตรฐานจาก Excel", "Install standard library", "標準ライブラリを追加")}
              </Button>
            ) : null}
          </>
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox link="q" value={search} onChange={onSearch} placeholder={tri("ค้นหาชื่อ รหัส หรือกิจกรรม", "Search name, code or activity", "名称・コード・作業で検索")} guide="labor.search" />
        <div role="group" aria-label={tri("สถานะ", "Status", "状態")} className="flex flex-wrap gap-1.5" data-guide="labor.status">
          {LABOR_STATUSES.map((value) => (
            <Button key={value || "all"} type="button" size="sm" variant={status === value ? "default" : "outline"} aria-pressed={status === value} onClick={() => onStatus(value)}>
              {statusLabel(value)}
            </Button>
          ))}
        </div>
      </div>
      <section className="bg-card grid min-w-0 grid-cols-[minmax(0,1fr)] rounded-md border" data-guide="labor.list">
        <div className="text-muted-foreground border-b px-4 py-2 text-xs">{tri(`${total} ชุด`, `${total} package(s)`, `${total}件`)}</div>
        <RecordTable
          label={tri("ชุดค่าแรง", "Labor Packages", "工数パッケージ")}
          columns={columns}
          rows={items}
          rowKey={(row) => String(row.id)}
          loading={loading}
          failed={failed}
          onRetry={onReload}
          states={states(tri)}
          paging={paging}
          empty={
            <EmptyBlock
              icon="layers"
              title={
                search || status ? tri("ไม่พบชุดค่าแรงที่ตรงกัน", "No matching packages", "一致するパッケージはありません") : tri("ยังไม่มีชุดค่าแรง", "No labor packages yet", "工数パッケージはまだありません")
              }
              hint={
                search || status
                  ? tri("ลองเปลี่ยนคำค้นหรือตัวกรอง", "Try another search or filter.", "検索や絞り込みを変えてください。")
                  : tri(
                      "กด 'บันทึกเป็นชุดค่าแรง' บนงานค่าแรงของ Estimate แล้วชุดจะขึ้นที่นี่เป็นฉบับร่าง",
                      "Use Save as labor package on an estimate's work package; it appears here as a draft.",
                      "見積の作業パッケージで「工数パッケージとして保存」を使うと、ここに下書きとして表示されます。",
                    )
              }
            />
          }
        />
      </section>
    </TomasUi>
  );
}
