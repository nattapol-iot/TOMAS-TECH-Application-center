"use client";

import { confirmDialog } from "../dialogs";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EstimateModuleEditor } from "./EstimateModuleEditor";
import { EstimateModuleQuantityCells } from "./EstimateModuleQuantityCells";
import { useDraftHold } from "./RecordPresence";
import { automaticLaborCategory } from "../../../lib/erp-category-suggest";
import { classifyErpGroups, erpSheetAmounts, erpGroupsByMember, erpKeyOfBreakdownKey, splitRowsByCategory, type ErpGroup } from "../../../lib/erp-estimate-groups";
import { ERP_COST_CATEGORIES, ERP_ESTIMATE_TEMPLATE_VERSION, buildErpEstimateWorkbook, downloadErpEstimateWorkbookBytes, erpEstimateWorkbookFilename } from "../../../lib/erp-estimate-workbook";
import {
  LABOR_MODULE_NAMES,
  erpSheetQuantity,
  breakdownSheetModules,
  buildEstimateCostBreakdown,
  groupErpLaborSections,
  type BreakdownLine,
  type BreakdownSection,
} from "../../../lib/estimate-cost-breakdown";
import { ESTIMATE_OVERHEAD_ENABLED } from "../../../lib/feature-flags";
import { estimateBusinessDate, estimateUxCopy } from "../../../lib/estimate-ux";
import {
  createEstimateErpGroup,
  deleteEstimateErpGroup,
  loadEstimateErpSummary,
  loadEstimateModuleDetails,
  recordEstimateErpExport,
  refreshEstimateErp,
  sendEstimateToErp,
  updateEstimateErpGroup,
  updateEstimateErpMappings,
  updateEstimateModuleDetails,
  type EstimateCostWorkspace,
  type EstimateErpCategory,
  type EstimateErpSourceType,
  type EstimateErpSheetRow,
  type EstimateErpSummary,
  type EstimateModuleDetail,
} from "../api-client";
import { LocalizedText } from "../LocalizedText";
import { currentLocale } from "../i18n";
import { EmptyState, Icon, Modal, Panel } from "../ui";

/*
 * The ERP sheet.
 *
 * This page is the document that leaves the estimate: the seven ERP categories are
 * its headings, and every row under them is one line of the exported workbook. So
 * the page has exactly three jobs — say which heading a line belongs under, say how
 * many lines the sheet writes, and hand the file over.
 *
 * Classification and merging preserve amounts. A cost module's Set quantity
 * multiplies its summary amount on the server, while components remain per-set.
 * Row amounts come from the ERP API so the sheet, canonical total and export agree.
 * Internal engineering cost only; no selling figures exist here.
 */

type ErpLine = EstimateErpSummary["lines"][number];
type DraftCategory = EstimateErpCategory | "Unmapped";
/** One line of the sheet: a module, a standalone item, or several of either written as one. */
type SheetRow = {
  key: string;
  detailKey: string;
  title: string;
  lines: BreakdownLine[];
  erpKeys: string[];
  standalone: boolean;
  merged: number | null;
  source: BreakdownSection;
  amount: number;
  inHouse: number;
  outsourced: number;
};
type SheetHeading = { key: string; category: string; ordinal: number; rows: SheetRow[]; amount: number; inHouse: number; outsourced: number };

