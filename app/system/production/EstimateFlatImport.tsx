"use client";
/*
 * General table import (Excel / CSV / TSV) into the Estimate materials tab (UX audit 2026-11-28, P1 "นำเข้าแบบตาราง").
 *
 * Every data row of the file is listed with its sheet row number. A row that cannot be imported says which field stopped
 * it, the value read and why; a warning (supplier not in the register, unreadable date) says what will be used instead.
 * A file with some rows that cannot be imported asks for one more confirmation before the ready rows are written, and the
 * confirmation and the result name the rows that are not saved. The checks live in lib/estimate-flat-import.ts.
 */
import { useId, useMemo, useState } from "react";
import type { BootstrapData, EstimateCostWorkspace } from "../api-client";
import { currentLocale } from "../i18n";
import { Field, Icon, Modal } from "../ui";
import { readSpreadsheetRows, type NumberedSpreadsheetRow } from "../../../lib/import-spreadsheet";
import {
  FLAT_IMPORT_FIELD_TEXT,
  FLAT_IMPORT_REASON_TEXT,
  flatImportGate,
  readFlatImport,
  summarizeFlatImport,
  type FlatImportRow,
  type FlatImportSeed,
  type FlatImportSummary,
} from "../../../lib/estimate-flat-import";
import { estimateBusinessDate, estimateUxCopy } from "../../../lib/estimate-ux";
import { COST_CATEGORIES, PRICE_SOURCES } from "./CostItemFields";

const copy = (th: string, en: string, ja: string) => estimateUxCopy(currentLocale(), th, en, ja);
const pick = (words: readonly [string, string, string]) => copy(words[0], words[1], words[2]);
const money = (value: number) => new Intl.NumberFormat(currentLocale(), { style: "currency", currency: "THB", maximumFractionDigits: 2 }).format(value);
type Filter = "all" | "ready" | "blocked";

/** "rows 3, 7, 9" — at most ten numbers, then how many more. */
export function rowList(rows: readonly number[]): string {
  const shown = rows.slice(0, 10).join(", ");
  return rows.length > 10 ? `${shown} … +${rows.length - 10}` : shown;
}

