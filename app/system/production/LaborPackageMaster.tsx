"use client";

import { confirmDialog } from "../dialogs";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

/* The package details and draft form are on @tomas-tc/ui (owner follow-up 2026-11-28); they load with the page. */
const KitLaborPackageDetail = lazy(() => import("../tomas-ui/LaborPackageDetail").then((module) => ({ default: module.LaborPackageDetail })));
/* As its own menu screen the list is the Module Templates table (owner 2026-12-09); a package opens in a dialog. */
const KitLaborPackageList = lazy(() => import("../tomas-ui/EstimatingLibraryPages").then((module) => ({ default: module.LaborPackageListView })));
import {
  ApiClientError,
  createLaborPackage,
  installStandardLaborLibrary,
  listLaborPackages,
  loadLaborPackage,
  updateLaborPackage,
  type BootstrapData,
  type LaborPackageDetail,
  type LaborPackageInput,
  type LaborPackageSummary,
} from "../api-client";
import { Badge, EmptyState, Icon, Modal, Pagination, Panel, SearchInput, LoadingBlock } from "../ui";
import { laborPackageInput, laborPackagePermissions, suggestedCopyCode } from "../../../lib/labor-package-master";

import { useLanguage } from "../i18n";
import { LABOR_PACKAGE_COPY } from "./labor-package-copy";
import "./labor-package-master.css";

const PAGE_SIZE = 25;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : "ไม่สามารถทำรายการได้");
const unavailableMessage = (error: unknown) => (error instanceof ApiClientError && error.code === "labor_packages_unavailable" ? error.message : null);
const statusTone = (status: string): "green" | "amber" | "slate" => (status === "Active" ? "green" : status === "Draft" ? "amber" : "slate");

