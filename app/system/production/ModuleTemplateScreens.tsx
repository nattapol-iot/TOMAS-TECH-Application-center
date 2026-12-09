"use client";

import { currentLocale, useT as useUiText } from "../i18n";
import { LocalizedText } from "../LocalizedText";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";

const KitModuleTemplates = lazy(() => import("../tomas-ui/EstimatingLibraryPages").then((module) => ({ default: module.ModuleTemplateListView })));
import "./module-templates.css";
import { ModuleTemplateEditor } from "./ModuleTemplateEditor";
import {
  createModuleTemplate,
  listModuleTemplates,
  loadModuleTemplate,
  retireModuleTemplate,
  updateModuleTemplate,
  type BootstrapData,
  type ModuleTemplateDetail,
  type ModuleTemplateSummary,
} from "../api-client";
import { Badge, EmptyState, Icon, Modal, TablePageSize, Pagination } from "../ui";

type Props = { bootstrap: BootstrapData; notify: (message: string) => void };

const COST_CATEGORIES: ReadonlyArray<readonly [string, string]> = [
  ["01", "Hardware"],
  ["02", "Software"],
  ["03", "Electrical"],
  ["04", "Mechanical"],
  ["05", "Robot"],
  ["06", "Engineering"],
  ["07", "Outsource"],
  ["08", "Transportation"],
  ["09", "Accommodation"],
  ["10", "Other Cost"],
];
const STALE_TEMPLATE_PRICE_DAYS = 180;

/* Module scope: price age is read when a row is rendered from freshly loaded data,
   never recomputed as a render side effect. */