export function EstimateFlatImport({
  bootstrap,
  workspace,
  busy,
  onClose,
  onImport,
}: {
  bootstrap: BootstrapData;
  workspace: EstimateCostWorkspace;
  busy: boolean;
  onClose: () => void;
  /** Writes the ready rows; summary says how many rows were left out, for the message after the import. */
  onImport: (seeds: FlatImportSeed[], summary: FlatImportSummary) => Promise<void>;
}) {
  const confirmId = useId();
  const [fileName, setFileName] = useState("");
  const [source, setSource] = useState<NumberedSpreadsheetRow[]>([]);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [partialConfirmed, setPartialConfirmed] = useState(false);
  const [today] = useState(() => estimateBusinessDate(new Date()));
  /* The codes this person may add to, as one string so the preview is read again only when they really change. */
  const allowedKey = COST_CATEGORIES.filter(([code]) => workspace.capabilities.canEditAllSections || workspace.capabilities.editableSections.includes(code))
    .map(([code]) => code)
    .join(",");
  const rows: FlatImportRow[] = useMemo(
    () =>
      readFlatImport(source, {
        categories: COST_CATEGORIES,
        allowedCodes: allowedKey.split(","),
        suppliers: bootstrap.suppliers,
        priceSources: PRICE_SOURCES,
        referenceProject: workspace.header.number,
        ownerId: workspace.header.ownerId,
        today,
      }),
    [source, bootstrap.suppliers, workspace.header.number, workspace.header.ownerId, allowedKey, today],
  );
  const summary = summarizeFlatImport(rows);
  const gate = flatImportGate(summary, partialConfirmed);
  const shown = filter === "ready" ? rows.filter((row) => row.seed) : filter === "blocked" ? rows.filter((row) => !row.seed) : rows;
  const seeds = rows.flatMap((row) => (row.seed ? [row.seed] : []));

  const choose = async (file: File | null) => {
    if (!file) return;
    setReading(true);
    setError("");
    setSource([]);
    setFilter("all");
    setPartialConfirmed(false);
    setFileName(file.name);
    try {
      const imported = await readSpreadsheetRows(file);
      if (!imported.length) throw new Error(copy("ไม่พบแถวข้อมูลใต้หัวตารางในชีตแรก", "No data rows were found under the header of the first sheet.", "最初のシートの見出しの下にデータ行がありません。"));
      setSource(imported);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : String(requestError));
    } finally {
      setReading(false);
    }
  };

  const filterButton = (key: Filter, label: string, count: number) => (
    <button key={key} type="button" className={filter === key ? "on" : undefined} aria-pressed={filter === key} disabled={!count && filter !== key} onClick={() => setFilter(key)}>
      {label} <strong>{count}</strong>
    </button>
  );

  return (
    <Modal
      title={copy("นำเข้าตาราง Excel / CSV / TSV", "Import an Excel, CSV or TSV table", "Excel / CSV / TSV の表を取り込む")}
      subtitle={copy(
        "อ่านชีตแรก ตรวจทุกแถวก่อนนำเข้า แถวที่มีปัญหาจะไม่ถูกบันทึก",
        "Reads the first sheet and checks every row before anything is saved. Rows with a problem are not saved.",
        "最初のシートを読み、保存前に全行を確認します。問題のある行は保存されません。",
      )}
      size="xl"
      onClose={onClose}
      footer={
        <>
          <span className="muted" data-guide="estimate.importSummary">
            {summary.total
              ? copy(
                  `${summary.total} แถว · นำเข้าได้ ${summary.ready} · ไม่นำเข้า ${summary.blocked}`,
                  `${summary.total} row(s) · ${summary.ready} ready · ${summary.blocked} not importable`,
                  `${summary.total}行 · 取込可 ${summary.ready} · 取込不可 ${summary.blocked}`,
                )
              : ""}
          </span>
          <span className="spacer" />
          <button className="btn default" type="button" disabled={busy} onClick={onClose}>
            {copy("ยกเลิก", "Cancel", "キャンセル")}
          </button>
          <button
            className="btn primary"
            type="button"
            data-guide="estimate.importConfirm"
            disabled={busy || reading || !(gate === "all" || gate === "partial")}
            onClick={() => void onImport(seeds, summary)}
          >
            <Icon name="upload" />
            {copy(`นำเข้า ${summary.ready} แถว`, `Import ${summary.ready} row(s)`, `${summary.ready}行を取り込む`)}
          </button>
        </>
      }
    >
      <Field
        label={copy("ไฟล์ *", "File *", "ファイル *")}
        hint={copy(
          "หัวตารางที่รองรับ: Category, Module, Item Code, Description, Brand, Model, Supplier, Qty, Unit, Unit Cost, Price Source, Reference, Price Date, Remark",
          "Headers read: Category, Module, Item Code, Description, Brand, Model, Supplier, Qty, Unit, Unit Cost, Price Source, Reference, Price Date, Remark",
          "読み取る見出し: Category, Module, Item Code, Description, Brand, Model, Supplier, Qty, Unit, Unit Cost, Price Source, Reference, Price Date, Remark",
        )}
        guide="estimate.importFile"
      >
        <input type="file" accept=".xlsx,.csv,.tsv" disabled={busy || reading} onChange={(event) => void choose(event.target.files?.[0] ?? null)} />
      </Field>
      {fileName ? (
        <div className="info-strip">
          <Icon name="file" />
          <span>
            <strong>{fileName}</strong> · {reading ? copy("กำลังอ่าน…", "Reading…", "読み込み中…") : copy(`${summary.total} แถวข้อมูล`, `${summary.total} data row(s)`, `データ ${summary.total}行`)}
          </span>
        </div>
      ) : null}
      {error ? (
        <div className="callout danger" role="alert">
          <Icon name="alertTriangle" />
          <span>{error}</span>
        </div>
      ) : null}
      {gate === "none" ? (
        <div className="callout danger" role="alert">
          <Icon name="alertTriangle" />
          <span>
            {copy(
              "ไม่มีแถวที่นำเข้าได้ แก้ไฟล์ตามเหตุผลในตารางแล้วเลือกไฟล์ใหม่",
              "No row can be imported. Fix the file using the reasons in the table, then choose it again.",
              "取り込める行がありません。表の理由に沿ってファイルを修正し、もう一度選択してください。",
            )}
          </span>
        </div>
      ) : null}
      {gate === "confirm" || gate === "partial" ? (
        <div className="info-strip amber est-import-confirm" data-guide="estimate.importPartial">
          <input id={confirmId} type="checkbox" checked={partialConfirmed} disabled={busy} onChange={(event) => setPartialConfirmed(event.target.checked)} />
          <label htmlFor={confirmId}>
            {copy(
              `นำเข้าเฉพาะ ${summary.ready} แถวที่ผ่าน · แถว ${rowList(summary.blockedRows)} จะไม่ถูกบันทึก`,
              `Import only the ${summary.ready} ready row(s). Row(s) ${rowList(summary.blockedRows)} will not be saved.`,
              `取込可の${summary.ready}行のみ取り込みます。行 ${rowList(summary.blockedRows)} は保存されません。`,
            )}
          </label>
        </div>
      ) : null}
      {rows.length ? (
        <>
          <div className="est-seg est-import-filter" role="group" aria-label={copy("แสดงแถว", "Rows shown", "表示する行")}>
            {filterButton("all", copy("ทั้งหมด", "All", "すべて"), summary.total)}
            {filterButton("ready", copy("นำเข้าได้", "Ready", "取込可"), summary.ready)}
            {filterButton("blocked", copy("ไม่นำเข้า", "Not importable", "取込不可"), summary.blocked)}
          </div>
          <div className="table-wrap tall est-import-table" style={{ marginTop: 8 }}>
            <table>
              <thead>
                <tr>
                  <th className="num" style={{ width: 64 }}>
                    {copy("แถว", "Row", "行")}
                  </th>
                  <th style={{ width: 130 }}>{copy("สถานะ", "Status", "状態")}</th>
                  <th>{copy("รายการ", "Item", "明細")}</th>
                  <th style={{ width: 110 }}>{copy("หมวด", "Category", "カテゴリ")}</th>
                  <th className="num" style={{ width: 80 }}>
                    {copy("จำนวน", "Qty", "数量")}
                  </th>
                  <th className="num" style={{ width: 120 }}>
                    {copy("ต้นทุน/หน่วย", "Unit cost", "単価")}
                  </th>
                  <th className="num" style={{ width: 120 }}>
                    {copy("รวม", "Total", "合計")}
                  </th>
                  <th style={{ width: 300 }}>{copy("สิ่งที่ต้องแก้ / หมายเหตุ", "Problems and notes", "問題・注記")}</th>
                </tr>
              </thead>
              <tbody>
                {shown.slice(0, 500).map((row) => (
                  <tr key={row.rowNumber} className={row.seed ? undefined : "est-import-blocked"}>
                    <td className="num mono">{row.rowNumber}</td>
                    <td>{row.seed ? <span className="badge green">{copy("นำเข้าได้", "Ready", "取込可")}</span> : <span className="badge red">{copy("ไม่นำเข้า", "Not importable", "取込不可")}</span>}</td>
                    <td className="wrap">
                      <div className="cell-primary">
                        <strong>{row.seed ? row.seed.description : row.label || "—"}</strong>
                        {row.seed ? (
                          <span>
                            {row.seed.itemCode} · {row.seed.module}
                            {row.seed.unitCost === 0 ? ` · ${copy("รอราคา", "Waiting for price", "価格待ち")}` : ""}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td>{row.seed ? `${row.seed.categoryCode} ${row.seed.category}` : "—"}</td>
                    <td className="num">{row.seed ? row.seed.quantity.toLocaleString(currentLocale()) : "—"}</td>
                    <td className="num">{row.seed ? money(row.seed.unitCost) : "—"}</td>
                    <td className="num">{row.seed ? <strong>{money(row.seed.quantity * row.seed.unitCost)}</strong> : "—"}</td>
                    <td className="wrap">
                      {row.problems.length ? (
                        <ul className="est-import-problems">
                          {row.problems.map((problem, index) => (
                            <li key={index} className={problem.severity === "error" ? "error" : "warning"}>
                              <strong>{pick(FLAT_IMPORT_FIELD_TEXT[problem.field])}</strong>
                              {problem.value ? <span className="mono"> “{problem.value}”</span> : null} {pick(FLAT_IMPORT_REASON_TEXT[problem.reason])}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.length > 500 ? <p className="muted">{copy(`แสดง 500 จาก ${shown.length} แถว`, `Showing 500 of ${shown.length} rows`, `${shown.length}行中500行を表示`)}</p> : null}
        </>
      ) : null}
    </Modal>
  );
}