export function LaborPackageMaster({
  bootstrap,
  initialPackageId,
  onClose,
  onBack,
}: {
  bootstrap: BootstrapData;
  initialPackageId?: number;
  onClose?: () => void;
  /* Set when the screen was opened from somewhere the person expects to
     return to, rather than as a destination of its own. */
  onBack?: () => void;
}) {
  const { lang } = useLanguage();
  const t = useCallback((key: string) => (lang === "TH" ? (LABOR_PACKAGE_COPY[key]?.th ?? key) : lang === "JP" ? (LABOR_PACKAGE_COPY[key]?.jp ?? key) : key), [lang]);
  const permission = useMemo(() => laborPackagePermissions(bootstrap.permissions), [bootstrap.permissions]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(PAGE_SIZE);
  /* The menu screen shows a package in a dialog; inside an estimate's dialog the list and the details sit side by side. */
  const standalone = !onClose;
  const [detailOpen, setDetailOpen] = useState(false);
  const [items, setItems] = useState<LaborPackageSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<LaborPackageDetail | null>(null);
  const [draft, setDraft] = useState<LaborPackageInput | null>(null);
  const [copying, setCopying] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [showInstallConfirm, setShowInstallConfirm] = useState(false);
  const [error, setError] = useState("");
  const [listError, setListError] = useState("");
  const [success, setSuccess] = useState("");
  const [unavailable, setUnavailable] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const listSequence = useRef(0);
  const detailSequence = useRef(0);
  const listRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const stacked = () => typeof window !== "undefined" && window.matchMedia?.("(max-width: 1180px)").matches;

  const loadDetail = useCallback(
    async (id: number, force = false) => {
      if (!force && dirty && !(await confirmDialog(t("Discard unsaved changes?"), { danger: true }))) return;
      const sequence = ++detailSequence.current;
      setLoadingDetail(true);
      setError("");
      try {
        const detail = await loadLaborPackage(id);
        if (sequence !== detailSequence.current) return;
        setSelected(detail);
        setDraft(laborPackageInput(detail));
        setCopying(false);
        setDirty(false);
      } catch (requestError) {
        if (sequence === detailSequence.current) setError(messageOf(requestError));
      } finally {
        if (sequence === detailSequence.current) setLoadingDetail(false);
      }
    },
    [dirty, t],
  );

  useEffect(() => {
    const sequence = ++listSequence.current;
    const timer = window.setTimeout(() => {
      setLoadingList(true);
      void listLaborPackages({ search: search || undefined, status: status || undefined, page, pageSize })
        .then((result) => {
          if (sequence !== listSequence.current) return;
          setItems(result.items);
          setTotal(result.total);
          setUnavailable("");
          setListError("");
        })
        .catch((requestError) => {
          if (sequence !== listSequence.current) return;
          const reason = unavailableMessage(requestError);
          setItems([]);
          setTotal(0);
          setUnavailable(reason ?? "");
          setListError(reason ? "" : messageOf(requestError));
        })
        .finally(() => {
          if (sequence === listSequence.current) setLoadingList(false);
        });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [page, pageSize, refreshKey, search, status]);

  const initialLoaded = useRef<number | undefined>(undefined);
  const firstSelection = useRef(false);
  useEffect(() => {
    // The side-by-side layout opens the first package so the details pane is never empty; the menu screen waits for a click.
    if (standalone || initialPackageId || firstSelection.current || selected || !items.length) return;
    const timer = window.setTimeout(() => {
      firstSelection.current = true;
      void loadDetail(items[0].id);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [initialPackageId, items, loadDetail, selected, standalone]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (initialPackageId && initialLoaded.current !== initialPackageId) {
      initialLoaded.current = initialPackageId;
      void loadDetail(initialPackageId, true);
    }
  }, [initialPackageId, loadDetail]);

  const refresh = () => {
    if (saving || installing) return;
    setSuccess("");
    setRefreshKey((value) => value + 1);
    if (selected && !copying) void loadDetail(selected.id);
  };

  const installStarterLibrary = async () => {
    if (!permission.canPublish || installing) return;
    setInstalling(true);
    setError("");
    setSuccess("");
    try {
      const result = await installStandardLaborLibrary();
      const created = result.createdLabor.length + result.createdSupport.length;
      setSuccess(
        created > 0
          ? `${t("Standard library installed")}: ${result.createdLabor.length} ${t("labor packages")}, ${result.createdSupport.length} ${t("support-cost templates")}`
          : t("The standard library is already installed."),
      );
      setShowInstallConfirm(false);
      setSearch("");
      setStatus("");
      setPage(1);
      setRefreshKey((value) => value + 1);
    } catch (requestError) {
      setError(messageOf(requestError));
    } finally {
      setInstalling(false);
    }
  };
  const patchHeader = (change: Partial<LaborPackageInput>) => {
    setDraft((current) => (current ? { ...current, ...change } : current));
    setDirty(true);
  };
  const patchLine = (index: number, change: Partial<LaborPackageInput["lines"][number]>) => {
    setDraft((current) => (current ? { ...current, lines: current.lines.map((line, position) => (position === index ? { ...line, ...change } : line)) } : current));
    setDirty(true);
  };

  const save = async (publish: boolean) => {
    if (!draft || (!copying && !selected)) return;
    const snapshot = structuredClone(draft);
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const input = { ...snapshot, status: publish ? "Active" : "Draft" };
      if (copying) {
        const created = await createLaborPackage(input);
        setSuccess(`${t("Draft copy created")}: ${created.code}`);
        setRefreshKey((value) => value + 1);
        await loadDetail(created.id, true);
      } else if (selected) {
        await updateLaborPackage(selected.id, { ...input, rowVersion: selected.rowVersion });
        setSuccess(t(publish ? "Package published" : "Draft saved"));
        setRefreshKey((value) => value + 1);
        await loadDetail(selected.id, true);
      }
    } catch (requestError) {
      if (requestError instanceof ApiClientError && requestError.status === 409 && selected && !copying) {
        setError(`${messageOf(requestError)} — ${t("Your changes are preserved. Refresh to review the latest version.")}`);
      } else setError(messageOf(requestError));
    } finally {
      setSaving(false);
    }
  };

  const startCopy = () => {
    if (!selected || !permission.canEditDraft) return;
    setDraft({ ...laborPackageInput(selected, "Draft"), code: suggestedCopyCode(selected.code), name: `${selected.name} (${t("Copy")})` });
    setCopying(true);
    setDirty(true);
    setSuccess("");
    setError("");
  };
  const editable = Boolean(!saving && draft && permission.canEditDraft && (copying || selected?.status === "Draft"));

  const labelStatus = (value: string) => t(value === "Active" ? "Ready to use" : value === "Retired" ? "Retired" : "Draft");
  const close = async () => {
    if (!dirty || (await confirmDialog(t("Discard unsaved changes?"), { danger: true }))) onClose?.();
  };
  const back = async () => {
    if (!dirty || (await confirmDialog(t("Discard unsaved changes?"), { danger: true }))) onBack?.();
  };
  const help = (
    <details className="labor-guide">
      <summary>
        <Icon name="book" />
        {t("How to create and use a package")}
        <Icon name="chevronDown" />
      </summary>
      <ol>
        {[
          ["Create from an estimate", "Use Save as labor package on an existing estimate work package. It will appear here as a draft."],
          ["Review and publish", "Check activities and defaults. An authorized master-data editor can publish the draft."],
          ["Reuse in Estimate Cost", "Open a labor package picker in your estimate and select a ready-to-use package. Internal rates use the current rate master."],
        ].map(([title, body], index) => (
          <li key={title}>
            <span className="labor-step">{index + 1}</span>
            <div>
              <strong>{t(title)}</strong>
              <p>{t(body)}</p>
            </div>
          </li>
        ))}
      </ol>
    </details>
  );

  const closeDetail = async () => {
    if (saving || (dirty && !(await confirmDialog(t("Discard unsaved changes?"), { danger: true })))) return;
    setDetailOpen(false);
    setCopying(false);
    setDirty(false);
    if (selected) setDraft(laborPackageInput(selected));
  };
  const detailForm =
    draft && !loadingDetail ? (
      <Suspense fallback={null}>
        <KitLaborPackageDetail
          t={t}
          draft={draft}
          status={copying ? "Draft" : (selected?.status ?? "Draft")}
          revision={selected?.revision}
          title={copying ? t("New draft copy") : (selected?.name ?? t("Package details"))}
          copying={copying}
          dirty={dirty}
          saving={saving}
          editable={editable}
          canEditDraft={permission.canEditDraft}
          canPublish={permission.canPublish}
          onPatchHeader={patchHeader}
          onPatchLine={patchLine}
          onSave={(publish) => void save(publish)}
          onStartCopy={startCopy}
          onDiscard={async () => {
            if (selected && (await confirmDialog(t("Discard unsaved changes?"), { danger: true }))) {
              setDraft(laborPackageInput(selected));
              setDirty(false);
            }
          }}
          onCancelCopy={async () => {
            if (selected && (await confirmDialog(t("Discard unsaved changes?"), { danger: true }))) {
              setDraft(laborPackageInput(selected));
              setCopying(false);
              setDirty(false);
            }
          }}
          onClose={onClose && !onBack ? () => void close() : undefined}
        />
      </Suspense>
    ) : null;

  const notices = (
    <>
      {onBack ? (
        <div className="labor-back">
          <button className="btn ghost sm" type="button" disabled={saving} onClick={back}>
            <Icon name="chevronLeft" />
            {t("Back to the library")}
          </button>
        </div>
      ) : null}
      {error ? (
        <div className="info-strip red" role="alert">
          <Icon name="alertCircle" />
          <span>{error}</span>
        </div>
      ) : null}
      {listError ? (
        <div className="info-strip red" role="alert">
          {listError}
          <button type="button" className="btn ghost" onClick={refresh}>
            {t("Refresh")}
          </button>
        </div>
      ) : null}
      {success ? (
        <div className="info-strip green" role="status">
          <Icon name="checkCircle" />
          <span>{success}</span>
        </div>
      ) : null}
      {showInstallConfirm ? (
        <section className="labor-install-confirm" role="alertdialog" aria-labelledby="labor-install-title" aria-describedby="labor-install-description">
          <div>
            <strong id="labor-install-title">{t("Install Excel labor cost masters")}</strong>
            <p id="labor-install-description">{t("This adds 11 labor packages and 8 companion support-cost templates. Existing masters with the same code are kept unchanged.")}</p>
          </div>
          <div className="labor-install-actions">
            <button className="btn ghost" type="button" disabled={installing} onClick={() => setShowInstallConfirm(false)}>
              {t("Cancel")}
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={installing}
              onClick={() => {
                void installStarterLibrary();
              }}
            >
              {installing ? t("Installing…") : t("Install 19 masters")}
            </button>
          </div>
        </section>
      ) : null}
      {!permission.canEditDraft ? (
        <div className="info-strip">
          <Icon name="lock" />
          <span>{t("View only — you can review packages but cannot edit them.")}</span>
        </div>
      ) : null}
    </>
  );

  if (standalone)
    return (
      <div className="labor-master">
        {notices}
        {unavailable ? (
          <EmptyState icon="alertCircle" title={t("Labor packages are unavailable")} message={unavailable} />
        ) : (
          <Suspense fallback={<LoadingBlock>{t("Loading packages…")}</LoadingBlock>}>
            <KitLaborPackageList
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
              loading={loadingList}
              failed={Boolean(listError)}
              onReload={refresh}
              canInstall={permission.canPublish && !installing}
              onInstall={() => setShowInstallConfirm(true)}
              onOpen={(id) => {
                setDetailOpen(true);
                void loadDetail(id, true);
              }}
            />
          </Suspense>
        )}
        {detailOpen ? (
          <Modal title={copying ? t("New draft copy") : (selected?.name ?? t("Package details"))} size="wide" onClose={() => void closeDetail()}>
            {detailForm ?? <LoadingBlock>{t("Loading details…")}</LoadingBlock>}
          </Modal>
        ) : null}
      </div>
    );

  return (
    <div className="labor-master">
      {notices}
      <p className="labor-note muted">{t("Labor packages use person-days. Travel, accommodation, tools and safety are installed as companion templates in Module Templates.")}</p>
      {help}
      {unavailable ? (
        <EmptyState icon="alertCircle" title={t("Labor packages are unavailable")} message={unavailable} />
      ) : (
        <div className="labor-workspace">
          <section className="labor-library" aria-label={t("Labor Packages")} ref={listRef}>
            <div className="labor-library-tools">
              <SearchInput
                link="q"
                value={search}
                onChange={(value) => {
                  setSearch(value);
                  setPage(1);
                }}
                placeholder={t("Search name, code or activity")}
              />
              <div className="labor-status-filters" role="group" aria-label={t("Labor Packages")}>
                {[
                  ["", "All"],
                  ["Active", "Ready to use"],
                  ["Draft", "Draft"],
                  ["Retired", "Retired"],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    className={status === value ? "is-active" : ""}
                    type="button"
                    aria-pressed={status === value}
                    onClick={() => {
                      setStatus(value);
                      setPage(1);
                    }}
                  >
                    {t(label)}
                  </button>
                ))}
              </div>
              <div className="labor-result-count" aria-live="polite">
                {loadingList ? t("Loading packages…") : `${total} ${t("packages found")}`}
              </div>
            </div>
            {loadingList ? (
              <LoadingBlock>{t("Loading packages…")}</LoadingBlock>
            ) : items.length ? (
              <ul className="labor-package-list">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      className={`labor-package-card${selected?.id === item.id && !copying ? " is-selected" : ""}`}
                      type="button"
                      disabled={saving || (copying && dirty)}
                      aria-pressed={selected?.id === item.id && !copying}
                      onClick={() => {
                        void loadDetail(item.id).then(() => {
                          if (stacked()) detailRef.current?.scrollIntoView({ block: "start" });
                        });
                      }}
                    >
                      <span className="labor-card-top">
                        <Badge tone={statusTone(item.status)}>{labelStatus(item.status)}</Badge>
                        <span className="muted">
                          {t("Revision")} {item.revision}
                        </span>
                      </span>
                      <strong className="labor-card-name">{item.name}</strong>
                      <span className="labor-card-code">{item.code}</span>
                      <span className="labor-card-meta">
                        <span>
                          {item.costType} · {item.lineCount} {t("activities")}
                        </span>
                        <Icon name="chevronRight" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon="search"
                title={t(search || status ? "No matching packages" : "No labor packages yet")}
                message={t(search || status ? "Try another search or clear the filters." : "Use Save as labor package on an existing estimate work package. It will appear here as a draft.")}
                action={
                  search || status ? (
                    <button
                      className="btn default"
                      type="button"
                      onClick={() => {
                        setSearch("");
                        setStatus("");
                        setPage(1);
                      }}
                    >
                      {t("Clear filters")}
                    </button>
                  ) : undefined
                }
              />
            )}
            {total > PAGE_SIZE ? (
              <Pagination
                page={page}
                pageCount={Math.max(1, Math.ceil(total / PAGE_SIZE))}
                from={total ? (page - 1) * PAGE_SIZE + 1 : 0}
                to={Math.min(page * PAGE_SIZE, total)}
                total={total}
                onPage={setPage}
              />
            ) : null}
          </section>
          <div className="labor-detail" ref={detailRef}>
            {draft ? (
              <button className="btn ghost sm labor-to-list" type="button" onClick={() => listRef.current?.scrollIntoView({ block: "start" })}>
                <Icon name="chevronLeft" />
                {t("Back to the package list")}
              </button>
            ) : null}
            {detailForm ?? (
              <Panel title={t("Package details")}>
                {loadingDetail ? (
                  <LoadingBlock>{t("Loading details…")}</LoadingBlock>
                ) : (
                  <div className="labor-start">
                    <span className="labor-start-icon">
                      <Icon name="layers" />
                    </span>
                    <h2>{t("Select a package to get started")}</h2>
                    <p>{t("Choose a package from the list to review its activities, edit a draft or make a copy.")}</p>
                  </div>
                )}
              </Panel>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
