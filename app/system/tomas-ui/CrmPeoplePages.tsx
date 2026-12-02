"use client";
/*
 * Customers & Contacts, Customer 360, contacts, activities and documents on @tomas-tc/ui (CRM list and detail pages, owner
 * 2026-11-26: "ย้ายหน้ารายการและรายละเอียด CRM ไปใช้ @tomas-tc/ui"). The calls, permissions, row versions and screen links
 * are the ones the old pages used; only the markup is the kit's. The company register panel (ErpMasterPanel) and the
 * new-customer dialog (CustomerModal) are old app parts, so they sit beside the kit's roots, never inside one.
 *
 * Customers and contacts are one directory since 2026-11-27 (owner: "ลูกค้ากับผู้ติดต่อ อยากยุบรวมกัน และทำให้ UI ใช้ได้แบบง่ายๆ"):
 * one search reaches both server lists, and Customer 360 stays the company's page. No record is merged or moved.
 */
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Label, NamedIcon, Notice, SearchInput, Tabs, TabsContent, TabsList, TabsTrigger } from "@tomas-tc/ui";
import { useCallback, useId, useRef, useState, type ReactNode } from "react";
import { apiRequest, downloadCrmDocument, uploadCrmDocument, type BootstrapData } from "../api-client";
import { useLanguage, useT } from "../i18n";
import { useLinkedControl } from "../screen-link";
import { CustomerModal } from "../production/AdminAnalyticsScreens";
import { ErpMasterPanel } from "../production/ErpMasterPanel";
import { CRM_COPY } from "../production/crm-copy";
import {
  crmFailure,
  crmRequest,
  customerOptions,
  formatDay,
  formatMoment,
  teamOptions,
  text,
  useCrmData,
  useDebounced,
  type CrmPage,
  type CrmRecord,
  type CustomerDetail,
} from "../production/crm-records";
import { ActivityDialog, ContactDialog, CrmFormDialog, EntityPicker, RemoveDialog, type FieldSpec } from "./CrmForms";
import {
  Chips,
  EmptyBlock,
  FilterSelect,
  LoadError,
  LoadingRows,
  OpenLink,
  PagingBar,
  RecordTable,
  Section,
  StatusBadge,
  SummaryBar,
  Toolbar,
  money,
  type Column,
  type Paging,
  type TableStates,
} from "./CrmKitParts";
import { TomasUi } from "./TomasUi";
import { AppDialogFrame } from "./VisibleFrame";

const params = (values: Record<string, string>) => new URLSearchParams(Object.entries(values).filter(([, v]) => v !== ""));
export const ACTIVITY_TYPES = ["Meeting", "Call", "Email", "SiteVisit", "CustomerUpdate", "InternalDiscussion", "MessageLINE", "Note", "Other"];

/** The words a table's states use, in the reader's language. */
export function useTableStates(): TableStates {
  const t = useT();
  return { loading: t("CRM.loading"), failed: t("CRM.loadFailed"), retry: t("CRM.retry") };
}
/** A code's words: a CRM code when the CRM copy has it (stages, statuses), the app's dictionary otherwise. */
export function useCodeLabel() {
  const t = useT();
  return (code: string) => (!code ? "—" : CRM_COPY[`CRM.${code}`] ? t(`CRM.${code}`) : t(code === "Approved" ? "CRM.costApproved" : code));
}
/** Paging over rows the page already holds (Customer 360's tabs, documents). */
function useLocalPage<Row>(rows: Row[]) {
  const [page, setPage] = useState(1),
    [perPage, setPerPage] = useState(10);
  const pages = Math.max(1, Math.ceil(rows.length / perPage)),
    current = Math.min(page, pages);
  return {
    rows: rows.slice((current - 1) * perPage, current * perPage),
    paging: {
      page: current,
      perPage,
      total: rows.length,
      onPage: setPage,
      onPerPage: (n: number) => {
        setPerPage(n);
        setPage(1);
      },
    },
  };
}

/* ------------------------------------------------------------------ documents */

/** Documents of a customer, a deal or one activity: upload (for those who log activities), the list, download on the name. */
export function DocumentsPanel({
  bootstrap,
  customerId,
  opportunityId,
  activityId,
  year,
  bare,
}: {
  bootstrap: BootstrapData;
  customerId: number;
  opportunityId?: number;
  activityId?: number;
  year?: string;
  bare?: boolean;
}) {
  const t = useT(),
    { lang } = useLanguage(),
    states = useTableStates(),
    input = useRef<HTMLInputElement>(null);
  const state = useCrmData<CrmRecord[]>(
    `/api/v1/crm/documents?${params({ customerId: String(customerId), opportunityId: opportunityId ? String(opportunityId) : "", activityId: activityId ? String(activityId) : "", year: year ?? "" })}`,
  );
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const writable = bootstrap.permissions.includes("crm.activity.write");
  const local = useLocalPage(state.shown ?? []);
  const download = async (r: CrmRecord) => {
    setError("");
    try {
      const blob = await downloadCrmDocument(Number(r.id)),
        url = URL.createObjectURL(blob),
        a = document.createElement("a");
      a.href = url;
      a.download = text(r.name);
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("CRM.downloadFailed");
    }
  };
  const upload = (file: File) => {
    setBusy(true);
    setError("");
    void uploadCrmDocument(file, customerId, opportunityId, activityId)
      .then(state.refresh)
      .catch((failure: unknown) => setError(crmFailure(failure).key === "CRM.error" ? "CRM.uploadFailed" : crmFailure(failure).key))
      .finally(() => setBusy(false));
  };
  const columns: Column<CrmRecord>[] = [
    { key: "name", label: t("CRM.recordName"), render: (r) => <OpenLink onOpen={() => void download(r)}>{text(r.name)}</OpenLink> },
    { key: "by", label: t("CRM.uploadedByName"), render: (r) => text(r.uploadedByName) || "—" },
    { key: "at", label: t("CRM.uploadedAt"), render: (r) => formatMoment(r.uploadedAt, lang) || "—" },
    { key: "size", label: t("CRM.sizeBytes"), className: "text-right tabular-nums", render: (r) => Number(r.sizeBytes ?? 0).toLocaleString("en-US") },
  ];
  const action = writable ? (
    <>
      <input
        ref={input}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      <Button type="button" variant="outline" size="sm" disabled={busy} data-guide="crm.upload" onClick={() => input.current?.click()}>
        <NamedIcon name={busy ? "loader-circle" : "upload"} className={busy ? "size-4 animate-spin" : "size-4"} />
        {t(busy ? "CRM.uploading" : "CRM.upload")}
      </Button>
    </>
  ) : null;
  const body = (
    <>
      {error ? (
        <p role="alert" className="px-4 pt-3 text-sm text-destructive">
          {t(error)}
        </p>
      ) : null}
      <RecordTable
        label={t("CRM.documents")}
        columns={columns}
        rows={local.rows}
        rowKey={(r) => text(r.id)}
        loading={state.loading}
        failed={state.error}
        onRetry={state.refresh}
        states={states}
        paging={local.paging}
        empty={<EmptyBlock icon="file" title={t("CRM.noDocuments")} hint={t(writable ? "CRM.noDocumentsHint" : "CRM.noRecordsHint")} />}
      />
    </>
  );
  return bare ? (
    <div className="grid gap-2">
      <div className="flex justify-end">{action}</div>
      {body}
    </div>
  ) : (
    <Section title={t("CRM.documents")} actions={action} flush>
      {body}
    </Section>
  );
}

/* ------------------------------------------------------------------ activities */

/** The activity form; this side keeps the API call. */
export function ActivityEditor({
  bootstrap,
  customerId,
  opportunityId,
  onClose,
  onSaved,
}: {
  bootstrap: BootstrapData;
  customerId?: number;
  opportunityId?: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <ActivityDialog
      bootstrap={bootstrap}
      customerId={customerId}
      opportunityId={opportunityId}
      onClose={onClose}
      onSave={async (v) => {
        const next = text(v.action).trim() ? { action: v.action, ownerId: v.nextOwnerId, dueDate: v.dueDate } : undefined;
        await crmRequest("/api/v1/crm/activities", "POST", { ...v, occurredAt: new Date(text(v.occurredAt)).toISOString(), nextAction: next });
        onSaved();
      }}
    />
  );
}