const money = (value: number) => new Intl.NumberFormat(currentLocale(), { style: "currency", currency: "THB", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
const quantity = (value: number) => new Intl.NumberFormat(currentLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(value);
const erpKey = (line: ErpLine) => `${line.sourceType}:${line.sourceId ?? "estimate"}`;
const bytesToBase64 = (bytes: Uint8Array) => {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return btoa(binary);
};

/**
 * The name a line is written under, edited where it is read.
 *
 * A sheet is typed into, so the field behaves the way a grid cell does: it reads
 * as text until it is pointed at, it takes the whole name however long that is,
 * and moving on commits it — Enter, or simply leaving for the next field. Escape
 * puts the old name back. There are no save buttons because a page full of them
 * is a page nobody wants to fill in.
 *
 * Hardware lines are excluded by the page, not here: their names are the purchased
 * items themselves and belong to whoever buys them.
 */
function SheetLineName({ value, onSave }: { value: string; onSave: (next: string) => Promise<void> }) {
  const say = (th: string, en: string, ja: string) => estimateUxCopy(currentLocale(), th, en, ja);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const committing = useRef(false);
  // Leaving the field commits; a commit that failed leaves the name unsaved, and held.
  useDraftHold(draft.trim() !== value.trim());
  // The field is as tall as the name it holds; a long scope of work is not a secret.
  const fit = (node: HTMLTextAreaElement | null) => {
    if (node) {
      node.style.height = "auto";
      node.style.height = node.scrollHeight + "px";
    }
  };
  const commit = async (next: string) => {
    const wanted = next.trim();
    if (committing.current || !wanted || wanted === value.trim()) return;
    committing.current = true;
    setSaving(true);
    setError("");
    try {
      await onSave(wanted);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : say("บันทึกไม่สำเร็จ", "Could not be saved", "保存できませんでした"));
    } finally {
      committing.current = false;
      setSaving(false);
    }
  };
  return (
    <div className={saving ? "cb-line-name saving" : "cb-line-name"}>
      <textarea
        rows={1}
        ref={fit}
        value={draft}
        maxLength={200}
        disabled={saving}
        spellCheck={false}
        aria-label={say("ชื่อบรรทัด", "Line name", "行の名前")}
        title={say(
          "พิมพ์แก้ได้เลย · Enter หรือคลิกที่อื่นเพื่อบันทึก · Esc เพื่อคืนค่าเดิม",
          "Type to change it · Enter or click away to save · Esc to put it back",
          "そのまま入力 · Enter か他をクリックで保存 · Esc で元に戻す",
        )}
        onChange={(event) => {
          setDraft(event.target.value);
          fit(event.currentTarget);
        }}
        onBlur={() => {
          void commit(draft);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void commit(draft);
          }
          if (event.key === "Escape" && !saving) {
            event.preventDefault();
            setDraft(value);
            setError("");
          }
        }}
      />
      {error ? (
        <small role="alert" className="soft-warn">
          {error}
        </small>
      ) : null}
    </div>
  );
}

export function EstimateErpSheetPanel({
  workspace,
  onChanged,
  notify,
  onDirtyChange,
  onOpenTab,
  onUnclassifiedChange,
  onExportChange,
  onSheetRowsChange,
  hideReadiness = false,
}: {
  onDirtyChange?: (dirty: boolean) => void;
  /** The rows the ERP gets, when the sheet can give them now — approval sends them with the approver's sign-in. */
  onSheetRowsChange?: (rows: (() => EstimateErpSheetRow[]) | null) => void;
  /** How many lines (contingency included) still have no ERP category, once the sheet has loaded. */
  onUnclassifiedChange?: (count: number) => void;
  /** The export, when it may run now — the workspace header offers it too. */
  onExportChange?: (exportNow: (() => void) | null) => void;
  hideReadiness?: boolean;
  onOpenTab?: (tab: "validation" | "assignment") => void;
  workspace: EstimateCostWorkspace;
  onChanged: (message: string) => Promise<void>;
  notify: (message: string) => void;
}) {
  const copy = (th: string, en: string, ja: string) => estimateUxCopy(currentLocale(), th, en, ja);
  const locale = currentLocale();
  const unmappedLabel = copy("ยังไม่จัดหมวด", "Unmapped", "未分類");
  const inHouseLabel = copy("ทำเอง", "In-house", "内製");
  const outsourcedLabel = copy("จ้างภายนอก", "Outsourced", "外注");
  const labels = useMemo(
    () => ({
      manhour: estimateUxCopy(locale, "ค่าแรงวิศวกรรม", "Engineering man-hour", "技術工数"),
      expenses: estimateUxCopy(locale, "ค่าใช้จ่ายโครงการ", "Project expenses", "プロジェクト経費"),
      other: estimateUxCopy(locale, "ต้นทุนโครงการอื่น", "Other project cost", "その他プロジェクト原価"),
      manDayUnit: estimateUxCopy(locale, "คน-วัน", "Man-day", "人日"),
    }),
    [locale],
  );

  const [summary, setSummary] = useState<EstimateErpSummary | null>(null);
  const [moduleDetails, setModuleDetails] = useState<EstimateModuleDetail[]>([]);
  const [drafts, setDrafts] = useState<Record<string, DraftCategory>>({});
  const [search, setSearch] = useState("");
  const [unmappedOnly, setUnmappedOnly] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [editingRemark, setEditingRemark] = useState(false);
  /* The sheet opens showing everything, because it is a document before it is a
     list; folding a heading is for working through a long one. */
  const [folded, setFolded] = useState<Set<string>>(new Set());
  /* A heading someone adds by hand holds no line, so there is nothing to store: it
     is a place to drop a row, and it lasts as long as the page is open. */
  const [addedHeadings, setAddedHeadings] = useState<string[]>([]);
  const [dragged, setDragged] = useState<{ key: string; erpKeys: string[]; category: string } | null>(null);
  const [dropTarget, setDropTarget] = useState("");
  const [merge, setMerge] = useState<{ title: string; group: ErpGroup | null; members: Array<{ sourceType: EstimateErpSourceType; sourceId: number }> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [erpBusy, setErpBusy] = useState<"" | "send" | "refresh">("");
  const [erpError, setErpError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const loaded = await loadEstimateErpSummary(workspace.header.id);
      setSummary(loaded);
      setModuleDetails(await loadEstimateModuleDetails(workspace.header.id));
      /* A reload must not discard a classification nobody has saved yet; a draft that
         now equals the stored value is simply dropped. */
      setDrafts((current) =>
        Object.fromEntries(
          loaded.lines.map((line) => {
            const key = erpKey(line);
            const pending = current[key];
            return [key, pending !== undefined && pending !== line.erpCategory ? pending : line.erpCategory];
          }),
        ),
      );
      setSelected((current) => new Set([...current].filter((key) => loaded.lines.some((line) => erpKey(line) === key))));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The ERP sheet could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [workspace.header.id]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load, workspace.header.rowVersion]);

  const erpByKey = useMemo(() => new Map((summary?.lines ?? []).map((line) => [erpKey(line), line])), [summary]);
  const groups = useMemo(() => summary?.groups ?? [], [summary]);
  const groupsByMember = useMemo(() => erpGroupsByMember(groups), [groups]);
  const draftOf = useCallback((line: ErpLine) => drafts[erpKey(line)] ?? line.erpCategory, [drafts]);
  /* Null means "not a line of the sheet": a price-set component is priced inside
     its header, so the ERP side never carries it and it follows its row. */
  const categoryOfLine = useCallback(
    (line: BreakdownLine) => {
      const key = erpKeyOfBreakdownKey(line.key);
      const erp = key ? erpByKey.get(key) : undefined;
      return erp ? draftOf(erp) : null;
    },
    [erpByKey, draftOf],
  );

  /* A merged line the export would refuse to write must not be drawn as merged
     here, or the screen promises a line the file does not contain. It stops being
     one line when its rows are deleted down to fewer than two, or when they stop
     agreeing on a category — neither of which happens on this page, and both of
     which happen in the tabs that own the cost. */
  const { foldable, broken } = useMemo(() => classifyErpGroups(summary?.lines ?? [], groups, draftOf), [summary, groups, draftOf]);
  const foldableByMember = useMemo(() => erpGroupsByMember(foldable), [foldable]);

  const unsaved = useMemo(() => (summary?.lines ?? []).filter((line) => draftOf(line) !== line.erpCategory), [summary, draftOf]);
  useEffect(() => {
    onDirtyChange?.(unsaved.length > 0);
  }, [unsaved.length, onDirtyChange]);
  useEffect(() => {
    if (!unsaved.length) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved.length]);
  const canEdit = Boolean(summary?.capabilities.canEditMappings) && !busy && !loading;
  const approvedOverhead = !ESTIMATE_OVERHEAD_ENABLED || summary?.overhead.state === "Applied" || summary?.overhead.state === "Zero";
  const overheadAmount = Number(summary?.overhead.amount ?? 0);
  const { totals, contingencyRate } = workspace.header;

  /* The cost ledgers decide what a row is; this page only decides where it sits.
     A row is a module, a standalone item or a merged line, and one whose own lines
     disagree on a category appears under each heading carrying just its part. */
  const sections = useMemo(() => {
    const labour = (summary?.lines ?? []).filter((line) => line.sourceType === "ManhourLine");
    return groupErpLaborSections(
      buildEstimateCostBreakdown(workspace, labels),
      new Map(labour.map((line) => ["manhour:" + line.sourceId, draftOf(line)])),
      new Set(labour.filter((line) => line.manualOverride || draftOf(line) !== line.erpCategory).map((line) => "manhour:" + line.sourceId)),
    );
  }, [workspace, labels, summary, draftOf]);

  const headings = useMemo<SheetHeading[]>(() => {
    const collected = new Map<string, SheetRow[]>();
    const modules = breakdownSheetModules(sections, (line) => {
      const key = erpKeyOfBreakdownKey(line.key);
      const group = key ? foldableByMember.get(key) : undefined;
      return group ? { id: group.id, title: group.title } : null;
    });
    for (const part of splitRowsByCategory(modules, categoryOfLine)) {
      const rows = collected.get(part.category) ?? [];
      rows.push({
        key: part.key,
        detailKey: part.row.key,
        title: part.row.title,
        lines: part.lines,
        source: part.row.source,
        standalone: part.row.standalone,
        merged: part.row.merged,
        erpKeys: part.lines.map((line) => erpKeyOfBreakdownKey(line.key)).filter((key): key is string => key !== null && erpByKey.has(key)),
        ...erpSheetAmounts(part.lines, erpByKey),
      });
      collected.set(part.category, rows);
    }
    return [...ERP_COST_CATEGORIES, "Unmapped"]
      .filter((category) => collected.has(category) || addedHeadings.includes(category))
      .map((category, index) => {
        const rows = collected.get(category) ?? [];
        return {
          key: "erp:" + category,
          category,
          ordinal: index + 1,
          rows,
          amount: rows.reduce((total, row) => total + row.amount, 0),
          inHouse: rows.reduce((total, row) => total + row.inHouse, 0),
          outsourced: rows.reduce((total, row) => total + row.outsourced, 0),
        };
      });
  }, [sections, categoryOfLine, foldableByMember, erpByKey, addedHeadings]);

  const unusedHeadings = ERP_COST_CATEGORIES.filter((category) => !headings.some((heading) => heading.category === category));
  const rowCount = headings.reduce((total, heading) => total + heading.rows.length, 0);
  const selectedRows = headings.flatMap((heading) => heading.rows).filter((row) => row.erpKeys.length > 0 && row.erpKeys.every((key) => selected.has(key)));
  const selectableRows = headings.flatMap((heading) => heading.rows).filter((row) => row.erpKeys.length > 0);
  const allSelected = selectableRows.length > 0 && selectableRows.every((row) => row.erpKeys.every((key) => selected.has(key)));
  /* Contingency has no row, but approval still needs its category, so the foot of the sheet carries the choice. */
  const contingencyLine = (summary?.lines ?? []).find((line) => line.sourceType === "Contingency" && Math.abs(line.amount) > 0.005) ?? null;
  /* One written line carries one category, so a merge only ever gathers rows that
     already sit under the same heading — the sheet must not move money between
     categories to tidy up a name. */
  const mergeable =
    selectedRows.length >= 2 &&
    !unsaved.length &&
    new Set(selectedRows.map((row) => categoryOfLine(row.lines[0]))).size === 1 &&
    // A row already promised to a merged line — even a broken one — cannot join another.
    selectedRows.every((row) => row.merged === null && row.erpKeys.every((key) => !groupsByMember.has(key)));

  const classify = (erpKeys: string[], category: DraftCategory) =>
    setDrafts((current) => {
      const next = { ...current };
      for (const key of erpKeys) if (erpByKey.has(key)) next[key] = category;
      return next;
    });
  const toggleRow = (row: SheetRow, checked: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      for (const key of row.erpKeys)
        if (checked) next.add(key);
        else next.delete(key);
      return next;
    });

  const saveClassification = async () => {
    if (!summary || !unsaved.length) return;
    setBusy(true);
    setError("");
    try {
      await updateEstimateErpMappings(
        workspace.header.id,
        workspace.header.rowVersion,
        unsaved.map((line) => ({
          sourceType: line.sourceType,
          sourceId: line.sourceId,
          erpCategory: draftOf(line) as EstimateErpCategory,
          mappingRowVersion: line.mappingRowVersion,
        })),
      );
      await onChanged(copy("บันทึกการจัดหมวดแล้ว", "Classification saved", "分類を保存しました"));
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The classification could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const saveMerge = async () => {
    const draft = merge;
    if (!draft || !draft.title.trim()) return;
    setBusy(true);
    setError("");
    try {
      if (draft.group) {
        await updateEstimateErpGroup(workspace.header.id, draft.group.id, workspace.header.rowVersion, draft.group.rowVersion, {
          title: draft.title.trim(),
          quantity: draft.group.quantity,
          unit: draft.group.unit,
        });
      } else {
        await createEstimateErpGroup(workspace.header.id, workspace.header.rowVersion, { title: draft.title.trim(), members: draft.members });
      }
      setMerge(null);
      setSelected(new Set());
      await onChanged(draft.group ? copy("เปลี่ยนชื่อบรรทัดแล้ว", "Line renamed", "行の名前を変更しました") : copy("เขียนรวมเป็นบรรทัดเดียวแล้ว", "Written as one line", "1行にまとめました"));
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The line could not be saved.");
    } finally {
      setBusy(false);
    }
  };

  const renameRow = async (row: SheetRow, detailKey: string, merged: ErpGroup | null, next: string) => {
    if (merged) await updateEstimateErpGroup(workspace.header.id, merged.id, workspace.header.rowVersion, merged.rowVersion, { title: next, quantity: merged.quantity, unit: merged.unit });
    // Quantity and unit are left out so the server keeps the ones it already has.
    else await updateEstimateModuleDetails(workspace.header.id, workspace.header.rowVersion, { moduleKey: detailKey, title: next, remark: null });
    await onChanged(copy("เปลี่ยนชื่อบรรทัดแล้ว", "Line renamed", "行の名前を変更しました"));
    await load();
  };

  const splitMerged = async (group: ErpGroup) => {
    setBusy(true);
    setError("");
    try {
      await deleteEstimateErpGroup(workspace.header.id, group.id, workspace.header.rowVersion);
      await onChanged(copy("แยกกลับเป็นรายการเดิมแล้ว", "Split back into lines", "まとめを解除しました"));
      await load();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The line could not be split.");
    } finally {
      setBusy(false);
    }
  };

  /* A row's name and the record it is stored in, in one place: the sheet and the
     file must never disagree about which line they are talking about. */
  const detailKeyOf = (row: SheetRow) => (row.source.kind === "manhour" && LABOR_MODULE_NAMES[row.source.title] ? row.source.key : row.detailKey);
  const mergedOf = (row: SheetRow) => (row.merged === null ? null : (groups.find((group) => group.id === row.merged) ?? null));
  const titleOf = (row: SheetRow) => {
    const merged = mergedOf(row);
    if (merged) return merged.title;
    const detail = moduleDetails.find((entry) => entry.moduleKey === detailKeyOf(row));
    return row.source.kind === "cost-items" ? row.title : (detail?.title ?? row.title);
  };
  const quantityKeyOf = (row: SheetRow) => (row.source.kind === "cost-items" ? "erp:" + detailKeyOf(row) : detailKeyOf(row));
  const ledgerOf = (row: SheetRow) => (row.source.categoryCode ? row.source.categoryCode + " " + row.source.title : row.source.title);

  /*
   * The file says what the sheet says.
   *
   * It used to be written from the cost lines themselves, so a row the sheet shows
   * as one module — "Master PLC : Data gateway", two sets — arrived in Excel as the
   * seven parts inside it. The sheet is the document: one row per module or merged
   * line, and the items behind them stay where they are maintained.
   *
   * A detail that belongs to a single item — its supplier, brand, lead time or
   * quotation — is written only where every item in the row agrees on it. Anything
   * else would be one item's fact presented as the row's.
   */
  const exportRows = () => {
    const agreed = (values: Array<string | null | undefined>) => {
      const distinct = new Set(values.map((value) => (value ?? "").trim()).filter(Boolean));
      return distinct.size === 1 ? [...distinct][0]! : undefined;
    };
    const round = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;
    const rows = headings.flatMap((heading) =>
      heading.rows.map((row) => {
        const merged = mergedOf(row);
        const detail = moduleDetails.find((entry) => entry.moduleKey === detailKeyOf(row));
        const { quantity: rowQuantity, unit: rowUnit } = erpSheetQuantity(
          row,
          merged,
          detail,
          moduleDetails.find((entry) => entry.moduleKey === quantityKeyOf(row)),
        );
        const erpLines = row.erpKeys.map((key) => erpByKey.get(key)).filter((line): line is ErpLine => Boolean(line));
        return {
          sourceType: erpLines[0]?.sourceType ?? "CostItem",
          sourceId: erpLines[0]?.sourceId ?? null,
          description: titleOf(row),
          internalCategory: ledgerOf(row),
          amount: round(row.amount),
          erpCategory: heading.category as EstimateErpCategory | "Unmapped",
          mappingRowVersion: null,
          copiedFromRevision: null,
          supplier: agreed(erpLines.map((line) => line.supplier)),
          brand: agreed(erpLines.map((line) => line.brand)),
          leadTime: agreed(erpLines.map((line) => line.leadTime)),
          quoteRevision: agreed(erpLines.map((line) => line.quoteRevision)),
          unitPrice: rowQuantity > 0 ? round(row.amount / rowQuantity) : round(row.amount),
          quantity: rowQuantity,
          unit: rowUnit,
        };
      }),
    );
    /* Contingency is a figure of the estimate rather than a line of any ledger, so
       it has no row on the sheet — and the file has to carry it or it stops adding
       up to the estimate it came from. */
    const contingency = (summary?.lines ?? [])
      .filter((line) => line.sourceType === "Contingency" && Math.abs(line.amount) > 0.005)
      .map((line) => ({
        sourceType: line.sourceType,
        sourceId: line.sourceId,
        description: line.description,
        internalCategory: line.internalCategory,
        amount: round(line.amount),
        erpCategory: draftOf(line),
        mappingRowVersion: null,
        copiedFromRevision: null,
        unitPrice: round(line.amount),
        quantity: 1,
        unit: line.unit ?? "lot",
      }));
    return [...rows, ...contingency];
  };

  const exportWorkbook = async () => {
    if (!summary || workspace.header.status !== "Approved" || !summary.capabilities.canExport || unsaved.length || !approvedOverhead) return;
    setBusy(true);
    setError("");
    try {
      const filename = erpEstimateWorkbookFilename(workspace.header.number, workspace.header.projectName, workspace.header.revision);
      const bytes = buildErpEstimateWorkbook({
        metadata: {
          projectName: workspace.header.projectName,
          customer: workspace.header.customerName,
          shortName: workspace.header.projectName,
          projectNumber: workspace.header.inquiryNumber,
          revision: `R${String(workspace.header.revision).padStart(2, "0")}`,
          revisionDescription: workspace.header.status,
          creator: workspace.header.ownerName,
          exportDate: estimateBusinessDate(new Date(), process.env.NEXT_PUBLIC_BUSINESS_TIME_ZONE ?? "Asia/Bangkok"),
        },
        summary: { ...summary, lines: exportRows() },
        approvedOverhead: { amount: overheadAmount, approved: approvedOverhead },
        /* Every cost item again, one sheet per category after Summary cost; a price set's members say so. */
        costItems: workspace.costItems.map((line) => ({
          categoryCode: line.categoryCode,
          category: line.category,
          module: line.module,
          modelPartNumber: line.model || line.itemCode,
          description: line.description,
          supplier: line.supplierName ?? "",
          brand: line.brand,
          unitPrice: Number(line.unitCost),
          quantity: Number(line.quantity),
          unit: line.unit,
          amount: Number(line.lineTotal),
          remark: [line.isPriceSet ? "Price set" : line.priceSetKey ? "In price set" : "", line.remark ?? ""].filter(Boolean).join(" · "),
        })),
      });
      const digestInput = new Uint8Array(bytes.byteLength);
      digestInput.set(bytes);
      const digest = await crypto.subtle.digest("SHA-256", digestInput.buffer);
      const sha256 = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      await recordEstimateErpExport(workspace.header.id, {
        estimateRowVersion: summary.estimateRowVersion,
        templateVersion: ERP_ESTIMATE_TEMPLATE_VERSION,
        sha256,
        filename,
        fileBase64: bytesToBase64(bytes),
      });
      downloadErpEstimateWorkbookBytes(bytes, filename);
      notify(copy("ส่งออกไฟล์ ERP แล้ว", "ERP workbook exported", "ERPファイルを出力しました"));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "The ERP workbook could not be created.");
    } finally {
      setBusy(false);
    }
  };

  /* Dragging is the classification: a row is dropped on the heading it belongs
     under, never at a position. The order inside a heading comes from the ledgers
     the rows were built in, and no line order can express an order across them. */
  const allowDrop = (event: React.DragEvent, category: string) => {
    if (!canEdit || !dragged || dragged.category === category) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDropTarget(category);
  };
  const dropInto = (event: React.DragEvent, category: string) => {
    event.preventDefault();
    const row = dragged;
    setDragged(null);
    setDropTarget("");
    if (!canEdit || !row || row.category === category) return;
    classify(row.erpKeys, category as DraftCategory);
  };

  const renderRow = (heading: SheetHeading, row: SheetRow, index: number) => {
    const detailKey = detailKeyOf(row);
    const detail = moduleDetails.find((entry) => entry.moduleKey === detailKey);
    const merged = mergedOf(row);
    const title = titleOf(row);
    const { quantity: rowQuantity, unit: rowUnit } = erpSheetQuantity(
      row,
      merged,
      detail,
      moduleDetails.find((entry) => entry.moduleKey === quantityKeyOf(row)),
    );
    const isSelected = row.erpKeys.length > 0 && row.erpKeys.every((key) => selected.has(key));
    const open = opened.has(row.key);
    /* The rule that derives a labour category is a default, not a veto. Offering it
       back as one click keeps an override visible and reversible. */
    const derivedSet = new Set(row.erpKeys.map((key) => automaticLaborCategory(erpByKey.get(key)!)).filter((value) => value !== null));
    const derived = derivedSet.size === 1 ? [...derivedSet][0]! : null;
    /* Cost modules are one summary set. Their component quantities are edited
       in the cost ledger, never scaled from this summary. */
    /* Hardware lines are the purchased items themselves, so their names are not the
       sheet's to reword. A standalone item has no module behind it to rename — its
       description belongs to the line, and is edited in the tab that owns it. */
    const nameEditable =
      canEdit &&
      !unsaved.length &&
      heading.category !== "Hardware" &&
      (merged !== null ||
        (!row.standalone &&
          (row.source.kind === "cost-items"
            ? workspace.capabilities.canEditCostItems
            : row.source.kind === "manhour"
              ? Boolean(LABOR_MODULE_NAMES[row.source.title]) && workspace.capabilities.canEditAllSections
              : row.source.kind === "expenses"
                ? workspace.capabilities.canEditExpenses
                : workspace.capabilities.canEditOtherCosts)));
    const canEditUnit =
      !row.standalone &&
      (row.source.kind === "cost-items"
        ? workspace.capabilities.canEditCostItems
        : row.source.kind === "manhour"
          ? Boolean(LABOR_MODULE_NAMES[row.source.title]) && workspace.capabilities.canEditAllSections
          : row.source.kind === "expenses"
            ? workspace.capabilities.canEditExpenses
            : workspace.capabilities.canEditOtherCosts);

    return (
      <Fragment key={row.key}>
        <tr className={isSelected ? "cb-line selected" : "cb-line"} onDragOver={(event) => allowDrop(event, heading.category)} onDrop={(event) => dropInto(event, heading.category)}>
          <td className="cb-num-col muted">
            {canEdit && row.erpKeys.length ? (
              <input type="checkbox" className="cb-check" checked={isSelected} aria-label={"Select " + title} onChange={(event) => toggleRow(row, event.target.checked)} />
            ) : null}
            {heading.ordinal}-{index + 1}
          </td>
          <td className="cb-desc-cell">
            {nameEditable ? (
              <SheetLineName key={`${row.key}:${title}`} value={title} onSave={(next) => renameRow(row, detailKey, merged, next)} />
            ) : (
              <div className="cb-line-name">
                <strong>{title}</strong>
              </div>
            )}
            {/* Everything about the row that is not its name, on one line under it. */}
            <div className="cb-line-meta">
              {merged ? <span className="badge blue">{copy("รวมเป็นบรรทัดเดียว", "One line", "1行")}</span> : null}
              {/* Where the money lives. The sheet classifies the line; it does not move it. */}
              <span className="cb-code">{row.source.categoryCode ? row.source.categoryCode + " " + row.source.title : row.source.title}</span>
              <button
                type="button"
                className="est-lines-link"
                aria-expanded={open}
                title={open ? copy("ซ่อนรายการ", "Hide the lines", "明細を閉じる") : copy("ดูรายการ", "Show the lines", "明細を表示")}
                onClick={() =>
                  setOpened((current) => {
                    const next = new Set(current);
                    if (next.has(row.key)) next.delete(row.key);
                    else next.add(row.key);
                    return next;
                  })
                }
              >
                {row.lines.length} {copy("รายการ", "lines", "明細")}
              </button>
              {merged && !nameEditable ? (
                <button type="button" className="chip" disabled={!canEdit} onClick={() => setMerge({ title: merged.title, group: merged, members: [] })}>
                  {copy("เปลี่ยนชื่อ", "Rename", "名前を変更")}
                </button>
              ) : null}
              {merged ? (
                <button
                  type="button"
                  className="chip"
                  disabled={!canEdit}
                  onClick={() => {
                    void splitMerged(merged);
                  }}
                >
                  {copy("แยกกลับ", "Split back", "まとめを解除")}
                </button>
              ) : null}
            </div>
          </td>
          {canEditUnit || merged ? (
            <EstimateModuleQuantityCells
              key={`${row.key}:${rowQuantity}:${rowUnit}`}
              name={title}
              quantity={rowQuantity}
              unit={rowUnit}
              showCostRatio={false}
              units={moduleDetails.map((entry) => entry.unit ?? "Set")}
              disabled={!canEdit || unsaved.length > 0}
              onSave={async (nextQuantity, nextUnit) => {
                setBusy(true);
                try {
                  if (merged)
                    await updateEstimateErpGroup(workspace.header.id, merged.id, workspace.header.rowVersion, merged.rowVersion, { title: merged.title, quantity: nextQuantity, unit: nextUnit });
                  else
                    await updateEstimateModuleDetails(workspace.header.id, workspace.header.rowVersion, { moduleKey: quantityKeyOf(row), title, remark: null, quantity: nextQuantity, unit: nextUnit });
                  await onChanged(copy("บันทึกจำนวนและหน่วยแล้ว", "Quantity and unit saved", "数量と単位を保存しました"));
                  await load();
                } finally {
                  setBusy(false);
                }
              }}
            />
          ) : (
            <>
              <td className="num">{quantity(rowQuantity)}</td>
              <td>{rowUnit}</td>
            </>
          )}
          <td className="num cb-unit-cost">
            {heading.category === "Hardware" && rowQuantity > 0 ? (
              <>
                {money(row.amount / rowQuantity)}
                <small className="muted"> /{rowUnit}</small>
              </>
            ) : null}
          </td>
          <td className="num">
            <strong>{money(row.amount)}</strong>
          </td>
          <td className="cb-erp-col">
            <div className="cb-module-controls">
              <select
                disabled={!canEdit || !row.erpKeys.length}
                aria-label={"ERP category for " + title}
                className={heading.category === "Unmapped" ? "est-unmapped" : undefined}
                value={heading.category}
                onChange={(event) => classify(row.erpKeys, event.target.value as DraftCategory)}
              >
                <option value="Unmapped">{unmappedLabel}</option>
                {ERP_COST_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
              {derived && heading.category !== derived ? (
                <button
                  type="button"
                  className="chip"
                  disabled={!canEdit}
                  title={copy(
                    `ระบบอ่านรายการนี้เป็น ${derived} จาก cost type / ผู้ให้บริการ / แผนก — กดเพื่อคืนค่าอัตโนมัติ`,
                    `The labour rule reads this as ${derived} from cost type, provider and discipline — click to hand it back`,
                    `労務ルールでは ${derived} です — クリックで自動に戻す`,
                  )}
                  onClick={() => classify(row.erpKeys, derived as DraftCategory)}
                >
                  ↺ {derived}
                </button>
              ) : null}
              <span className="row-actions">
                <button
                  type="button"
                  className="icon-btn cost-drag-handle"
                  draggable={canEdit}
                  disabled={!canEdit}
                  title={copy("ลากไปวางที่หัวข้ออื่นเพื่อเปลี่ยนหมวด", "Drag onto another heading to change the category", "他の見出しにドラッグして分類を変更")}
                  aria-label={"Drag " + title + " to another heading"}
                  onDragStart={(event) => {
                    setDragged({ key: row.key, erpKeys: row.erpKeys, category: heading.category });
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", row.key);
                  }}
                  onDragEnd={() => {
                    setDragged(null);
                    setDropTarget("");
                  }}
                >
                  ⠿
                </button>
              </span>
            </div>
          </td>
        </tr>
        {open
          ? row.lines.map((line) => (
              <tr key={line.key} className="cb-line">
                <td />
                <td style={{ paddingLeft: 28 }}>
                  {line.title}
                  <div className="muted">
                    {line.details.join(" · ")} · {line.source === "in-house" ? inHouseLabel : outsourcedLabel} · <LocalizedText text="Unit cost" />:{" "}
                    {line.priceSetKey && !line.isPriceSet ? copy("รวมในราคาเซ็ต", "Included in set", "セットに含む") : money(line.unitCost)}
                  </div>
                </td>
                <td className="num">{quantity(line.quantity)}</td>
                <td>{line.unit}</td>
                <td />
                <td className="num">{line.priceSetKey && !line.isPriceSet ? "—" : money(line.amount)}</td>
                <td />
              </tr>
            ))
          : null}
      </Fragment>
    );
  };

  const matchesSearch = (row: SheetRow) =>
    !search.trim() || [titleOf(row), row.source.title, ...row.lines.flatMap((line) => [line.title, ...line.details])].join(" ").toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  const hasVisibleRows = headings.some((heading) => (!unmappedOnly || heading.category === "Unmapped") && heading.rows.some(matchesSearch));
  const renderHeading = (heading: SheetHeading) => {
    if (unmappedOnly && heading.category !== "Unmapped") return null;
    const query = search.trim().toLocaleLowerCase();
    const visibleRows = heading.rows.filter(matchesSearch);
    if (query && !visibleRows.length) return null;
    const empty = heading.rows.length === 0;
    const open = !folded.has(heading.key);
    return (
      <tbody key={heading.key}>
        <tr
          className={`cb-section${open ? " open" : ""}${heading.category === "Unmapped" ? " unmapped" : ""}${dropTarget === heading.category ? " cost-drop-module" : ""}`}
          aria-expanded={open}
          onDragOver={(event) => allowDrop(event, heading.category)}
          onDrop={(event) => dropInto(event, heading.category)}
        >
          <td className="cb-num-col">
            <button
              type="button"
              className="cb-toggle"
              disabled={empty}
              aria-label={open ? copy("ย่อหัวข้อ", "Collapse the heading", "見出しを閉じる") : copy("ขยายหัวข้อ", "Expand the heading", "見出しを開く")}
              onClick={() =>
                setFolded((current) => {
                  const next = new Set(current);
                  if (next.has(heading.key)) next.delete(heading.key);
                  else next.add(heading.key);
                  return next;
                })
              }
            >
              <Icon name={open ? "chevronDown" : "chevronRight"} />
            </button>
            <strong>{heading.ordinal}</strong>
          </td>
          <td>
            {heading.category === "Unmapped" ? <Icon name="alertTriangle" /> : null}
            <strong className="cb-title">
              {heading.category === "Unmapped" ? unmappedLabel : heading.category} ({heading.rows.length})
            </strong>
            {empty ? <span className="muted small"> {copy("ลากรายการมาวางที่นี่", "Drag a line here", "ここに行をドラッグ")}</span> : null}
          </td>
          <td colSpan={3} />
          <td className="num">
            <strong>{money(heading.amount)}</strong>
          </td>
          <td className="cb-erp-col">
            {empty && addedHeadings.includes(heading.category) ? (
              <button
                type="button"
                className="icon-btn danger"
                title={copy("เอาหัวข้อว่างออก", "Remove the empty heading", "空の見出しを削除")}
                aria-label={`Remove the ${heading.category} heading`}
                onClick={() => setAddedHeadings((current) => current.filter((entry) => entry !== heading.category))}
              >
                <Icon name="x" />
              </button>
            ) : null}
          </td>
        </tr>
        {open ? visibleRows.map((row) => renderRow(heading, row, heading.rows.indexOf(row))) : null}
      </tbody>
    );
  };

  const reconciliation = summary ? (
    <div className={`info-strip ${summary.unmapped.lineCount ? "amber" : summary.reconciled ? "green" : "red"}`}>
      <Icon name={!summary.unmapped.lineCount && summary.reconciled ? "checkCircle" : "alertTriangle"} />
      <span>
        <strong>
          {summary.unmapped.lineCount
            ? copy(`ยังไม่จัดหมวด ${summary.unmapped.lineCount} รายการ`, `${summary.unmapped.lineCount} line(s) still unclassified`, `未分類 ${summary.unmapped.lineCount}件`)
            : summary.reconciled
              ? copy("ยอดบนใบตรงกับ Estimate", "The sheet reconciles with the estimate", "シートは見積と一致しています")
              : copy(`ยอดต่างกัน ${money(summary.difference)}`, `Difference ${money(summary.difference)}`, `差額 ${money(summary.difference)}`)}
        </strong>
        <br />
        {money(summary.classifiedTotal)} + {unmappedLabel} {money(summary.unmapped.amount)}
        {ESTIMATE_OVERHEAD_ENABLED ? ` + Overhead ${money(overheadAmount)}` : ""} · Estimate {money(summary.canonicalTotal)}
      </span>
    </div>
  ) : null;

  const errorCount = workspace.validationIssues.filter((issue) => issue.severity.trim().toLowerCase() === "error").length;
  const warningCount = workspace.validationIssues.length - errorCount;
  const unclassified = (summary?.lines ?? []).filter((line) => draftOf(line) === "Unmapped" && (line.sourceType !== "Contingency" || Math.abs(line.amount) > 0.005));
  const unclassifiedLines = unclassified.filter((line) => line.sourceType !== "Contingency").length;
  const unclassifiedContingency = unclassified.length > unclassifiedLines;
  const assignedSections = workspace.assignments.filter((assignment) => assignment.ownerId > 0).length;
  useEffect(() => {
    if (summary) onUnclassifiedChange?.(unclassified.length);
  }, [summary, unclassified.length, onUnclassifiedChange]);
  const exportReady = Boolean(summary?.capabilities.canExport) && workspace.header.status === "Approved" && !unsaved.length && approvedOverhead && !busy && !loading;
  const latestExport = useRef(exportWorkbook);
  useEffect(() => {
    latestExport.current = exportWorkbook;
  });
  useEffect(() => {
    onExportChange?.(
      exportReady
        ? () => {
            void latestExport.current();
          }
        : null,
    );
  }, [exportReady, onExportChange]);
  /* The ERP gets what the file gets: these rows. Approval happens away from this tab, so the workspace asks for them here;
     with a classification still unsaved there are no rows to give, and the ERP tab offers the send afterwards. */
  const sheetRowsReady = Boolean(summary?.erp?.enabled) && !unsaved.length && !loading;
  const latestRows = useRef(exportRows);
  useEffect(() => {
    latestRows.current = exportRows;
  });
  useEffect(() => {
    onSheetRowsChange?.(sheetRowsReady ? () => latestRows.current() : null);
  }, [sheetRowsReady, onSheetRowsChange]);
  /* Everything that stands between this sheet and an approved, exportable estimate, on one line. */
  const readiness = (
    <section className="panel est-erp-ready" aria-label={copy("ความพร้อม", "Readiness", "準備状況")}>
      <strong>{workspace.header.status === "Approved" ? copy("พร้อมส่งออก ERP", "Ready for the ERP file", "ERP出力の準備") : copy("ความพร้อมก่อนส่งตรวจ", "Before you submit", "提出前の確認")}</strong>
      <span className={errorCount ? "est-ready-item err" : "est-ready-item ok"}>
        <span className="est-ready-icon">
          <Icon name={errorCount ? "x" : "check"} />
        </span>
        {errorCount ? copy(`${errorCount} ข้อผิดพลาด`, `${errorCount} error(s)`, `エラー ${errorCount}件`) : copy("ไม่มีข้อผิดพลาด", "No errors", "エラーなし")}
        {errorCount && onOpenTab ? (
          <button type="button" className="link-btn" onClick={() => onOpenTab("validation")}>
            {copy("ไปแก้", "Fix", "修正")}
          </button>
        ) : null}
      </span>
      {warningCount ? (
        <span className="est-ready-item warn">
          <span className="est-ready-icon">
            <Icon name="alertTriangle" />
          </span>
          {copy(`${warningCount} คำเตือน`, `${warningCount} warning(s)`, `警告 ${warningCount}件`)}
          {onOpenTab ? (
            <button type="button" className="link-btn" onClick={() => onOpenTab("validation")}>
              {copy("ดู", "View", "表示")}
            </button>
          ) : null}
        </span>
      ) : null}
      {summary ? (
        <span className={unclassified.length ? "est-ready-item warn" : "est-ready-item ok"}>
          <span className="est-ready-icon">
            <Icon name={unclassified.length ? "alertTriangle" : "check"} />
          </span>
          {!unclassified.length
            ? copy("จัดหมวด ERP ครบ", "Every line has an ERP category", "ERP分類は完了")
            : unclassifiedLines && unclassifiedContingency
              ? copy(`${unclassifiedLines} รายการและ Contingency ยังไม่จัดหมวด`, `${unclassifiedLines} line(s) and the contingency are unclassified`, `${unclassifiedLines}件と予備費が未分類`)
              : unclassifiedContingency
                ? copy("Contingency ยังไม่จัดหมวด", "The contingency is unclassified", "予備費が未分類")
                : copy(`${unclassifiedLines} รายการยังไม่จัดหมวด`, `${unclassifiedLines} line(s) unclassified`, `未分類 ${unclassifiedLines}件`)}
        </span>
      ) : null}
      {workspace.assignments.length ? (
        <span className={assignedSections === workspace.assignments.length ? "est-ready-item ok" : "est-ready-item warn"}>
          <span className="est-ready-icon">
            <Icon name={assignedSections === workspace.assignments.length ? "check" : "clock"} />
          </span>
          {copy(
            `ส่วนงาน ${assignedSections}/${workspace.assignments.length} มีผู้รับผิดชอบ`,
            `Sections assigned ${assignedSections}/${workspace.assignments.length}`,
            `担当割当 ${assignedSections}/${workspace.assignments.length}`,
          )}
          {assignedSections < workspace.assignments.length && onOpenTab ? (
            <button type="button" className="link-btn" onClick={() => onOpenTab("assignment")}>
              {copy("ดู", "View", "表示")}
            </button>
          ) : null}
        </span>
      ) : null}
      <span className="spacer" />
      {unsaved.length ? (
        <>
          <span className="est-unsaved-dot">{copy(`จัดหมวดยังไม่บันทึก (${unsaved.length})`, `Classification not saved (${unsaved.length})`, `分類未保存 (${unsaved.length})`)}</span>
          <button
            className="btn ghost sm"
            type="button"
            disabled={busy}
            onClick={() => {
              if (summary) setDrafts(Object.fromEntries(summary.lines.map((line) => [erpKey(line), line.erpCategory])));
            }}
          >
            {copy("ยกเลิกที่แก้ไข", "Discard", "変更を破棄")}
          </button>
          <button
            className="btn primary sm"
            type="button"
            disabled={busy}
            onClick={() => {
              void saveClassification();
            }}
          >
            <Icon name="check" />
            {copy("บันทึกการจัดหมวด", "Save the classification", "分類を保存")}
          </button>
        </>
      ) : null}
    </section>
  );

  /* The Cost Sheet in the Pegasus ERP. Approval sends it with the approver's sign-in; this strip says where it stands and
     offers the send again when that failed, or when a later revision has been approved. Each approved revision is its own
     Cost Sheet (owner 2026-11-21): R02 opens a new sheet and the ERP keeps R01's. */
  const erpLink = summary?.erp?.link ?? null;
  const approved = workspace.header.status === "Approved" || workspace.header.status === "Locked";
  const erpSentRevision = erpLink?.revision ?? null;
  const erpNeedsSend = approved && (erpSentRevision === null || erpSentRevision < workspace.header.revision);
  const erpProblem = erpError || (erpNeedsSend ? (erpLink?.error ?? "") : "");
  const earlierSheets = (summary?.erp?.sheets ?? []).filter((sheet) => sheet.revision !== erpSentRevision && sheet.costSheetNo);
  const newSheet = erpSentRevision !== null && erpSentRevision < workspace.header.revision;
  const erpStatusLabel = (status: string | null) =>
    status === "CONFIRMED"
      ? copy("อนุมัติแล้วใน ERP", "Confirmed in the ERP", "ERPで確定済み")
      : status === "LINKED"
        ? copy("ผูกกับใบเสนอราคาแล้ว", "Linked to a sales quotation", "見積書に紐付け済み")
        : (status ?? "");
  const revisionLabel = (revision: number) => `R${String(revision).padStart(2, "0")}`;
  const runErp = async (action: "send" | "resend" | "refresh") => {
    /* The ERP keeps one revision per Cost Sheet and answers "unchanged" to the same one again, so replacing its lines means
       deleting the sheet there first; the server then gives the estimate a new reference and writes a new sheet. */
    if (
      action === "resend" &&
      !(await confirmDialog(
        copy(
          `ERP มี ${revisionLabel(workspace.header.revision)} อยู่แล้วใน Cost Sheet ${erpLink?.costSheetNo ?? ""} ถ้าต้องการแทนที่รายการ ให้ลบ Cost Sheet นี้ใน ERP ก่อน แล้วกดตกลงเพื่อส่งใหม่`,
          `The ERP already holds ${revisionLabel(workspace.header.revision)} in Cost Sheet ${erpLink?.costSheetNo ?? ""}. To replace its lines, delete that Cost Sheet in the ERP first, then press OK to send again.`,
          `ERPのCost Sheet ${erpLink?.costSheetNo ?? ""} に ${revisionLabel(workspace.header.revision)} が既にあります。明細を置き換えるにはERPでそのCost Sheetを削除してから、OKで再送信してください。`,
        ),
      ))
    )
      return;
    setErpBusy(action === "refresh" ? "refresh" : "send");
    setErpError("");
    try {
      const outcome = action === "refresh" ? await refreshEstimateErp(workspace.header.id) : await sendEstimateToErp(workspace.header.id, exportRows(), action === "resend");
      notify(
        action === "refresh"
          ? copy("อ่านสถานะจาก ERP แล้ว", "Status read from the ERP", "ERPから状態を取得しました")
          : outcome.result === "unchanged"
            ? copy(
                "ERP มี revision นี้อยู่แล้ว รายการไม่เปลี่ยน ลบ Cost Sheet ใน ERP ก่อนแล้วส่งใหม่",
                "The ERP already holds this revision; its lines did not change. Delete the Cost Sheet in the ERP, then send again.",
                "ERPにこの版が既にあり、明細は変わりません。ERPでCost Sheetを削除してから再送信してください。",
              )
            : copy(
                `ส่งเข้า ERP แล้ว${outcome.costSheetNo ? ` · ${outcome.costSheetNo}` : ""}`,
                `Sent to the ERP${outcome.costSheetNo ? ` · ${outcome.costSheetNo}` : ""}`,
                `ERPへ送信しました${outcome.costSheetNo ? ` · ${outcome.costSheetNo}` : ""}`,
              ),
      );
    } catch (requestError) {
      setErpError(requestError instanceof Error ? requestError.message : String(requestError));
    } finally {
      setErpBusy("");
      await load();
    }
  };
  const unsavedTitle = unsaved.length ? copy("บันทึกการจัดหมวดก่อนส่ง", "Save the classification before sending", "送信前に分類を保存してください") : undefined;
  const erpStrip = summary?.erp?.enabled ? (
    <section className="panel est-erp-ready" aria-label="Pegasus ERP" data-guide="estimate.erp">
      <strong>Pegasus ERP</strong>
      {erpLink && erpSentRevision !== null ? (
        <span className="est-ready-item ok">
          <span className="est-ready-icon">
            <Icon name="check" />
          </span>
          Cost Sheet <strong className="mono">{erpLink.costSheetNo ?? "—"}</strong> · {revisionLabel(erpSentRevision)}
          {erpLink.status ? ` · ${erpStatusLabel(erpLink.status)}` : ""}
          {erpLink.url ? (
            <a className="link-btn" href={erpLink.url} target="_blank" rel="noopener noreferrer">
              <Icon name="externalLink" />
              {copy("เปิดใน ERP", "Open in the ERP", "ERPで開く")}
            </a>
          ) : null}
        </span>
      ) : null}
      {earlierSheets.length ? (
        <span className="est-ready-item" data-guide="estimate.erpEarlier">
          {copy("ใบของ revision ก่อน", "Earlier revisions", "以前の改訂")}:
          {earlierSheets.map((sheet) => (
            <span key={sheet.revision}>
              {" "}
              {sheet.url ? (
                <a className="link-btn" href={sheet.url} target="_blank" rel="noopener noreferrer">
                  <span className="mono">{sheet.costSheetNo}</span> ({revisionLabel(sheet.revision)})
                </a>
              ) : (
                <>
                  <span className="mono">{sheet.costSheetNo}</span> ({revisionLabel(sheet.revision)})
                </>
              )}
            </span>
          ))}
        </span>
      ) : null}
      {erpNeedsSend ? (
        <span className={erpProblem ? "est-ready-item err" : "est-ready-item warn"}>
          <span className="est-ready-icon">
            <Icon name={erpProblem ? "x" : "clock"} />
          </span>
          {newSheet
            ? copy(
                `${revisionLabel(workspace.header.revision)} ยังไม่ได้ส่งเข้า ERP · จะเป็น Cost Sheet ใบใหม่`,
                `${revisionLabel(workspace.header.revision)} is not in the ERP yet · it becomes a new Cost Sheet`,
                `${revisionLabel(workspace.header.revision)} はERP未送信 · 新しいCost Sheetになります`,
              )
            : copy(
                `${revisionLabel(workspace.header.revision)} ยังไม่ได้ส่งเข้า ERP`,
                `${revisionLabel(workspace.header.revision)} is not in the ERP yet`,
                `${revisionLabel(workspace.header.revision)} はERP未送信`,
              )}
        </span>
      ) : !approved ? (
        <span className="est-ready-item">
          <span className="est-ready-icon">
            <Icon name="clock" />
          </span>
          {newSheet
            ? copy(
                `${revisionLabel(workspace.header.revision)} เข้า ERP เป็น Cost Sheet ใบใหม่เมื่ออนุมัติ`,
                `${revisionLabel(workspace.header.revision)} goes to the ERP as a new Cost Sheet when it is approved`,
                `${revisionLabel(workspace.header.revision)} は承認時に新しいCost SheetとしてERPへ送信`,
              )
            : copy("ส่งเข้า ERP อัตโนมัติเมื่อ Estimate อนุมัติ", "Sent to the ERP when the estimate is approved", "見積承認時にERPへ自動送信")}
        </span>
      ) : null}
      {erpProblem ? (
        <span className="est-ready-item err" title={erpProblem}>
          {erpProblem}
        </span>
      ) : null}
      <span className="spacer" />
      {erpLink && erpSentRevision !== null ? (
        <button
          className="btn ghost sm"
          type="button"
          disabled={Boolean(erpBusy)}
          onClick={() => {
            void runErp("refresh");
          }}
        >
          <Icon name="refresh" />
          {erpBusy === "refresh" ? copy("กำลังอ่าน…", "Reading…", "取得中…") : copy("ตรวจสถานะใน ERP", "Check the ERP", "ERPの状態を確認")}
        </button>
      ) : null}
      {approved && !erpNeedsSend ? (
        <button
          className="btn ghost sm"
          type="button"
          title={unsavedTitle}
          disabled={Boolean(erpBusy) || busy || unsaved.length > 0}
          onClick={() => {
            void runErp("resend");
          }}
        >
          <Icon name="upload" />
          {copy("ส่งใหม่", "Send again", "再送信")}
        </button>
      ) : null}
      {erpNeedsSend ? (
        <button
          className="btn primary sm"
          type="button"
          title={unsavedTitle}
          disabled={Boolean(erpBusy) || busy || unsaved.length > 0}
          onClick={() => {
            void runErp("send");
          }}
        >
          <Icon name="upload" />
          {erpBusy === "send" ? copy("กำลังส่ง…", "Sending…", "送信中…") : copy("ส่งเข้า ERP", "Send to the ERP", "ERPへ送信")}
        </button>
      ) : null}
    </section>
  ) : null;

  return (
    <>
      {hideReadiness ? null : readiness}
      {erpStrip}
      <Panel
        className="est-erp-panel"
        title={copy("ต้นทุนตามหมวด ERP", "Costs by ERP category", "ERP分類別原価")}
        subtitle={copy(
          `ใช้สร้างไฟล์ ERP หลังอนุมัติ · ${headings.length} หมวด · ${rowCount} รายการ`,
          `Builds the ERP file after approval · ${headings.length} categories · ${rowCount} lines`,
          `承認後にERPファイルを作成 · ${headings.length}分類 · ${rowCount}行`,
        )}
        actions={
          headings.length ? (
            <>
              <div className="est-erp-tools">
                <label className="estimate-sheet-search">
                  <Icon name="search" />
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder={copy("ค้นหารายการ / Module", "Search items / modules", "明細・モジュールを検索")}
                    aria-label={copy("ค้นหารายการ", "Search items", "明細を検索")}
                  />
                </label>
                <button className="chip" type="button" aria-pressed={unmappedOnly} onClick={() => setUnmappedOnly((value) => !value)}>
                  {copy("ยังไม่จัดหมวด", "Unclassified", "未分類")} {(summary?.lines ?? []).filter((line) => draftOf(line) === "Unmapped").length}
                </button>
                {canEdit && unusedHeadings.length ? (
                  <label className="select-field">
                    <span className="sr-only">{copy("เพิ่มหัวข้อ", "Add a heading", "見出しを追加")}</span>
                    <select
                      value=""
                      aria-label={copy("เพิ่มหัวข้อ", "Add a heading", "見出しを追加")}
                      onChange={(event) => {
                        if (event.target.value) setAddedHeadings((current) => [...current, event.target.value]);
                      }}
                    >
                      <option value="">＋ {copy("เพิ่มหัวข้อ", "Add a heading", "見出しを追加")}</option>
                      {unusedHeadings.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                    <Icon name="chevronDown" />
                  </label>
                ) : null}
                <button className="chip" type="button" disabled={!headings.length} onClick={() => setFolded((current) => (current.size ? new Set() : new Set(headings.map((heading) => heading.key))))}>
                  <Icon name={folded.size ? "chevronDown" : "chevronRight"} />
                  {folded.size ? copy("ขยายทุกหัวข้อ", "Expand all", "すべて開く") : copy("ย่อทุกหัวข้อ", "Collapse all", "すべて閉じる")}
                </button>
                <button
                  className="btn default sm"
                  type="button"
                  title={
                    unsaved.length
                      ? copy("บันทึกการจัดหมวดก่อน Export", "Save the classification before exporting", "出力前に分類を保存してください")
                      : workspace.header.status !== "Approved"
                        ? copy("Export ได้เมื่อ Estimate อนุมัติแล้ว", "Export once the estimate is approved", "見積承認後に出力できます")
                        : undefined
                  }
                  disabled={busy || unsaved.length > 0 || workspace.header.status !== "Approved" || !summary?.capabilities.canExport || !approvedOverhead}
                  onClick={() => {
                    void exportWorkbook();
                  }}
                >
                  <Icon name="download" />
                  {copy("Export ไป ERP", "Export Estimate cost to ERP", "Estimate cost を ERP へ出力")}
                </button>
              </div>
            </>
          ) : undefined
        }
        flush
      >
        {error ? (
          <div className="callout danger" role="alert">
            <Icon name="alertTriangle" />
            <span>{error}</span>
            <button
              className="btn ghost"
              type="button"
              onClick={() => {
                void load();
              }}
            >
              <LocalizedText text={"Try again"} />
            </button>
          </div>
        ) : null}
        {!unsaved.length && summary && !summary.reconciled ? reconciliation : null}

        {loading && !summary ? (
          <div className="empty">
            <span className="spinner" />
            <LocalizedText text={"Loading the ERP sheet…"} />
          </div>
        ) : null}

        {broken.length ? (
          <div className="info-strip amber">
            <Icon name="alertTriangle" />
            <span>
              <strong>{copy(`มีบรรทัดรวม ${broken.length} รายการที่ใช้ไม่ได้แล้ว`, `${broken.length} merged line(s) no longer hold together`, `まとめた行 ${broken.length}件が成立しません`)}</strong>
              <br />
              {copy(
                "ไฟล์จะเขียนแยกตามรายการเดิม — แยกกลับเพื่อเก็บกวาด แล้วรวมใหม่ถ้ายังต้องการ",
                "The file writes their lines separately — split them to tidy up, then merge again if you still want to.",
                "ファイルは元の行のまま出力します。解除して、必要なら改めてまとめてください。",
              )}
            </span>
            <span className="spacer" />
            {broken.map(({ group, reason }) => (
              <button
                key={group.id}
                className="btn ghost sm"
                type="button"
                disabled={!canEdit}
                title={
                  reason === "gone"
                    ? copy("รายการข้างในถูกลบจนเหลือไม่ถึงสองรายการ", "Its lines were deleted until fewer than two were left", "明細が2件未満になりました")
                    : copy("รายการข้างในอยู่คนละหมวดแล้ว", "Its lines no longer share one category", "明細の分類が揃っていません")
                }
                onClick={() => {
                  void splitMerged(group);
                }}
              >
                <Icon name="x" />
                {group.title}
              </button>
            ))}
          </div>
        ) : null}

        {headings.length ? (
          <>
            {selected.size > 0 ? (
              <div className="toolbar estimate-selection-bar">
                <strong>{copy(`เลือก ${selectedRows.length} รายการ`, `${selectedRows.length} rows selected`, `${selectedRows.length}行を選択`)}</strong>
                <select
                  aria-label={copy("ย้ายไปหมวด", "Move to category", "分類を移動")}
                  value=""
                  disabled={!canEdit}
                  onChange={(event) => {
                    const bulkCategory = event.target.value as DraftCategory | "";
                    if (bulkCategory) {
                      classify([...selected], bulkCategory);
                      setSelected(new Set());
                    }
                  }}
                >
                  <option value="">{copy("ย้ายไปหมวด", "Move to category", "分類を移動")}</option>
                  <option value="Unmapped">{unmappedLabel}</option>
                  {ERP_COST_CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
                <button
                  className="btn default sm"
                  type="button"
                  disabled={!canEdit || !mergeable}
                  title={copy(
                    "เขียนบรรทัดที่เลือกเป็นบรรทัดเดียวบนใบ ERP — ต้นทุนแต่ละรายการไม่เปลี่ยน",
                    "Write the selected lines as one line on the sheet — no cost changes",
                    "選択行をシート上で1行にまとめます — 原価は変わりません",
                  )}
                  onClick={() =>
                    setMerge({
                      title: selectedRows[0]?.title ?? "",
                      group: null,
                      members: selectedRows
                        .flatMap((row) => row.erpKeys)
                        .map((key) => ({ sourceType: key.slice(0, key.lastIndexOf(":")) as EstimateErpSourceType, sourceId: Number(key.slice(key.lastIndexOf(":") + 1)) })),
                    })
                  }
                >
                  <Icon name="layers" />
                  {copy("รวมเป็นบรรทัดเดียว", "Write as one line", "1行にまとめる")}
                </button>
                {unsaved.length ? <span className="muted small">{copy("บันทึกการจัดหมวดก่อนรวม", "Save the classification before merging", "まとめる前に分類を保存")}</span> : null}
                <span className="spacer" />
                <button className="link-btn" type="button" onClick={() => setSelected(new Set())}>
                  {copy("ยกเลิกเลือก", "Clear selection", "選択解除")}
                </button>
              </div>
            ) : null}
            {search.trim() || unmappedOnly ? (
              <p className="muted small" style={{ padding: "0 16px" }}>
                {copy("กำลังกรองรายการ · ยอดรวมยังแสดงต้นทุนทั้งหมด", "Filtered view · totals still include all costs", "絞り込み中 · 合計は全原価を含みます")}
              </p>
            ) : null}
            <div className="table-wrap">
              <table className="cost-breakdown erp-lines estimate-summary-sheet">
                <thead>
                  <tr>
                    <th className="cb-num-col">
                      {canEdit && selectableRows.length ? (
                        <input
                          type="checkbox"
                          className="cb-check"
                          checked={allSelected}
                          aria-label={copy("เลือกทั้งหมด", "Select all", "すべて選択")}
                          onChange={(event) => setSelected(event.target.checked ? new Set(selectableRows.flatMap((row) => row.erpKeys)) : new Set())}
                        />
                      ) : null}
                      #
                    </th>
                    <th>
                      <LocalizedText text={"Description"} />
                    </th>
                    <th className="num cb-qty-col">
                      <LocalizedText text={"Qty"} />
                    </th>
                    <th className="cb-unit-col">
                      <LocalizedText text={"Unit"} />
                    </th>
                    {/* Hardware only (owner request 2026-10-27): what one set costs. The ERP export does not carry it. */}
                    <th className="num cb-money-col">
                      <LocalizedText text={"Unit cost"} />
                    </th>
                    <th className="num cb-money-col">
                      <LocalizedText text={"Amount"} />
                    </th>
                    <th className="cb-erp-col">{copy("หมวด", "Heading", "見出し")}</th>
                  </tr>
                </thead>
                {headings.map(renderHeading)}
                {!hasVisibleRows && (search.trim() || unmappedOnly) ? (
                  <tbody>
                    <tr>
                      <td colSpan={7} className="muted">
                        {copy("ไม่พบรายการตามตัวกรอง ลองเปลี่ยนคำค้นหรือปิดตัวกรอง", "No matching items. Change your search or clear the filter.", "一致する明細がありません。検索条件を変更してください。")}
                      </td>
                    </tr>
                  </tbody>
                ) : null}
                <tfoot>
                  <tr className="cb-foot">
                    <td colSpan={5} className="num">
                      {copy("รวมก่อนเงินเผื่อสำรอง", "Subtotal", "小計")}
                    </td>
                    <td className="num">{money(Number(totals.subtotal))}</td>
                    <td />
                  </tr>
                  <tr className="cb-foot">
                    <td colSpan={5} className="num">
                      <LocalizedText text={"Contingency"} /> {quantity(Number(contingencyRate))}%
                    </td>
                    <td className="num">{money(Number(totals.contingency))}</td>
                    <td className="cb-erp-col">
                      {contingencyLine ? (
                        <select
                          disabled={!canEdit}
                          aria-label={copy("หมวด ERP ของ Contingency", "ERP category for the contingency", "予備費のERP分類")}
                          className={draftOf(contingencyLine) === "Unmapped" ? "est-unmapped" : undefined}
                          value={draftOf(contingencyLine)}
                          onChange={(event) => classify([erpKey(contingencyLine)], event.target.value as DraftCategory)}
                        >
                          <option value="Unmapped">{unmappedLabel}</option>
                          {ERP_COST_CATEGORIES.map((category) => (
                            <option key={category} value={category}>
                              {category}
                            </option>
                          ))}
                        </select>
                      ) : null}
                    </td>
                  </tr>
                  <tr className="cb-total">
                    <td colSpan={5} className="num">
                      <LocalizedText text={"Total estimated cost"} />
                    </td>
                    <td className="num">
                      <strong>{money(Number(totals.total))}</strong>
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            <details className="estimate-secondary">
              <summary>{copy("วิธีจัดหมวดและรวมรายการ", "Classification and grouping help", "分類とまとめの使い方")}</summary>
              <p className="cost-drag-help">
                {copy(
                  "ลากปุ่ม ⠿ ไปวางที่หัวข้ออื่นเพื่อเปลี่ยนหมวด แล้วกดบันทึก · การจัดหมวดและการรวมบรรทัดไม่เปลี่ยนต้นทุนของรายการใด ยอดท้ายใบจึงตรงกับ Estimate เสมอ · ลำดับในแต่ละหัวข้อมาจากลำดับในแท็บต้นทาง",
                  "Drag ⠿ onto another heading to change a line's category, then save · classifying and merging never change what anything costs, which is why the totals below always match the estimate · the order inside a heading follows the tab the lines came from",
                  "⠿を別の見出しにドラッグして分類を変更し保存してください · 分類やまとめでは金額は変わらないため、合計は常に見積と一致します · 見出し内の順序は元のタブに従います",
                )}
              </p>
            </details>
          </>
        ) : !loading ? (
          <EmptyState
            icon="package"
            title={copy("ยังไม่มีต้นทุนให้สรุป", "Nothing to summarise yet", "集計する原価がありません")}
            message={copy(
              "เพิ่มรายการในแท็บ Cost Items, Man-hour หรือ Other cost แล้วรายการจะมาปรากฏที่นี่",
              "Add lines in Cost Items, Man-hour or Other cost and they appear here.",
              "Cost Items・Man-hour・Other costタブで明細を追加するとここに表示されます。",
            )}
          />
        ) : null}

        {/* Read on the sheet, written in the editor the estimate already uses for it. */}
        {summary ? (
          <div className="estimate-summary-note">
            <div className="row">
              <strong>{copy("หมายเหตุท้ายใบ", "Remark at the foot of the sheet", "シート末尾の備考")}</strong>
              <span className="spacer" />
              {workspace.capabilities.canEditAllSections ? (
                <button type="button" className="btn default sm" disabled={busy || unsaved.length > 0} onClick={() => setEditingRemark(true)}>
                  {copy("แก้ไขหมายเหตุ", "Edit the remark", "備考を編集")}
                </button>
              ) : null}
            </div>
            <p style={{ whiteSpace: "pre-wrap" }}>{moduleDetails.find((entry) => entry.moduleKey === "summary")?.remark || "—"}</p>
          </div>
        ) : null}

        {editingRemark ? (
          <EstimateModuleEditor
            workspace={workspace}
            moduleKey="summary"
            initialTitle="Summary"
            onClose={() => setEditingRemark(false)}
            onSaved={async () => {
              setEditingRemark(false);
              await onChanged(copy("บันทึกหมายเหตุแล้ว", "Remark saved", "備考を保存しました"));
              await load();
            }}
          />
        ) : null}

        {!approvedOverhead ? (
          <div className="info-strip amber">
            <Icon name="alertTriangle" />
            <span>{copy("ต้องกำหนดและอนุมัติ Overhead ก่อนส่งออกไฟล์ ERP", "Set and approve Overhead before exporting the ERP file.", "ERP出力前に間接費を設定・承認してください。")}</span>
          </div>
        ) : null}

        {merge ? (
          <Modal
            size="sm"
            title={merge.group ? copy("เปลี่ยนชื่อบรรทัด", "Rename the line", "行の名前") : copy("เขียนรวมเป็นบรรทัดเดียว", "Write as one line", "1行にまとめる")}
            subtitle={
              merge.group
                ? copy(`${merge.group.members.length} รายการ`, `${merge.group.members.length} lines`, `${merge.group.members.length}件`)
                : copy(`${merge.members.length} รายการที่เลือก`, `${merge.members.length} selected lines`, `選択 ${merge.members.length}件`)
            }
            onClose={() => setMerge(null)}
          >
            <div className="info-strip">
              {copy(
                "ชื่อนี้จะไปอยู่บนใบ ERP แทนรายการย่อย — ต้นทุน หมวด และรายการในแท็บต้นทางไม่เปลี่ยน",
                "This name replaces the individual lines on the ERP sheet — the costs, the categories and the source tabs do not change.",
                "ERPシート上でこの名前が使われます。原価・分類・元のタブは変わりません。",
              )}
            </div>
            <label className="field">
              <span>{copy("ชื่อบรรทัด", "Line name", "行の名前")}</span>
              <input
                value={merge.title}
                maxLength={200}
                disabled={busy}
                onChange={(event) => setMerge((current) => (current ? { ...current, title: event.target.value } : current))}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void saveMerge();
                  }
                }}
              />
            </label>
            <div className="panel-actions">
              <button className="btn ghost" type="button" disabled={busy} onClick={() => setMerge(null)}>
                <LocalizedText text={"Cancel"} />
              </button>
              <button
                className="btn primary"
                type="button"
                disabled={busy || !merge.title.trim()}
                onClick={() => {
                  void saveMerge();
                }}
              >
                <Icon name="check" />
                {merge.group ? <LocalizedText text={"Save"} /> : copy("รวมรายการ", "Merge", "まとめる")}
              </button>
            </div>
          </Modal>
        ) : null}
      </Panel>
    </>
  );
}