const priceAgeInDays = (date: string | null) => (date ? Math.floor((Date.now() - new Date(date).getTime()) / 86_400_000) : null);
const formatMoney = (value: number) => new Intl.NumberFormat(currentLocale(), { style: "currency", currency: "THB", maximumFractionDigits: 2 }).format(value);
const formatDate = (value: string | null) => (value ? new Intl.DateTimeFormat(currentLocale(), { dateStyle: "medium" }).format(new Date(value)) : "—");
const formatUpdated = (value: string) => new Intl.DateTimeFormat(currentLocale(), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" }).format(new Date(value));
const toError = (error: unknown) => (error instanceof Error ? error.message : "Unexpected error");

export function ProductionModuleTemplates({ bootstrap, notify }: Props) {
  const uiText = useUiText();
  const canRead = bootstrap.permissions.includes("estimate.read");
  const canEdit = bootstrap.permissions.includes("estimate.write");
  const canRetire = bootstrap.permissions.includes("master.write");
  const [items, setItems] = useState<ModuleTemplateSummary[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [total, setTotal] = useState(0);
  const [linePage, setLinePage] = useState(1);
  const [linePageSize, setLinePageSize] = useState(50);
  const loadSequence = useRef(0);
  const [search, setSearch] = useState("");
  const [discipline, setDiscipline] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<ModuleTemplateDetail | null>(null);
  const [editor, setEditor] = useState<{ mode: "new" | "copy" | "edit"; template?: ModuleTemplateDetail } | null>(null);
  const [retireConfirm, setRetireConfirm] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listFailed, setListFailed] = useState(false);
  // Price age is measured from when the page opened, not recomputed on every render.
  const [today] = useState(() => Date.now());

  const load = useCallback(async () => {
    const sequence = ++loadSequence.current;
    if (!canRead) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await listModuleTemplates({
        search: search || undefined,
        categoryCode: discipline || undefined,
        status: status || undefined,
        page,
        pageSize,
      });
      if (sequence !== loadSequence.current) return;
      setItems(result.items);
      setTotal(result.total);
      if (page > Math.max(1, Math.ceil(result.total / pageSize))) setPage(1);
      setError("");
      setListFailed(false);
    } catch (requestError) {
      if (sequence === loadSequence.current) {
        setError(toError(requestError));
        setListFailed(true);
      }
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, [canRead, search, discipline, status, page, pageSize]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [load]);

  const open = async (id: number) => {
    setDetailError("");
    setRetireConfirm(false);
    try {
      setSelected(await loadModuleTemplate(id));
      setLinePage(1);
    } catch (requestError) {
      setError(toError(requestError));
    }
  };

  const retire = async (template: ModuleTemplateDetail) => {
    setBusy(true);
    try {
      await retireModuleTemplate(template.id, template.rowVersion);
      notify(`${template.code} retired · existing estimates keep the lines they already have`);
      setSelected(null);
      await load();
    } catch (requestError) {
      setDetailError(toError(requestError));
    } finally {
      setBusy(false);
    }
  };

  if (!canRead) {
    return <EmptyState icon="lock" title="No access" message="บัญชีนี้ไม่มีสิทธิ์อ่านคลัง Master Template" />;
  }

  return (
    <div className="module-templates-page">
      {error && !listFailed ? (
        <div className="info-strip red">
          <Icon name="alertCircle" />
          <span>{error}</span>
        </div>
      ) : null}
      {/* The list and its toolbar are on @tomas-tc/ui (owner 2026-11-28); the details, editor and retire stay as they were. */}
      <Suspense fallback={null}>
        <KitModuleTemplates
          items={items}
          total={total}
          paging={{
            page,
            perPage: pageSize,
            total,
            onPage: setPage,
            onPerPage: (value) => {
              setPageSize(value);
              setPage(1);
            },
          }}
          search={search}
          onSearch={(value) => {
            setSearch(value);
            setPage(1);
          }}
          status={status}
          onStatus={(value) => {
            setStatus(value);
            setPage(1);
          }}
          discipline={discipline}
          onDiscipline={(value) => {
            setDiscipline(value);
            setPage(1);
          }}
          categories={COST_CATEGORIES}
          loading={loading}
          failed={listFailed}
          onReload={() => {
            void load();
          }}
          canCreate={canEdit}
          onCreate={() => setEditor({ mode: "new" })}
          onOpen={(id) => {
            void open(id);
          }}
          today={today}
        />
      </Suspense>

      {selected && !editor ? (
        <Modal
          title={`${selected.code} · ${selected.name}`}
          subtitle={`${selected.lineCount} ${uiText("Items")} · ${uiText("Revision")} ${selected.revision} · ${uiText("Last updated by")} ${selected.updatedByName}`}
          size="wide"
          onClose={() => {
            if (!busy) setSelected(null);
          }}
          footer={
            <>
              <button className="btn ghost" type="button" disabled={busy} onClick={() => setSelected(null)}>
                <LocalizedText text={"Close"} />
              </button>
              {canEdit ? (
                <button className="btn default" type="button" disabled={busy} onClick={() => setEditor({ mode: "copy", template: selected })}>
                  <Icon name="copy" />
                  <LocalizedText text={"คัดลอกเป็นชุดใหม่"} />
                </button>
              ) : null}
              {canRetire && selected.status !== "Retired" ? (
                <button className="btn warn" type="button" disabled={busy} onClick={() => setRetireConfirm(true)}>
                  <Icon name="trash" />
                  <LocalizedText text={"เลิกใช้งาน"} />
                </button>
              ) : null}
              <span className="spacer" />
              {canEdit && selected.status === "Draft" ? (
                <button className="btn primary" type="button" disabled={busy} onClick={() => setEditor({ mode: "edit", template: selected })}>
                  <Icon name="edit" />
                  <LocalizedText text={"แก้ไขชุดและรายการ"} />
                </button>
              ) : null}
            </>
          }
        >
          {detailError ? (
            <div className="info-strip red" role="alert">
              {detailError}
            </div>
          ) : null}
          {retireConfirm ? (
            <div className="info-strip amber">
              <span>
                <LocalizedText text={"เลิกใช้งานชุดนี้? ทีมจะเลือกใช้ใน Estimate ใหม่ไม่ได้ แต่ใบเดิมยังคงรายการไว้"} />
              </span>
              <button type="button" className="btn default sm" disabled={busy} onClick={() => setRetireConfirm(false)}>
                <LocalizedText text={"Cancelled"} />
              </button>
              <button
                type="button"
                className="btn warn sm"
                disabled={busy}
                onClick={() => {
                  void retire(selected);
                }}
              >
                <LocalizedText text={"ยืนยันเลิกใช้งาน"} />
              </button>
            </div>
          ) : null}
          <dl className="def-list module-template-summary">
            <div>
              <dt>
                <LocalizedText text={"Discipline"} />
              </dt>
              <dd>
                <span className="pill">{selected.categoryCode}</span> {selected.category}
              </dd>
            </div>
            <div>
              <dt>
                <LocalizedText text={"Project type"} />
              </dt>
              <dd>{selected.projectType || "—"}</dd>
            </div>
            <div>
              <dt>
                <LocalizedText text="Reference total" />
              </dt>
              <dd>
                <strong>{formatMoney(selected.referenceTotal)}</strong>
                <span className="module-template-summary-suffix">
                  {" "}
                  <LocalizedText text={"/ 1 ชุด"} />
                </span>
              </dd>
            </div>
            <div>
              <dt>
                <LocalizedText text="Labor package that goes with it" />
              </dt>
              <dd>
                {selected.laborPackage ? (
                  <>
                    <span className="pill">{selected.laborPackage.code}</span> {selected.laborPackage.name}
                    {selected.laborPackage.status !== "Active" ? (
                      <span className="module-template-summary-suffix">
                        {" "}
                        <LocalizedText text="Not offered in estimates until it is published" />
                      </span>
                    ) : null}
                  </>
                ) : (
                  <LocalizedText text="None" />
                )}
              </dd>
            </div>
            <div>
              <dt>
                <LocalizedText text="Used in" />
              </dt>
              <dd>
                {selected.usageCount} <LocalizedText text="Estimates" />
              </dd>
            </div>
            <div>
              <dt>
                <LocalizedText text="Created by" />
              </dt>
              <dd>
                {selected.createdByName}
                <time>{formatUpdated(selected.createdAt)}</time>
              </dd>
            </div>
            <div>
              <dt>
                <LocalizedText text="Last updated by" />
              </dt>
              <dd>
                {selected.updatedByName}
                <time>{formatUpdated(selected.updatedAt)}</time>
              </dd>
            </div>
            <div>
              <dt>
                <LocalizedText text={"Revision"} />
              </dt>
              <dd>{selected.revision}</dd>
            </div>
            <div>
              <dt>
                <LocalizedText text={"Status"} />
              </dt>
              <dd>
                <Badge>{selected.status}</Badge>
              </dd>
            </div>
          </dl>
          {selected.lines.some((line) => !line.referencePriceDate || (priceAgeInDays(line.referencePriceDate) ?? 0) > STALE_TEMPLATE_PRICE_DAYS) ? (
            <div className="info-strip amber">
              <Icon name="clock" />
              <span>
                <LocalizedText text={"มีรายการที่ไม่ระบุวันที่ราคา หรือราคาเกิน 180 วัน ควรตรวจสอบราคาก่อนใช้ใน Estimate"} />
              </span>
            </div>
          ) : null}
          {selected.description ? (
            <div className="module-template-description">
              <Icon name="file" />
              <div>
                <span>
                  <LocalizedText text="Template description" />
                </span>
                <p>{selected.description}</p>
              </div>
            </div>
          ) : null}
          <div className="module-template-lines-head">
            <div>
              <h3>
                <LocalizedText text="Items in template" />
              </h3>
              <p>
                {selected.lineCount} <LocalizedText text="Items" /> <LocalizedText text={"·"} /> <LocalizedText text="Quantity per set" />
              </p>
            </div>
            <TablePageSize
              value={linePageSize}
              onChange={(size) => {
                setLinePageSize(size);
                setLinePage(1);
              }}
            />
          </div>
          <div className="table-wrap module-template-detail-table">
            <table>
              <thead>
                <tr>
                  <th style={{ width: 130 }}>
                    <LocalizedText text={"Item code"} />
                  </th>
                  <th>
                    <LocalizedText text={"Description"} />
                  </th>
                  <th style={{ width: 140 }}>
                    <LocalizedText text={"Discipline"} />
                  </th>
                  <th style={{ width: 160 }}>
                    <LocalizedText text={"Supplier"} />
                  </th>
                  <th className="num" style={{ width: 90 }}>
                    <LocalizedText text="Qty / set" />
                  </th>
                  <th style={{ width: 80 }}>
                    <LocalizedText text={"Unit"} />
                  </th>
                  <th className="num" style={{ width: 130 }}>
                    <LocalizedText text="Reference cost" />
                  </th>
                  <th style={{ width: 120 }}>
                    <LocalizedText text={"Price date"} />
                  </th>
                </tr>
              </thead>
              <tbody>
                {selected.lines.slice((linePage - 1) * linePageSize, linePage * linePageSize).map((line) => (
                  <tr key={line.id}>
                    <td>
                      <strong className="mono">{line.itemCode}</strong>
                    </td>
                    <td>
                      <div className="cell-primary">
                        <strong>{line.description}</strong>
                        {line.brand || line.model ? <span>{[line.brand, line.model].filter(Boolean).join(" · ")}</span> : null}
                      </div>
                    </td>
                    <td>
                      <span className="pill">{line.categoryCode}</span> {line.category}
                    </td>
                    <td>{line.supplierName ?? "—"}</td>
                    <td className="num">{line.quantityPerModule}</td>
                    <td>{line.unit}</td>
                    <td className="num">{formatMoney(line.referenceUnitCost)}</td>
                    <td>{formatDate(line.referencePriceDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={linePage}
            pageCount={Math.max(1, Math.ceil(selected.lines.length / linePageSize))}
            from={selected.lines.length ? (linePage - 1) * linePageSize + 1 : 0}
            to={Math.min(linePage * linePageSize, selected.lines.length)}
            total={selected.lines.length}
            onPage={setLinePage}
          />
        </Modal>
      ) : null}

      {editor ? (
        <ModuleTemplateEditor
          template={editor.template}
          duplicate={editor.mode === "copy"}
          suppliers={bootstrap.suppliers}
          canPublish={canEdit}
          onClose={() => setEditor(null)}
          onSave={async (values) => {
            let savedId: number;
            if (editor.mode === "edit" && editor.template) {
              await updateModuleTemplate(editor.template.id, { ...values, rowVersion: editor.template.rowVersion });
              savedId = editor.template.id;
            } else {
              savedId = (await createModuleTemplate(values)).id;
            }
            setEditor(null);
            notify(`${values.name} · ${uiText("บันทึก Template แล้ว")}`);
            await load();
            await open(savedId);
          }}
        />
      ) : null}
    </div>
  );
}