/* One activity: when, what, who, and (on the activity list) which customer and deal it belongs to, each a link (CRM-13). */
export function ActivityTimeline({
  rows,
  bootstrap,
  empty,
  openOpportunity,
  openCustomer,
}: {
  rows: CrmRecord[];
  bootstrap: BootstrapData;
  empty: ReactNode;
  openOpportunity?: (id: number) => void;
  openCustomer?: (id: number) => void;
}) {
  const t = useT(),
    { lang } = useLanguage(),
    [documents, setDocuments] = useState<CrmRecord | null>(null);
  if (!rows.length) return <>{empty}</>;
  return (
    <>
      <ol className="grid divide-y">
        {rows.map((r) => (
          <li key={text(r.id)} className="grid gap-1.5 px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span>{formatMoment(r.occurredAt, lang)}</span>
              <StatusBadge code="Open" label={t(`CRM.${text(r.activityType)}`)} />
              <span>{text(r.ownerName)}</span>
            </div>
            {openCustomer || openOpportunity ? (
              <p className="flex flex-wrap items-center gap-1 text-xs">
                {openCustomer ? (
                  <OpenLink onOpen={() => openCustomer(Number(r.customerId))}>
                    {text(r.customerName)}
                    {r.customerCode ? ` (${text(r.customerCode)})` : ""}
                  </OpenLink>
                ) : null}
                {r.opportunityId && openOpportunity ? (
                  <>
                    <span className="text-muted-foreground">·</span>
                    <OpenLink onOpen={() => openOpportunity(Number(r.opportunityId))}>
                      {text(r.opportunityNo) || t("CRM.sourceOpportunity")} · {text(r.opportunityName)}
                    </OpenLink>
                  </>
                ) : null}
              </p>
            ) : null}
            <h3 className="text-sm font-semibold text-foreground">{text(r.summary)}</h3>
            {r.decision ? <p className="text-sm text-foreground/80">{text(r.decision)}</p> : null}
            {r.actionItems ? <p className="text-sm text-foreground/80">{text(r.actionItems)}</p> : null}
            {r.participants ? (
              <p className="text-xs text-muted-foreground">
                {t("CRM.participants")}: {text(r.participants)}
              </p>
            ) : null}
            {r.nextAction ? (
              <p className="text-xs">
                <span className="text-muted-foreground">{t("CRM.action")}:</span> {text(r.nextAction)} · {text(r.nextOwnerName)} · {formatDay(r.nextDue, lang)}
              </p>
            ) : null}
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => setDocuments(r)}>
                <NamedIcon name="file-text" className="size-4" />
                {t("CRM.documents")}
              </Button>
            </div>
          </li>
        ))}
      </ol>
      {documents ? (
        <Dialog open onOpenChange={(open) => !open && setDocuments(null)}>
          <DialogContent className="flex max-h-[min(92vh,900px)] flex-col gap-0 p-0 sm:max-w-4xl">
            <DialogHeader className="border-b px-6 pt-5 pb-3 pr-12">
              <DialogTitle>{t("CRM.documents")}</DialogTitle>
              <DialogDescription>{text(documents.summary)}</DialogDescription>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
              <DocumentsPanel
                bootstrap={bootstrap}
                customerId={Number(documents.customerId)}
                opportunityId={documents.opportunityId ? Number(documents.opportunityId) : undefined}
                activityId={Number(documents.id)}
                bare
              />
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}

/* The activity timeline, searched and filtered on the server (CRM-03): words in the summary, the customer or the deal,
   the customer, the owner, the type and a date range, every page reachable. The type counts read the same filters
   (but the type), and each count is the filter it names (CRM-07). */
export function ActivitiesPanel({
  bootstrap,
  customerId,
  year,
  openOpportunity,
  openCustomer,
  withFollowups,
}: {
  bootstrap: BootstrapData;
  customerId?: number;
  year?: string;
  openOpportunity?: (id: number) => void;
  openCustomer?: (id: number) => void;
  /** The CRM Activities page: the person's open follow-ups lead, apart from the activities already logged. */
  withFollowups?: boolean;
}) {
  const t = useT(),
    states = useTableStates();
  const [page, setPage] = useState(1),
    [perPage, setPerPage] = useState(30),
    [add, setAdd] = useState(false),
    [followupsRevision, setFollowupsRevision] = useState(0);
  const [search, setSearch] = useState(""),
    [customer, setCustomer] = useState(""),
    [owner, setOwner] = useState(""),
    [type, setType] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const reset =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };
  useLinkedControl(customerId ? null : "q", search, reset(setSearch));
  const state = useCrmData<CrmPage & { types?: Record<string, number>; allTypes?: number }>(
    `/api/v1/crm/activities?${params({ page: String(page), pageSize: String(perPage), customerId: customerId ? String(customerId) : customer, ownerId: owner, activityType: type, search, from, to, year: year ?? "" })}`,
  );
  const shown = state.shown,
    rows = shown?.items ?? [],
    writable = bootstrap.permissions.includes("crm.activity.write");
  const filtered = Boolean(search || customer || owner || type || from || to);
  const clear = () => {
    setSearch("");
    setCustomer("");
    setOwner("");
    setType("");
    setFrom("");
    setTo("");
    setPage(1);
  };
  const empty = filtered ? (
    <EmptyBlock
      title={t("CRM.empty")}
      hint={t("CRM.emptyHint")}
      action={
        <Button type="button" variant="outline" size="sm" onClick={clear}>
          {t("CRM.clearFilters")}
        </Button>
      }
    />
  ) : (
    // The page's one Add activity button sits in the toolbar above; the empty list only says what to do (no second form opener).
    <EmptyBlock icon="calendar" title={t(customerId ? "CRM.noActivitiesCustomer" : "CRM.noActivities")} hint={t(writable ? "CRM.noActivitiesHint" : "CRM.noActivitiesReadOnly")} />
  );
  return (
    <>
      <TomasUi>
        <div className="grid gap-3">
          {withFollowups ? (
            <MyFollowups
              bootstrap={bootstrap}
              revision={followupsRevision}
              openOpportunity={openOpportunity}
              onChanged={() => {
                state.refresh();
              }}
            />
          ) : null}
          <div className="flex flex-wrap items-center gap-3" data-guide="crm.activity.types">
            <Chips
              label={t("CRM.activityType")}
              items={ACTIVITY_TYPES.filter((key) => Number(shown?.types?.[key] ?? 0) > 0 || type === key).map((key) => ({
                key,
                label: t(`CRM.${key}`),
                value: Number(shown?.types?.[key] ?? 0),
                tone: "blue",
              }))}
              active={type}
              onPick={reset(setType)}
            />
            <span className="text-xs text-muted-foreground">{t("CRM.activitiesInScope").replace("{n}", String(shown?.allTypes ?? shown?.total ?? 0))}</span>
          </div>
          <Toolbar guide="crm.activity.filters">
            <SearchInput className="w-64" value={search} placeholder={t("CRM.searchActivities")} aria-label={t("CRM.searchActivities")} onValueChange={reset(setSearch)} />
            {customerId ? null : (
              <div className="w-56">
                <EntityPicker ariaLabel={t("CRM.customerId")} placeholder={t("CRM.allCustomers")} value={customer} options={customerOptions(bootstrap)} clearable onChange={reset(setCustomer)} />
              </div>
            )}
            <div className="w-52">
              <EntityPicker ariaLabel={t("CRM.ownerId")} placeholder={t("CRM.allOwners")} value={owner} options={teamOptions(bootstrap)} clearable onChange={reset(setOwner)} />
            </div>
            <FilterSelect label={t("CRM.activityType")} allLabel={t("CRM.allTypes")} value={type} onChange={reset(setType)} options={ACTIVITY_TYPES.map((s) => ({ value: s, label: t(`CRM.${s}`) }))} />
            <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {t("CRM.from")}
              <Input type="date" className="w-40" value={from} max={to || undefined} onChange={(e) => reset(setFrom)(e.target.value)} />
            </Label>
            <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {t("CRM.to")}
              <Input type="date" className="w-40" value={to} min={from || undefined} onChange={(e) => reset(setTo)(e.target.value)} />
            </Label>
            {filtered ? (
              <Button type="button" variant="ghost" size="sm" onClick={clear}>
                {t("CRM.clearFilters")}
              </Button>
            ) : null}
            <span className="flex-1" />
            {writable ? (
              <Button type="button" data-guide="crm.addActivity" onClick={() => setAdd(true)}>
                <NamedIcon name="plus" className="size-4" />
                {t("CRM.addActivity")}
              </Button>
            ) : null}
          </Toolbar>
          <Section
            title={withFollowups ? `${t("Sales.loggedActivities")} · ${shown?.total ?? 0}` : `${shown?.total ?? 0} ${t("CRM.activities")}`}
            subtitle={filtered ? t("CRM.filteredResults") : withFollowups ? t("Sales.loggedActivitiesHint") : undefined}
            guide={withFollowups ? "crm.activity.logged" : undefined}
            flush
          >
            {state.error ? <LoadError message={states.failed} retryLabel={states.retry} onRetry={state.refresh} /> : null}
            {state.loading && !rows.length ? <LoadingRows label={states.loading} /> : null}
            {rows.length || !state.loading ? (
              <div className={state.loading ? "opacity-60 transition-opacity" : undefined} aria-busy={state.loading || undefined}>
                <ActivityTimeline bootstrap={bootstrap} rows={rows} empty={state.error ? null : empty} openOpportunity={openOpportunity} openCustomer={customerId ? undefined : openCustomer} />
              </div>
            ) : null}
            {shown && rows.length ? (
              <PagingBar
                paging={{
                  page,
                  perPage,
                  total: shown.total,
                  onPage: setPage,
                  onPerPage: (n) => {
                    setPerPage(n);
                    setPage(1);
                  },
                }}
              />
            ) : null}
          </Section>
        </div>
      </TomasUi>
      {add ? (
        <ActivityEditor
          bootstrap={bootstrap}
          customerId={customerId}
          onClose={() => setAdd(false)}
          onSaved={() => {
            state.refresh();
            // An activity saved with a next action adds a follow-up: the list above shows it at once.
            setFollowupsRevision((value) => value + 1);
          }}
        />
      ) : null}
    </>
  );
}

/**
 * The person's open follow-ups (GET /api/v1/crm/my-work), the next action first: overdue, then today, then the days ahead
 * (sales lean 2026-11-28). Each one says its deal and customer, opens the deal, and is closed with Done or changed with
 * Edit, the same PUT the deal page's follow-up list makes (the owner may update their own; moving it to someone else
 * needs crm.write, as the API checks). A done follow-up leaves this list and shows as Done on its deal.
 */
function MyFollowups({ bootstrap, revision, openOpportunity, onChanged }: { bootstrap: BootstrapData; revision: number; openOpportunity?: (id: number) => void; onChanged: () => void }) {
  const t = useT(),
    { lang } = useLanguage(),
    states = useTableStates();
  const state = useCrmData<{ actions: CrmRecord[] }>(`/api/v1/crm/my-work?r=${revision}`);
  const [edit, setEdit] = useState<CrmRecord | null>(null),
    [busy, setBusy] = useState(""),
    [failed, setFailed] = useState("");
  const actions = state.shown?.actions ?? [];
  const [today] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: process.env.NEXT_PUBLIC_BUSINESS_TIME_ZONE ?? "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()),
  );
  const overdue = actions.filter((r) => text(r.dueDate).slice(0, 10) < today).length,
    dueToday = actions.filter((r) => text(r.dueDate).slice(0, 10) === today).length;
  const reassign = bootstrap.permissions.includes("crm.write");
  const fields: FieldSpec[] = [
    { key: "action", required: true, wide: true, maxLength: 1000 },
    ...(reassign ? [{ key: "ownerId", required: true, searchable: true, placeholder: "CRM.searchPerson", options: teamOptions(bootstrap) }] : []),
    { key: "dueDate", required: true, type: "date" },
    { key: "priority", options: ["Low", "Normal", "High", "Urgent"].map((s) => ({ value: s, label: t(s) })) },
    { key: "status", options: ["Open", "WaitingCustomer", "WaitingInternal", "WaitingSupplier", "Done", "Cancelled"].map((s) => ({ value: s, label: t(`CRM.${s}`) })) },
  ];
  const done = async (r: CrmRecord) => {
    setBusy(text(r.id));
    setFailed("");
    try {
      await crmRequest(`/api/v1/crm/opportunities/${r.opportunityId}/followups/${r.id}`, "PUT", { rowVersion: r.rowVersion, status: "Done" });
      state.refresh();
      onChanged();
    } catch (error) {
      setFailed(crmFailure(error).key);
    } finally {
      setBusy("");
    }
  };
  const when = (day: string) =>
    day < today
      ? { tone: "Overdue", text: `${t("CRM.Overdue")} · ${formatDay(day, lang)}` }
      : day === today
        ? { tone: "DueToday", text: t("CRM.DueToday") }
        : { tone: "Scheduled", text: formatDay(day, lang) };
  return (
    <Section
      title={`${t("Sales.myFollowups")} · ${actions.length}`}
      subtitle={overdue || dueToday ? t("Sales.myFollowupsDue").replace("{late}", String(overdue)).replace("{today}", String(dueToday)) : t("Sales.myFollowupsHint")}
      guide="crm.activity.todo"
      flush
    >
      {failed ? (
        <div role="alert" className="p-3">
          <Notice tone="error">{t(failed)}</Notice>
        </div>
      ) : null}
      {state.error ? <LoadError message={states.failed} retryLabel={states.retry} onRetry={state.refresh} /> : null}
      {!actions.length ? (
        state.loading ? (
          <LoadingRows label={states.loading} rows={2} />
        ) : state.error ? null : (
          <EmptyBlock icon="circle-check" title={t("CRM.noFollowups")} hint={t("CRM.myWorkClear")} />
        )
      ) : (
        <ol className="grid divide-y" aria-label={t("Sales.myFollowups")}>
          {actions.map((r) => {
            const day = text(r.dueDate).slice(0, 10),
              due = when(day);
            return (
              <li key={text(r.id)} className="grid grid-cols-[minmax(0,1fr)] gap-2 px-4 py-2.5 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto] sm:items-center sm:gap-3">
                <span className="flex flex-wrap items-center gap-1">
                  <StatusBadge code={due.tone} label={due.text} />
                  {text(r.status) !== "Open" ? <StatusBadge code={text(r.status)} label={t(`CRM.${text(r.status)}`)} /> : null}
                </span>
                <div className="grid min-w-0 gap-0.5">
                  <strong className="text-sm font-medium wrap-anywhere text-foreground">{text(r.action)}</strong>
                  <span className="text-xs wrap-anywhere text-muted-foreground">
                    {openOpportunity ? (
                      <OpenLink className="w-fit max-w-full wrap-anywhere" onOpen={() => openOpportunity(Number(r.opportunityId))}>
                        {text(r.opportunityName)}
                      </OpenLink>
                    ) : (
                      text(r.opportunityName)
                    )}{" "}
                    · {text(r.customerName)}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" disabled={busy === text(r.id)} data-guide="crm.followup.done" aria-label={`${t("CRM.Done")}: ${text(r.action)}`} onClick={() => void done(r)}>
                    <NamedIcon name="check" className="size-4" />
                    {t("CRM.Done")}
                  </Button>
                  <Button type="button" variant="outline" size="sm" aria-label={`${t("Edit")}: ${text(r.action)}`} onClick={() => setEdit(r)}>
                    {t("Edit")}
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {edit ? (
        <CrmFormDialog
          title="CRM.editAction"
          description={`${text(edit.opportunityNo)} · ${text(edit.opportunityName)}`}
          initial={edit}
          fields={fields}
          fitVisibleViewport
          onClose={() => setEdit(null)}
          onReload={() => {
            setEdit(null);
            state.refresh();
          }}
          onSave={async (v) => {
            await crmRequest(`/api/v1/crm/opportunities/${edit.opportunityId}/followups/${edit.id}`, "PUT", v);
            state.refresh();
            onChanged();
          }}
        />
      ) : null}
    </Section>
  );
}

/* ------------------------------------------------------------------ contacts */

/** The number a phone dials: the field's first number, digits and a leading plus only ("02-123 4567 ต่อ 12" → 021234567). */
const dialable = (phone: string) => (phone.split(/[,;/]|ext|ต่อ/i)[0] ?? "").replace(/(?!^\+)\D/g, "");

/** Phone and email as links that call and write, one under the other; a dash when the person has neither. */
function Reach({ contact }: { contact: CrmRecord }) {
  const phone = text(contact.phone).trim(),
    email = text(contact.email).trim();
  if (!phone && !email) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="grid gap-0.5">
      {phone ? (
        <a className="w-fit text-primary hover:underline" href={`tel:${dialable(phone)}`}>
          {phone}
        </a>
      ) : null}
      {email ? (
        <a className="w-fit break-all text-primary hover:underline" href={`mailto:${email}`}>
          {email}
        </a>
      ) : null}
    </span>
  );
}

/** The contact form; this side keeps the call. A new contact names its customer (preselected from a customer's page). */
function ContactEditor({ bootstrap, contact, onClose, onSaved }: { bootstrap: BootstrapData; contact: CrmRecord; onClose: () => void; onSaved: () => void }) {
  return (
    <ContactDialog
      bootstrap={bootstrap}
      initial={{ ...contact, nameEn: contact.nameEn || (!contact.nameTh && !contact.nameJa ? contact.name : "") }}
      onClose={onClose}
      onReload={() => {
        onClose();
        onSaved();
      }}
      onSave={async (v) => {
        await crmRequest(`/api/v1/sales/customers/${v.customerId}/contacts${contact.id ? `/${contact.id}` : ""}`, contact.id ? "PUT" : "POST", { ...v, siteId: v.siteId || undefined });
        onSaved();
      }}
    />
  );
}

/**
 * Contacts as a table: the person (position and department under the name, Main contact marked), the company and site,
 * phone and email that call and write, the role, and delete for those who keep customer records (the name opens the
 * edit form for them). In the directory the company opens that customer's Contacts tab; inside a customer only the site
 * is shown. On a phone the company and the phone / email fold under the name, so the table keeps two columns.
 */
function ContactTable({
  bootstrap,
  list,
  paging,
  empty,
  openCustomer,
  onRemoved,
  guide,
}: {
  bootstrap: BootstrapData;
  list: ReturnType<typeof useCrmData<CrmPage>>;
  paging: Paging | null;
  empty: ReactNode;
  /** The directory: the company is a link to its customer page, on the Contacts tab. */
  openCustomer?: (id: number) => void;
  /** After a delete, with the rows the page held, so the page can step back when it emptied. */
  onRemoved: (rowsOnPage: number) => void;
  guide?: string;
}) {
  const t = useT(),
    states = useTableStates(),
    codeLabel = useCodeLabel();
  const [edit, setEdit] = useState<CrmRecord | null>(null),
    [remove, setRemove] = useState<CrmRecord | null>(null);
  const writable = bootstrap.permissions.includes("crm.contact.write"),
    rows = list.shown?.items ?? [];
  const company = (r: CrmRecord) =>
    openCustomer ? (
      <span className="grid gap-0.5">
        <OpenLink className="w-fit max-w-full wrap-anywhere" title={t("CRM.openCustomerContacts")} onOpen={() => openCustomer(Number(r.customerId))}>
          {text(r.customerName) || "—"}
        </OpenLink>
        {r.siteName ? <span className="text-xs text-muted-foreground">{text(r.siteName)}</span> : null}
      </span>
    ) : (
      text(r.siteName) || "—"
    );
  const columns: Column<CrmRecord>[] = [
    {
      key: "name",
      label: t("CRM.recordName"),
      className: "min-w-40 whitespace-normal align-top",
      render: (r) => (
        <span className="grid gap-1">
          <span className="flex flex-wrap items-center gap-1.5">
            {writable ? (
              <OpenLink className="max-w-full wrap-anywhere" onOpen={() => setEdit(r)}>
                {text(r.name) || "—"}
              </OpenLink>
            ) : (
              <span className="font-medium wrap-anywhere text-foreground">{text(r.name) || "—"}</span>
            )}
            {r.isPrimary === true ? <StatusBadge code="Active" label={t("CRM.isPrimary")} /> : null}
          </span>
          {r.position || r.department ? <span className="text-xs text-muted-foreground">{[text(r.position), text(r.department)].filter(Boolean).join(" · ")}</span> : null}
          <span className="grid gap-1 text-sm min-[720px]:hidden">
            {openCustomer ? company(r) : r.siteName ? <span className="text-xs text-muted-foreground">{text(r.siteName)}</span> : null}
            <Reach contact={r} />
          </span>
        </span>
      ),
    },
    { key: "company", label: t(openCustomer ? "CRM.companyAndSite" : "CRM.siteId"), className: "whitespace-normal align-top max-[720px]:hidden", render: company },
    { key: "reach", label: t("CRM.reach"), className: "whitespace-normal align-top max-[720px]:hidden", render: (r) => <Reach contact={r} /> },
    {
      key: "role",
      label: t("CRM.contactRole"),
      className: "align-top max-[980px]:hidden",
      render: (r) => (r.contactRole ? <StatusBadge code={text(r.contactRole)} label={codeLabel(text(r.contactRole))} /> : "—"),
    },
    ...(writable
      ? [
          {
            key: "actions",
            label: t("Actions"),
            className: "w-12 align-top",
            render: (r: CrmRecord) => (
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`${t("CRM.remove")} ${text(r.name)}`} title={t("CRM.remove")} onClick={() => setRemove(r)}>
                <NamedIcon name="trash-2" className="size-4" />
              </Button>
            ),
          },
        ]
      : []),
  ];
  return (
    <>
      <RecordTable
        label={t("CRM.contacts")}
        columns={columns}
        rows={rows}
        rowKey={(r) => text(r.id)}
        loading={list.loading}
        failed={list.error}
        onRetry={list.refresh}
        states={states}
        paging={paging}
        empty={empty}
        guide={guide}
      />
      {remove ? (
        <RemoveDialog
          title="CRM.removeContact"
          fitVisibleViewport
          name={text(remove.name)}
          hint="CRM.removeContactHint"
          blocked={remove.isPrimary === true ? "CRM.primary_contact_protected" : undefined}
          onClose={() => setRemove(null)}
          onRemove={async () => {
            await apiRequest(`/api/v1/sales/customers/${remove.customerId}/contacts/${remove.id}?${new URLSearchParams({ rowVersion: text(remove.rowVersion) })}`, { method: "DELETE" });
            onRemoved(rows.length);
          }}
        />
      ) : null}
      {edit ? <ContactEditor bootstrap={bootstrap} contact={edit} onClose={() => setEdit(null)} onSaved={list.refresh} /> : null}
    </>
  );
}

/** A customer's own contacts (Customer 360's Contacts tab): search within them, and add one with the customer chosen. */
export function ContactsPanel({ bootstrap, customerId }: { bootstrap: BootstrapData; customerId: number }) {
  const t = useT();
  const [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [perPage, setPerPage] = useState(10),
    [add, setAdd] = useState(false);
  const term = useDebounced(search.trim(), 250);
  const list = useCrmData<CrmPage>(`/api/v1/crm/contacts?${params({ search: term, page: String(page), pageSize: String(perPage), customerId: String(customerId) })}`),
    writable = bootstrap.permissions.includes("crm.contact.write");
  const shown = list.shown;
  const newContact = () => setAdd(true);
  return (
    <>
      <TomasUi>
        <div className="grid gap-3">
          <Toolbar>
            <SearchInput
              className="w-72 max-w-full"
              value={search}
              placeholder={t("CRM.searchContacts")}
              aria-label={t("CRM.searchContacts")}
              onValueChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
            />
            <span className="flex-1" />
            {writable ? (
              <Button type="button" data-guide="crm.contact.add" onClick={newContact}>
                <NamedIcon name="plus" className="size-4" />
                {t("CRM.newContact")}
              </Button>
            ) : null}
          </Toolbar>
          <Section title={`${shown?.total ?? 0} ${t("CRM.contacts")}`} flush>
            <ContactTable
              bootstrap={bootstrap}
              list={list}
              paging={
                shown
                  ? {
                      page,
                      perPage,
                      total: shown.total,
                      onPage: setPage,
                      onPerPage: (n) => {
                        setPerPage(n);
                        setPage(1);
                      },
                    }
                  : null
              }
              onRemoved={(left) => {
                setPage((p) => (left === 1 ? Math.max(1, p - 1) : p));
                list.refresh();
              }}
              empty={
                term ? (
                  <EmptyBlock
                    title={t("CRM.empty")}
                    hint={t("CRM.emptyHintSearch")}
                    action={
                      <Button type="button" variant="outline" size="sm" onClick={() => setSearch("")}>
                        {t("CRM.clearSearch")}
                      </Button>
                    }
                  />
                ) : (
                  <EmptyBlock
                    icon="users"
                    title={t("CRM.noContacts")}
                    hint={t(writable ? "CRM.noContactsHint" : "CRM.noRecordsHint")}
                    action={
                      writable ? (
                        <Button type="button" size="sm" onClick={newContact}>
                          {t("CRM.newContact")}
                        </Button>
                      ) : null
                    }
                  />
                )
              }
            />
          </Section>
        </div>
      </TomasUi>
      {add ? <ContactEditor bootstrap={bootstrap} contact={{ customerId }} onClose={() => setAdd(false)} onSaved={list.refresh} /> : null}
    </>
  );
}

/* ------------------------------------------------------------------ customers */

/* A customer from Pegasus ERP keeps the ERP name, address and open/closed state (migration 099); the server keeps them as well. */
function customerFields(record: CrmRecord, bootstrap: BootstrapData): FieldSpec[] {
  const erp = Boolean(record.erpCustomerCode);
  return [
    { key: "nameTh", disabled: erp },
    { key: "nameEn", disabled: erp },
    { key: "nameJa" },
    { key: "shortName", hint: "CRM.shortNameHint" },
    { key: "industry" },
    { key: "country" },
    { key: "website", type: "url" },
    { key: "accountOwnerId", searchable: true, placeholder: "CRM.searchPerson", options: teamOptions(bootstrap) },
    { key: "site", wide: true, disabled: erp },
    { key: "isActive", type: "checkbox", disabled: erp },
  ];
}
const erpIntro = (record: CrmRecord) => (record.erpCustomerCode ? { lines: ["ErpMaster.lockedHint"] } : undefined);
function CustomerEditor({
  customer,
  bootstrap,
  onClose,
  onSaved,
  onReload,
}: {
  customer: CrmRecord;
  bootstrap: BootstrapData;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onReload: () => void;
}) {
  return (
    <CrmFormDialog
      title="CRM.editCustomer"
      fitVisibleViewport
      description={`${text(customer.code)} · ${text(customer.name)}`}
      size="lg"
      initial={{ ...customer, nameEn: customer.nameEn || (!customer.nameTh && !customer.nameJa ? customer.name : "") }}
      intro={erpIntro(customer)}
      fields={customerFields(customer, bootstrap)}
      onClose={onClose}
      onReload={onReload}
      onSave={async (v) => {
        await crmRequest(`/api/v1/crm/customers/${customer.id}`, "PUT", v);
        await onSaved();
      }}
    />
  );
}

/** The companies of the directory: code, name (opens Customer 360), ERP code, and edit / delete for those who keep them. */
function CompanyTable({
  bootstrap,
  refreshBootstrap,
  list,
  paging,
  empty,
  open,
  onRemoved,
}: {
  bootstrap: BootstrapData;
  refreshBootstrap?: () => Promise<void>;
  list: ReturnType<typeof useCrmData<CrmPage>>;
  paging: Paging | null;
  empty: ReactNode;
  open: (id: number) => void;
  onRemoved: (rowsOnPage: number) => void;
}) {
  const t = useT(),
    states = useTableStates();
  const [edit, setEdit] = useState<CrmRecord | null>(null),
    [remove, setRemove] = useState<CrmRecord | null>(null);
  const writable = bootstrap.permissions.includes("crm.contact.write"),
    rows = list.shown?.items ?? [];
  const columns: Column<CrmRecord>[] = [
    { key: "code", label: t("CRM.code"), className: "font-mono text-xs max-[460px]:hidden", render: (r) => text(r.code) },
    {
      key: "name",
      label: t("CRM.recordName"),
      /* A <button> sizes to its text, so the link is held to the cell (max-w-full) or a long name runs under the row's
         buttons. Desktop keeps one line with an ellipsis and the full name as its tooltip; a phone wraps the name instead,
         and below 460 px the code moves under it so the name keeps the width (Tailwind's max-[460px] is width < 460 px,
         min-[460px] is width >= 460 px: one or the other shows). */
      className: "max-w-0 w-[34%] max-[720px]:w-auto max-[720px]:max-w-none max-[720px]:whitespace-normal",
      render: (r) => (
        <>
          <OpenLink className="block max-w-full truncate max-[720px]:whitespace-normal max-[720px]:wrap-anywhere" title={text(r.name)} onOpen={() => open(Number(r.id))}>
            {text(r.name) || "—"}
          </OpenLink>
          <span className="block font-mono text-xs text-muted-foreground min-[460px]:hidden">{text(r.code)}</span>
        </>
      ),
    },
    // On a phone the ERP code gives way so code, name and the row's buttons fit without a side scroll.
    { key: "erp", label: t("CRM.erpCustomerCode"), className: "font-mono text-xs max-[460px]:hidden", render: (r) => text(r.erpCustomerCode) || "—" },
    { key: "industry", label: t("CRM.industry"), className: "max-[720px]:hidden", render: (r) => text(r.industry) || "—" },
    { key: "site", label: t("CRM.site"), className: "max-[720px]:hidden", render: (r) => text(r.site) || "—" },
    { key: "owner", label: t("CRM.accountOwnerName"), className: "max-[720px]:hidden", render: (r) => text(r.accountOwnerName) || "—" },
    ...(writable
      ? [
          {
            key: "actions",
            label: t("Actions"),
            className: "w-24",
            render: (r: CrmRecord) => (
              <div className="flex gap-1">
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`${t("Edit")} ${text(r.name)}`} title={t("Edit")} onClick={() => setEdit(r)}>
                  <NamedIcon name="pencil" className="size-4" />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`${t("CRM.remove")} ${text(r.name)}`} title={t("CRM.remove")} onClick={() => setRemove(r)}>
                  <NamedIcon name="trash-2" className="size-4" />
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];
  return (
    <>
      <RecordTable
        label={t("CRM.companies")}
        columns={columns}
        rows={rows}
        rowKey={(r) => text(r.id)}
        loading={list.loading}
        failed={list.error}
        onRetry={list.refresh}
        states={states}
        paging={paging}
        empty={empty}
      />
      {remove ? (
        <RemoveDialog
          title="CRM.removeCustomer"
          fitVisibleViewport
          name={text(remove.name)}
          hint="CRM.removeCustomerHint"
          onClose={() => setRemove(null)}
          onRemove={async () => {
            await apiRequest(`/api/v1/crm/customers/${remove.id}?${new URLSearchParams({ rowVersion: text(remove.rowVersion) })}`, { method: "DELETE" });
            onRemoved(rows.length);
            await refreshBootstrap?.();
          }}
        />
      ) : null}
      {edit ? (
        <CustomerEditor
          customer={edit}
          bootstrap={bootstrap}
          onClose={() => setEdit(null)}
          onReload={() => {
            setEdit(null);
            list.refresh();
          }}
          onSaved={async () => {
            await refreshBootstrap?.();
            list.refresh();
          }}
        />
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ customers & contacts */

export type DirectoryShow = "companies" | "contacts";
const DIRECTORY_SHOWS: readonly string[] = ["companies", "contacts"];
const FIRST_PAGES: Record<DirectoryShow, number> = { companies: 1, contacts: 1 };
export type DirectoryState = ReturnType<typeof useDirectoryState>;

/**
 * The directory's search, the results on show and each list's page. The screen (CrmPages) holds them, so Back from a
 * customer returns to the same words, results and page. `start` is the results a view opens on: Contacts for an old
 * "#/crm-contacts" link, Companies otherwise; null keeps them off the screen's link on the CRM views with no directory.
 */
export function useDirectoryState(start: DirectoryShow | null) {
  const [search, setSearchValue] = useState(""),
    [show, setShowValue] = useState<DirectoryShow>(start ?? "companies"),
    [pages, setPages] = useState(FIRST_PAGES),
    [perPage, setPerPageValue] = useState(10);
  const setSearch = useCallback((value: string) => {
    setSearchValue(value);
    setPages(FIRST_PAGES);
  }, []);
  const setShow = useCallback((value: string) => setShowValue(value === "contacts" ? "contacts" : "companies"), []);
  // Both are on the screen's link: a copied link opens the same words and results. A free-text search is not remembered.
  useLinkedControl(start ? "q" : null, search, setSearch);
  useLinkedControl(start ? "show" : null, show, setShow, { empty: start ?? "companies", valid: (value) => DIRECTORY_SHOWS.includes(value) });
  return {
    search,
    setSearch,
    show,
    setShow,
    pages,
    perPage,
    setPage: (list: DirectoryShow, page: number | ((current: number) => number)) => setPages((current) => ({ ...current, [list]: typeof page === "function" ? page(current[list]) : page })),
    setPerPage: (value: number) => {
      setPerPageValue(value);
      setPages(FIRST_PAGES);
    },
  };
}

/**
 * Customers & Contacts in one place: one search box finds companies by name or code and people by name, phone or email.
 * Both server lists answer the same words; the switch shows how many each found, so a person is never behind a guess,
 * and a search that finds nothing on one side points at the other. A company opens Customer 360; a person's company opens
 * it on the Contacts tab.
 */
export function CustomerDirectory({
  bootstrap,
  refreshBootstrap,
  state,
  openCustomer,
}: {
  bootstrap: BootstrapData;
  refreshBootstrap?: () => Promise<void>;
  state: DirectoryState;
  openCustomer: (id: number, tab?: string) => void;
}) {
  const t = useT(),
    searchId = useId();
  const [adding, setAdding] = useState<"customer" | "contact" | null>(null);
  const term = useDebounced(state.search.trim(), 250);
  const query = (list: DirectoryShow) => params({ search: term, page: String(state.pages[list]), pageSize: String(state.perPage) });
  // Both lists read the same words, a page each, so the counts on the switch are the server's totals for that search.
  const companies = useCrmData<CrmPage>(`/api/v1/crm/customers?${query("companies")}`),
    contacts = useCrmData<CrmPage>(`/api/v1/crm/contacts?${query("contacts")}`);
  const lists: Record<DirectoryShow, typeof companies> = { companies, contacts };
  // Contacts are kept with crm.contact.write. A new customer is saved by the company register's form (CustomerModal,
  // POST /api/v1/master/customers), which the API allows with master.write only: the button follows that right, so
  // nobody is offered a save the server refuses.
  const writable = bootstrap.permissions.includes("crm.contact.write"),
    addsCustomers = bootstrap.permissions.includes("master.write");
  const paging = (list: DirectoryShow) => {
    const shown = lists[list].shown;
    return shown ? { page: state.pages[list], perPage: state.perPage, total: shown.total, onPage: (page: number) => state.setPage(list, page), onPerPage: state.setPerPage } : null;
  };
  const removed = (list: DirectoryShow) => (left: number) => {
    state.setPage(list, (page) => (left === 1 ? Math.max(1, page - 1) : page));
    lists[list].refresh();
  };
  const count = (list: DirectoryShow) => {
    const total = lists[list].shown?.total;
    return total == null ? null : <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums text-muted-foreground">{total.toLocaleString("en-US")}</span>;
  };
  /* Nothing at all, nothing for these words (pointing at the other list when it found some), and a failed read (the
     table's own retry) are three different answers. */
  const empty = (list: DirectoryShow) => {
    const other: DirectoryShow = list === "companies" ? "contacts" : "companies",
      elsewhere = lists[other].shown?.total ?? 0;
    if (term)
      return (
        <EmptyBlock
          title={t("CRM.empty")}
          hint={elsewhere ? t(other === "contacts" ? "CRM.matchesInContacts" : "CRM.matchesInCompanies").replace("{n}", elsewhere.toLocaleString("en-US")) : t("CRM.emptyHintSearch")}
          action={
            elsewhere ? (
              <Button type="button" size="sm" onClick={() => state.setShow(other)}>
                {t(other === "contacts" ? "CRM.showContacts" : "CRM.showCompanies")}
              </Button>
            ) : (
              <Button type="button" variant="outline" size="sm" onClick={() => state.setSearch("")}>
                {t("CRM.clearSearch")}
              </Button>
            )
          }
        />
      );
    return list === "companies" ? (
      <EmptyBlock icon="building-2" title={t("CRM.noCustomers")} hint={t("CRM.noCustomersHint")} />
    ) : (
      <EmptyBlock
        icon="users"
        title={t("CRM.noContacts")}
        hint={t(writable ? "CRM.noContactsHint" : "CRM.noRecordsHint")}
        action={
          writable ? (
            <Button type="button" size="sm" onClick={() => setAdding("contact")}>
              {t("CRM.newContact")}
            </Button>
          ) : null
        }
      />
    );
  };
  return (
    <>
      <ErpMasterPanel
        kind="customers"
        onChanged={async () => {
          lists.companies.refresh();
          await refreshBootstrap?.();
        }}
      />
      <TomasUi>
        <div className="grid gap-3">
          <Toolbar>
            <div className="grid w-full min-w-0 gap-1 sm:w-[28rem]">
              <Label htmlFor={searchId} className="text-xs font-medium text-muted-foreground">
                {t("CRM.directorySearch")}
              </Label>
              <SearchInput id={searchId} data-guide="crm.directory.search" value={state.search} placeholder={t("CRM.directorySearchHint")} onValueChange={state.setSearch} />
            </div>
            <span className="flex-1" />
            {/* One Add button, for the list on show (sales lean 2026-11-28): a customer on Companies, a contact on Contacts.
                Each follows its own right, so nobody is offered a save the server refuses. */}
            {(state.show === "companies" && addsCustomers) || (state.show === "contacts" && writable) ? (
              <div className="flex flex-wrap items-center gap-2 self-end" data-guide="crm.directory.add">
                {state.show === "companies" ? (
                  <Button type="button" onClick={() => setAdding("customer")}>
                    <NamedIcon name="plus" className="size-4" />
                    {t("CRM.newCustomer")}
                  </Button>
                ) : (
                  <Button type="button" onClick={() => setAdding("contact")}>
                    <NamedIcon name="user-plus" className="size-4" />
                    {t("CRM.newContact")}
                  </Button>
                )}
              </div>
            ) : null}
          </Toolbar>
          <Tabs value={state.show} onValueChange={state.setShow} className="gap-3">
            <TabsList aria-label={t("CRM.directoryResults")} data-guide="crm.directory.results">
              {(["companies", "contacts"] as const).map((list) => (
                <TabsTrigger key={list} value={list} className="gap-1.5">
                  <NamedIcon name={list === "companies" ? "building-2" : "users"} className="size-4" />
                  {t(list === "companies" ? "CRM.companies" : "CRM.contacts")}
                  {count(list)}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="companies">
              <Section guide="crm.customer-list" flush>
                <CompanyTable
                  bootstrap={bootstrap}
                  refreshBootstrap={refreshBootstrap}
                  list={lists.companies}
                  paging={paging("companies")}
                  empty={empty("companies")}
                  open={(id) => openCustomer(id)}
                  onRemoved={removed("companies")}
                />
              </Section>
            </TabsContent>
            <TabsContent value="contacts">
              <Section guide="crm.contact-list" flush>
                <ContactTable
                  bootstrap={bootstrap}
                  list={lists.contacts}
                  paging={paging("contacts")}
                  empty={empty("contacts")}
                  openCustomer={(id) => openCustomer(id, "contacts")}
                  onRemoved={removed("contacts")}
                />
              </Section>
            </TabsContent>
          </Tabs>
        </div>
      </TomasUi>
      {adding === "customer" ? (
        // The company register's form is an old app Modal; on a phone it stays on the screen (VisibleFrame.tsx).
        <AppDialogFrame>
          <CustomerModal
            customer={null}
            onClose={() => setAdding(null)}
            onSaved={async () => {
              setAdding(null);
              state.setShow("companies");
              await refreshBootstrap?.();
              lists.companies.refresh();
            }}
          />
        </AppDialogFrame>
      ) : null}
      {adding === "contact" ? (
        <ContactEditor
          bootstrap={bootstrap}
          contact={{ customerId: "" }}
          onClose={() => setAdding(null)}
          onSaved={() => {
            state.setShow("contacts");
            lists.contacts.refresh();
          }}
        />
      ) : null}
    </>
  );
}

const CUSTOMER_TABS = ["overview", "contacts", "activities", "opportunities", "inquiries", "estimates", "projects", "service", "documents"];

/** Customer 360: who the customer is, then one tab per kind of record; the year narrows every tab that has a date. */
export function CustomerPage({
  id,
  bootstrap,
  refreshBootstrap,
  openOpportunity,
  openInquiry,
  openEstimate,
  openProject,
  initialTab,
}: {
  id: number;
  bootstrap: BootstrapData;
  refreshBootstrap?: () => Promise<void>;
  openOpportunity: (id: number) => void;
  openInquiry: (id: number) => void;
  openEstimate: (id: number) => void;
  openProject: (id: number) => void;
  /** The tab it opens on: Contacts when a person in the directory led here. */
  initialTab?: string;
}) {
  const t = useT(),
    { lang } = useLanguage(),
    states = useTableStates(),
    codeLabel = useCodeLabel();
  const [tab, setTab] = useState(() => (initialTab && CUSTOMER_TABS.includes(initialTab) ? initialTab : "overview")),
    [year, setYear] = useState(""),
    [oppPage, setOppPage] = useState(1),
    [oppSize, setOppSize] = useState(10),
    [editor, setEditor] = useState<string | null>(null),
    [siteEdit, setSiteEdit] = useState<CrmRecord | null>(null);
  const state = useCrmData<CustomerDetail>(`/api/v1/crm/customers/${id}${year ? `?year=${year}` : ""}`);
  // Every deal of the customer, a page at a time (CRM-05), and the open ones with a next action, soonest first.
  const opps = useCrmData<CrmPage>(`/api/v1/crm/opportunities?${params({ customerId: String(id), page: String(oppPage), pageSize: String(oppSize), year })}`);
  const followups = useCrmData<CrmPage>(`/api/v1/crm/opportunities?${params({ customerId: String(id), open: "true", sort: "due", pageSize: "20", year })}`);
  const activities = useCrmData<CrmPage>(`/api/v1/crm/activities?${params({ customerId: String(id), pageSize: "1", year })}`);
  const detail = state.shown,
    customer = detail?.customer;
  const inquiries = useLocalPage(detail?.inquiries ?? []),
    estimates = useLocalPage(detail?.estimates ?? []),
    projects = useLocalPage(detail?.projects ?? []),
    service = useLocalPage(detail?.service ?? []),
    sites = useLocalPage(detail?.sites ?? []),
    next = useLocalPage((followups.shown?.items ?? []).filter((o) => o.nextAction));
  const writable = bootstrap.permissions.includes("crm.contact.write");
  const latest = activities.shown?.items?.[0];
  const noRecords = <EmptyBlock title={t("CRM.noRecords")} hint={t("CRM.noRecordsHint")} />;
  const status = (r: CrmRecord) => (r.status ? <StatusBadge code={text(r.status)} label={codeLabel(text(r.status))} /> : "—");
  if (!customer)
    return (
      <TomasUi>
        <Section flush>{state.error ? <LoadError message={states.failed} retryLabel={states.retry} onRetry={state.refresh} /> : <LoadingRows label={states.loading} />}</Section>
      </TomasUi>
    );
  const counts: Record<string, number> = {
    opportunities: opps.shown?.total ?? 0,
    inquiries: detail?.inquiries.length ?? 0,
    estimates: detail?.estimates.length ?? 0,
    projects: detail?.projects.length ?? 0,
  };
  return (
    <>
      <TomasUi>
        <div className="grid gap-3">
          <Section>
            <div className="flex flex-wrap items-center gap-4">
              <span className="grid size-12 place-items-center rounded-md bg-primary/10 text-base font-semibold text-primary" aria-hidden="true">
                {text(customer.name).slice(0, 2).toUpperCase()}
              </span>
              <div className="grid min-w-0 flex-1 gap-0.5">
                <h2 className="truncate text-lg font-semibold text-foreground">{text(customer.name)}</h2>
                <p className="text-xs text-muted-foreground">
                  <span className="font-mono">{text(customer.code)}</span>
                  {customer.erpCustomerCode ? <span className="font-mono"> · ERP {text(customer.erpCustomerCode)}</span> : null} · {text(customer.accountOwnerName) || t("CRM.noAccountOwner")} ·{" "}
                  {text(customer.site) || "—"}
                </p>
              </div>
              <Label className="flex items-center gap-2 text-xs text-muted-foreground">
                {t("CRM.year")}
                <Input
                  type="number"
                  min={2000}
                  max={2200}
                  className="w-28"
                  value={year}
                  placeholder={t("CRM.allYears")}
                  onChange={(e) => {
                    setYear(e.target.value);
                    setOppPage(1);
                  }}
                />
              </Label>
              {writable ? (
                <Button type="button" variant="outline" onClick={() => setEditor("customer")}>
                  <NamedIcon name="pencil" className="size-4" />
                  {t("CRM.editCustomer")}
                </Button>
              ) : null}
            </div>
            {year ? <p className="mt-2 text-xs text-muted-foreground">{t("CRM.yearScope").replace("{year}", year)}</p> : null}
          </Section>
          <Tabs value={tab} onValueChange={setTab}>
            <div className="overflow-x-auto">
              <TabsList>
                {CUSTOMER_TABS.map((k) => (
                  <TabsTrigger key={k} value={k} data-tab={k}>
                    {t(`CRM.${k}`)}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
          </Tabs>
          {tab === "overview" ? (
            <>
              <SummaryBar
                label={t("CRM.overview")}
                cells={["opportunities", "inquiries", "estimates", "projects"].map((k) => ({ key: k, label: t(`CRM.${k}`), value: counts[k] ?? 0, tone: null, pressed: false }))}
                onPick={(key) => setTab(key)}
              />
              <Section title={t("CRM.lastActivity")}>
                {latest ? (
                  <p className="text-sm">
                    {text(latest.summary)} <span className="text-xs text-muted-foreground">· {formatMoment(latest.occurredAt, lang)}</span>
                  </p>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("CRM.noActivitiesYet")}</p>
                )}
              </Section>
              <Section title={t("CRM.followups")} subtitle={followups.shown && followups.shown.total > followups.shown.items.length ? t("CRM.followupsFirst") : undefined} flush>
                <RecordTable
                  label={t("CRM.followups")}
                  columns={[
                    { key: "name", label: t("CRM.recordName"), render: (r) => <OpenLink onOpen={() => openOpportunity(Number(r.id))}>{text(r.name)}</OpenLink> },
                    { key: "next", label: t("CRM.nextAction"), render: (r) => text(r.nextAction) },
                    { key: "due", label: t("CRM.nextDue"), render: (r) => formatDay(r.nextDue, lang) || "—" },
                  ]}
                  rows={next.rows}
                  rowKey={(r) => text(r.id)}
                  loading={followups.loading}
                  failed={followups.error}
                  onRetry={followups.refresh}
                  states={states}
                  paging={next.paging}
                  empty={<EmptyBlock icon="check-check" title={t("CRM.noFollowups")} hint={t("CRM.noFollowupsHint")} />}
                />
              </Section>
              <Section
                title={t("CRM.sites")}
                flush
                actions={
                  writable ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSiteEdit(null);
                        setEditor("site");
                      }}
                    >
                      <NamedIcon name="plus" className="size-4" />
                      {t("CRM.newSite")}
                    </Button>
                  ) : null
                }
              >
                <RecordTable
                  label={t("CRM.sites")}
                  columns={[
                    {
                      key: "name",
                      label: t("CRM.recordName"),
                      render: (r) =>
                        writable ? (
                          <OpenLink
                            onOpen={() => {
                              setSiteEdit(r);
                              setEditor("site");
                            }}
                          >
                            {text(r.name)}
                          </OpenLink>
                        ) : (
                          text(r.name)
                        ),
                    },
                    { key: "address", label: t("CRM.address"), render: (r) => text(r.address) || "—" },
                    { key: "province", label: t("CRM.province"), className: "max-[720px]:hidden", render: (r) => text(r.province) || "—" },
                    { key: "country", label: t("CRM.country"), className: "max-[720px]:hidden", render: (r) => text(r.country) || "—" },
                  ]}
                  rows={sites.rows}
                  rowKey={(r) => text(r.id)}
                  states={states}
                  paging={sites.paging}
                  empty={<EmptyBlock icon="map-pin" title={t("CRM.noSites")} hint={t("CRM.noSitesHint")} />}
                />
              </Section>
            </>
          ) : null}
          {tab === "opportunities" ? (
            <Section flush>
              <RecordTable
                label={t("CRM.opportunities")}
                columns={[
                  { key: "name", label: t("CRM.recordName"), render: (r) => <OpenLink onOpen={() => openOpportunity(Number(r.id))}>{text(r.name)}</OpenLink> },
                  { key: "no", label: t("CRM.opportunityNo"), className: "font-mono text-xs", render: (r) => text(r.opportunityNo) },
                  { key: "stage", label: t("CRM.salesStage"), render: (r) => <StatusBadge code={text(r.stage)} label={codeLabel(text(r.stage))} /> },
                  { key: "next", label: t("CRM.nextAction"), className: "max-[720px]:hidden", render: (r) => text(r.nextAction) || t("CRM.NoNextAction") },
                ]}
                rows={opps.shown?.items ?? []}
                rowKey={(r) => text(r.id)}
                loading={opps.loading}
                failed={opps.error}
                onRetry={opps.refresh}
                states={states}
                paging={
                  opps.shown
                    ? {
                        page: oppPage,
                        perPage: oppSize,
                        total: opps.shown.total,
                        onPage: setOppPage,
                        onPerPage: (n) => {
                          setOppSize(n);
                          setOppPage(1);
                        },
                      }
                    : null
                }
                empty={<EmptyBlock icon="briefcase" title={t("CRM.noDealsCustomer")} hint={t("CRM.noDealsHint")} />}
              />
            </Section>
          ) : null}
          {tab === "inquiries" ? (
            <Section flush>
              <RecordTable
                label={t("CRM.inquiries")}
                columns={[
                  { key: "no", label: t("CRM.inquiryNo"), render: (r) => <OpenLink onOpen={() => openInquiry(Number(r.id))}>{text(r.inquiryNo)}</OpenLink> },
                  { key: "name", label: t("CRM.projectName"), render: (r) => text(r.projectName) || "—" },
                  { key: "status", label: t("CRM.status"), render: status },
                  { key: "due", label: t("CRM.dueDate"), render: (r) => formatDay(r.dueDate, lang) || "—" },
                ]}
                rows={inquiries.rows}
                rowKey={(r) => text(r.id)}
                states={states}
                paging={inquiries.paging}
                empty={noRecords}
              />
            </Section>
          ) : null}
          {tab === "estimates" ? (
            <Section flush>
              <RecordTable
                label={t("CRM.estimates")}
                columns={[
                  { key: "no", label: t("CRM.estimateNo"), render: (r) => <OpenLink onOpen={() => openEstimate(Number(r.id))}>{text(r.estimateNo)}</OpenLink> },
                  { key: "rev", label: t("CRM.revision"), render: (r) => `R${text(r.revision)}` },
                  { key: "status", label: t("CRM.status"), render: status },
                  { key: "total", label: t("CRM.total"), className: "text-right tabular-nums", render: (r) => money(r.total) },
                ]}
                rows={estimates.rows}
                rowKey={(r) => text(r.id)}
                states={states}
                paging={estimates.paging}
                empty={noRecords}
              />
            </Section>
          ) : null}
          {tab === "projects" ? (
            <Section flush>
              <RecordTable
                label={t("CRM.projects")}
                columns={[
                  { key: "no", label: t("CRM.projectNo"), render: (r) => <OpenLink onOpen={() => openProject(Number(r.id))}>{text(r.projectNo)}</OpenLink> },
                  { key: "name", label: t("CRM.recordName"), render: (r) => text(r.name) || "—" },
                  { key: "status", label: t("CRM.status"), render: status },
                  { key: "target", label: t("CRM.targetDelivery"), render: (r) => formatDay(r.targetDelivery, lang) || "—" },
                ]}
                rows={projects.rows}
                rowKey={(r) => text(r.id)}
                states={states}
                paging={projects.paging}
                empty={noRecords}
              />
            </Section>
          ) : null}
          {tab === "service" ? (
            <Section title={t("CRM.service")} subtitle={t("CRM.serviceHistory")} flush>
              <RecordTable
                label={t("CRM.service")}
                columns={[
                  {
                    key: "no",
                    label: t("CRM.reportNo"),
                    render: (r) => <OpenLink onOpen={() => (r.projectId ? openProject(Number(r.projectId)) : openInquiry(Number(r.inquiryId)))}>{text(r.reportNo)}</OpenLink>,
                  },
                  { key: "title", label: t("CRM.reportTitle"), render: (r) => text(r.title) || "—" },
                  { key: "rev", label: t("CRM.revision"), render: (r) => text(r.revision) },
                  { key: "status", label: t("CRM.status"), render: status },
                  { key: "date", label: t("CRM.reportDate"), render: (r) => formatDay(r.reportDate, lang) || "—" },
                ]}
                rows={service.rows}
                rowKey={(r) => text(r.id)}
                states={states}
                paging={service.paging}
                empty={noRecords}
              />
            </Section>
          ) : null}
        </div>
      </TomasUi>
      {tab === "contacts" ? <ContactsPanel bootstrap={bootstrap} customerId={id} /> : null}
      {tab === "activities" ? <ActivitiesPanel bootstrap={bootstrap} customerId={id} year={year} openOpportunity={openOpportunity} /> : null}
      {tab === "documents" ? (
        <TomasUi>
          <DocumentsPanel bootstrap={bootstrap} customerId={id} year={year} />
        </TomasUi>
      ) : null}
      {editor === "customer" ? (
        <CustomerEditor
          customer={customer}
          bootstrap={bootstrap}
          onClose={() => setEditor(null)}
          onReload={() => {
            setEditor(null);
            state.refresh();
          }}
          onSaved={async () => {
            await refreshBootstrap?.();
            state.refresh();
          }}
        />
      ) : null}
      {editor === "site" ? (
        <CrmFormDialog
          title={siteEdit ? "CRM.editSite" : "CRM.newSite"}
          description={text(customer.name)}
          initial={siteEdit ?? { country: customer.country }}
          fields={[
            { key: "code", required: true, maxLength: 40 },
            { key: "name", label: "CRM.siteName", required: true },
            { key: "address", wide: true },
            { key: "province" },
            { key: "country" },
            { key: "accessNote", type: "textarea", wide: true },
          ]}
          onClose={() => setEditor(null)}
          onReload={() => {
            setEditor(null);
            state.refresh();
          }}
          onSave={async (v) => {
            await crmRequest(`/api/v1/crm/customers/${id}/sites${siteEdit ? `/${siteEdit.id}` : ""}`, siteEdit ? "PUT" : "POST", v);
            state.refresh();
          }}
        />
      ) : null}
    </>
  );
}
