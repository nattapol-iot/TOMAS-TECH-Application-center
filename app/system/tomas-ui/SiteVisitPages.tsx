"use client";
/*
 * The Site Visit list, My Assignments and Site Visit Reference Data on @tomas-tc/ui (sales lean 2026-11-28; the CRM pages
 * are the reference). SiteVisitScreens loads these lazily and keeps every detail screen (the visit's three steps, the
 * engineer's on-site work and the report), which are old app parts and never render inside a kit root.
 *
 * The calls, permissions and row versions are the old screens' own; the API still decides every action. What changed is
 * the order (the status and the next step first, one action per row where the work is clear), the filters (the same names
 * on the address and remembered as before, plus the search, the flags and the page, so Back returns to the same list) and
 * the reference data's lists and forms (one search, one Add, the kit's form dialog with its unsaved-changes guard).
 */
import { Badge, Button, Checkbox, Input, Label, NamedIcon, OptionSelect, SearchInput, Switch, Tabs, TabsList, TabsTrigger } from "@tomas-tc/ui";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  deleteEngineerAvailability,
  deleteEngineerSkill,
  listSiteVisits,
  loadMyAssignments,
  respondToAssignment,
  saveChecklistTemplate,
  saveEngineerAvailability,
  saveEngineerSkill,
  saveSlaPolicy,
  saveVisitSkill,
  saveVisitType,
  type BootstrapData,
  type ChecklistItemRecord,
  type ChecklistTemplateRecord,
  type MyAssignmentRecord,
  type SiteVisitSummary,
  type VisitMasterData,
} from "../api-client";
import { useLanguage, useT } from "../i18n";
import { flagLink, numberLink, textLink, useKeepListPlace, useLinkedState, type LinkCodec } from "../screen-link";
import { crmFailure, text, type CrmRecord } from "../production/crm-records";
import { ASSIGNMENT_GROUPS, VISIT_PREPARING, assignmentGroup, visitNextStep, visitRowAction, type AssignmentGroup } from "../../../lib/sales-work-lists";
import { CrmDialog, CrmFormDialog, EntityPicker, type FieldSpec } from "./CrmForms";
import { Chips, EmptyBlock, LoadError, LoadingRows, OpenLink, RecordTable, Section, Toolbar, type Column } from "./CrmKitParts";
import { useTableStates } from "./CrmPeoplePages";
import { TONE_BADGE, type KitTone } from "./tones";
import { TomasUi } from "./TomasUi";

const BUSINESS_TIME_ZONE = process.env.NEXT_PUBLIC_BUSINESS_TIME_ZONE ?? "Asia/Bangkok";
const LOCALE: Record<string, string> = { TH: "th-TH", EN: "en-GB", JP: "ja-JP" };
export const VISIT_STATUSES = [
  "Tentative",
  "Pending Engineer Confirmation",
  "Pending Customer Confirmation",
  "Confirmed",
  "In Progress",
  "Report Pending",
  "Report Under Review",
  "Completed",
  "On Hold",
  "Reschedule Requested",
  "Cancelled",
  "Customer No-show",
  "Closed",
] as const;
const VISIT_TONE: Record<string, KitTone> = {
  Tentative: "slate",
  "Pending Engineer Confirmation": "amber",
  "Pending Customer Confirmation": "amber",
  Confirmed: "green",
  "In Progress": "blue",
  "Report Pending": "amber",
  "Report Under Review": "violet",
  Completed: "green",
  "On Hold": "slate",
  "Reschedule Requested": "amber",
  Cancelled: "red",
  "Customer No-show": "red",
  Closed: "slate",
};
const SLA_TONE: Record<string, KitTone> = { overdue: "red", missed: "red", due_soon: "amber", met: "green", on_track: "blue" };
const SLA_LABEL: Record<string, string> = { on_track: "On track", due_soon: "Due soon", overdue: "Overdue", met: "Met", missed: "Missed" };

const day = (value: string | null | undefined, lang: string) =>
  value ? new Intl.DateTimeFormat(LOCALE[lang] ?? "en-GB", { dateStyle: "medium", timeZone: BUSINESS_TIME_ZONE }).format(new Date(value)) : "";
const time = (value: string | null | undefined, lang: string) =>
  value ? new Intl.DateTimeFormat(LOCALE[lang] ?? "en-GB", { timeStyle: "short", timeZone: BUSINESS_TIME_ZONE }).format(new Date(value)) : "";
const businessDay = (value: string | Date) => new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(value));
/** The number a phone dials: the field's first number, digits and a leading plus only. */
const dialable = (phone: string) => (phone.split(/[,;/]|ext|ต่อ/i)[0] ?? "").replace(/(?!^\+)\D/g, "");
const oneOf = (values: readonly string[]): LinkCodec<string> => ({ parse: (value) => (values.includes(value) ? value : null), format: (value) => value });
const STATUS_LINK = oneOf(VISIT_STATUSES);

function Tone({ tone, children }: { tone: KitTone; children: ReactNode }) {
  return (
    <Badge variant="outline" className={TONE_BADGE[tone]}>
      {children}
    </Badge>
  );
}

/* ================================================================== Site Visit list */

export type VisitOpenTab = "assignment" | "schedule";
export type SiteVisitListPageProps = {
  bootstrap: BootstrapData;
  /** Opens a visit's page; with a tab, on that step (Assign engineer or Schedule & Confirmation). */
  onOpen: (id: number, tab?: VisitOpenTab) => void;
};

/**
 * Every visit, newest work first, with its status and the next step on the left, then who goes and when, and the report's
 * clock. The coordinator's one action for a row in preparation sits on the row: Assign engineer when nobody is on it,
 * Schedule & confirm while a confirmation is missing; everything else opens from the visit number.
 */
export function SiteVisitListPage({ bootstrap, onOpen }: SiteVisitListPageProps) {
  const t = useT(),
    { lang } = useLanguage(),
    states = useTableStates();
  const customerLink = useMemo(() => oneOf(bootstrap.customers.map((c) => c.code)), [bootstrap.customers]);
  const engineerLink = useMemo(() => oneOf(bootstrap.team.map((m) => m.name)), [bootstrap.team]);
  // The old list's filters, under the same names and remembered the same way; the rest are on the address only.
  const [search, setSearch] = useLinkedState("q", "", textLink, { remember: false });
  const [status, setStatus] = useLinkedState("status", "", STATUS_LINK);
  const [customer, setCustomer] = useLinkedState("customer", "", customerLink);
  const [engineer, setEngineer] = useLinkedState("engineer", "", engineerLink);
  const [unassigned, setUnassigned] = useLinkedState("unassigned", false, flagLink, { remember: false });
  const [late, setLate] = useLinkedState("late", false, flagLink, { remember: false });
  const [page, setPage] = useLinkedState("page", 1, numberLink, { remember: false });
  const [perPage, setPerPage] = useState(10);
  const keepPlace = useKeepListPlace();
  const change =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };
  const canSchedule = bootstrap.permissions.includes("visit.schedule");
  const filters = {
    search: search.trim() || undefined,
    status: status || undefined,
    customerId: bootstrap.customers.find((c) => c.code === customer)?.id,
    engineerId: bootstrap.team.find((m) => m.name === engineer)?.id,
  };
  const query = JSON.stringify({ filters, unassigned, late, page, perPage });
  const [result, setResult] = useState<{ query: string; items: SiteVisitSummary[]; total: number; unassigned: number; late: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setFailed(false);
      // The page, and how many visits each flag would list under the same other filters (one row each is enough).
      void Promise.all([
        listSiteVisits({ ...filters, unassigned: unassigned || undefined, reportOverdue: late || undefined, page, pageSize: perPage }),
        listSiteVisits({ ...filters, unassigned: true, reportOverdue: late || undefined, page: 1, pageSize: 1 }),
        listSiteVisits({ ...filters, unassigned: unassigned || undefined, reportOverdue: true, page: 1, pageSize: 1 }),
      ])
        .then(([found, open, overdue]) => {
          if (cancelled) return;
          if (!found.items.length && page > 1 && found.total > 0) setPage(Math.ceil(found.total / perPage));
          setResult({ query, items: found.items, total: found.total, unassigned: open.total, late: overdue.total });
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // The query string holds every input; the objects above are rebuilt from it on each render.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [query, retry]);
  const loading = !failed && result?.query !== query;
  const rows = result?.items ?? [];
  const filtered = Boolean(search || status || customer || engineer || unassigned || late);
  const clear = () => {
    setSearch("");
    setStatus("");
    setCustomer("");
    setEngineer("");
    setUnassigned(false);
    setLate(false);
    setPage(1);
  };
  const open = (id: number, tab?: VisitOpenTab) => {
    keepPlace();
    onOpen(id, tab);
  };
  const columns: Column<SiteVisitSummary>[] = [
    {
      key: "status",
      label: t("Sales.statusNext"),
      className: "max-w-0 w-[24%] whitespace-normal max-[720px]:hidden",
      render: (visit) => (
        <div className="grid min-w-0 justify-items-start gap-1">
          <Tone tone={VISIT_TONE[visit.status] ?? "slate"}>{t(visit.status)}</Tone>
          <span className="text-xs wrap-anywhere text-foreground/80">{t(`Sales.visitNext.${visitNextStep(visit)}`)}</span>
        </div>
      ),
    },
    {
      key: "visit",
      label: t("Sales.visitColumn"),
      className: "max-w-0 w-[30%] whitespace-normal max-[720px]:w-auto max-[720px]:max-w-none",
      render: (visit) => (
        <div className="grid min-w-0 gap-0.5">
          <OpenLink className="visit-number w-fit max-w-full font-mono wrap-anywhere" onOpen={() => open(visit.id)}>
            {visit.number}
          </OpenLink>
          <span className="text-sm wrap-anywhere">{visit.customerName}</span>
          <small className="text-xs wrap-anywhere text-muted-foreground">
            {visit.visitTypeName} · {visit.siteName || visit.subject}
          </small>
          <small className="font-mono text-xs text-muted-foreground">{visit.intakeNumber}</small>
          {/* On a phone the status and the schedule fold under the visit. */}
          <div className="grid justify-items-start gap-0.5 pt-1 min-[720px]:hidden">
            <Tone tone={VISIT_TONE[visit.status] ?? "slate"}>{t(visit.status)}</Tone>
            <span className="text-xs wrap-anywhere text-foreground/80">{t(`Sales.visitNext.${visitNextStep(visit)}`)}</span>
            <span className="text-xs text-muted-foreground">
              {visit.scheduledStart ? `${day(visit.scheduledStart, lang)} · ${time(visit.scheduledStart, lang)}–${time(visit.scheduledEnd, lang)}` : t("Not scheduled")}
              {" · "}
              {visit.engineerNames || t("Unassigned")}
            </span>
          </div>
        </div>
      ),
    },
    {
      key: "when",
      label: t("Sales.whenWho"),
      className: "max-w-0 w-[26%] whitespace-normal max-[720px]:hidden",
      render: (visit) => (
        <div className="grid min-w-0 gap-0.5">
          {visit.scheduledStart ? (
            <span className="text-sm">
              {day(visit.scheduledStart, lang)} · {time(visit.scheduledStart, lang)}–{time(visit.scheduledEnd, lang)}
            </span>
          ) : (
            <span className="text-sm text-muted-foreground">{t("Not scheduled")}</span>
          )}
          {visit.engineerNames ? (
            <small className="text-xs wrap-anywhere text-foreground/80">
              {visit.engineerNames} · {t("Sales.acceptedOf").replace("{n}", String(visit.acceptedCount)).replace("{of}", String(visit.assignedCount))}
            </small>
          ) : (
            <span>
              <Tone tone="red">{t("Unassigned")}</Tone>
            </span>
          )}
          {/* Only what is still missing, and only while the visit is being prepared. */}
          {(VISIT_PREPARING as readonly string[]).includes(visit.status) && (!visit.engineerConfirmed || !visit.customerConfirmed) ? (
            <small className="text-xs text-amber-800">
              {t("Sales.notConfirmed")}: {[!visit.engineerConfirmed ? t("Sales.confirmEngineer") : "", !visit.customerConfirmed ? t("Sales.confirmCustomer") : ""].filter(Boolean).join(", ")}
            </small>
          ) : null}
        </div>
      ),
    },
    {
      key: "report",
      label: t("Report SLA"),
      className: "max-[720px]:hidden",
      render: (visit) =>
        visit.reportSlaState && visit.reportSlaState !== "not_applicable" ? (
          <div className="grid justify-items-start gap-0.5">
            <Tone tone={SLA_TONE[visit.reportSlaState] ?? "slate"}>{t(SLA_LABEL[visit.reportSlaState] ?? visit.reportSlaState)}</Tone>
            {visit.reportDueAt ? <small className="text-xs text-muted-foreground">{day(visit.reportDueAt, lang)}</small> : null}
          </div>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      key: "action",
      label: t("Action"),
      className: "w-44 max-[720px]:w-auto",
      render: (visit) => {
        const action = visitRowAction(visit, canSchedule);
        return action ? (
          <Button type="button" size="sm" variant="outline" data-guide="visit.rowAction" onClick={() => open(visit.id, action)}>
            <NamedIcon name={action === "assignment" ? "user-plus" : "calendar-check"} className="size-4" />
            {/* A phone keeps the icon; the words stay for screen readers. */}
            <span className="max-[720px]:sr-only">{t(action === "assignment" ? "Assign engineer" : "Sales.scheduleConfirm")}</span>
          </Button>
        ) : (
          <Button type="button" size="sm" variant="ghost" aria-label={`${t("Sales.openVisit")}: ${visit.number}`} onClick={() => open(visit.id)}>
            <span className="max-[720px]:sr-only">{t("Sales.openVisit")}</span>
            <NamedIcon name="chevron-right" className="size-4" />
          </Button>
        );
      },
    },
  ];
  return (
    <TomasUi>
      <div className="grid gap-3">
        <div className="grid min-w-0 gap-1">
          <h1 className="text-xl font-semibold text-foreground">{t("Site Visit Requests")}</h1>
          <p className="text-sm text-muted-foreground">{t("Every requested, scheduled and completed visit, with who is going and whether the report has landed.")}</p>
        </div>
        <Toolbar guide="visit.filters">
          <SearchInput
            className="w-full sm:w-80"
            value={search}
            maxLength={200}
            placeholder={t("Search visit no., intake no., subject or customer…")}
            aria-label={t("Search visit no., intake no., subject or customer…")}
            onValueChange={change(setSearch)}
          />
          <div className="w-full sm:w-56">
            <OptionSelect
              ariaLabel={t("Status")}
              value={status || null}
              clearable
              placeholder={t("All status")}
              options={VISIT_STATUSES.map((value) => ({ value, label: t(value) }))}
              onChange={(next) => change(setStatus)(next == null ? "" : String(next))}
            />
          </div>
          <div className="w-full sm:w-52">
            <EntityPicker
              ariaLabel={t("Customer")}
              placeholder={t("All customers")}
              value={customer}
              clearable
              options={bootstrap.customers.map((c) => ({ value: c.code, label: c.name, detail: c.code }))}
              onChange={change(setCustomer)}
            />
          </div>
          <div className="w-full sm:w-52">
            <EntityPicker
              ariaLabel={t("Engineer")}
              placeholder={t("All engineers")}
              value={engineer}
              clearable
              options={bootstrap.team.map((m) => ({ value: m.name, label: m.name, detail: m.department }))}
              onChange={change(setEngineer)}
            />
          </div>
          {filtered ? (
            <Button type="button" variant="ghost" size="sm" onClick={clear}>
              {t("CRM.clearFilters")}
            </Button>
          ) : null}
        </Toolbar>
        {/* Two counts that are also filters: visits nobody is on yet, and reports past their due time. */}
        <Chips
          label={t("Sales.visitFlags")}
          guide="visit.flags"
          items={[
            { key: "unassigned", label: t("Unassigned"), value: result?.unassigned ?? 0, tone: "red" },
            { key: "late", label: t("Report overdue"), value: result?.late ?? 0, tone: "amber" },
          ]}
          active={unassigned ? "unassigned" : late ? "late" : ""}
          onPick={(key) => {
            setUnassigned(key === "unassigned");
            setLate(key === "late");
            setPage(1);
          }}
        />
        <Section title={`${result?.total ?? 0} ${t("site visits")}`} subtitle={filtered ? t("CRM.filteredResults") : undefined} guide="visit.list" flush>
          <RecordTable
            label={t("Site Visit Requests")}
            columns={columns}
            rows={rows}
            rowKey={(visit) => String(visit.id)}
            loading={loading}
            failed={failed}
            onRetry={() => setRetry((value) => value + 1)}
            states={states}
            empty={
              <EmptyBlock
                icon="calendar"
                title={t("No site visit matches the filter")}
                hint={t("A visit is created from an intake once technical review is complete.")}
                action={
                  filtered ? (
                    <Button type="button" variant="outline" size="sm" onClick={clear}>
                      {t("CRM.clearFilters")}
                    </Button>
                  ) : null
                }
              />
            }
            paging={
              result
                ? {
                    page,
                    perPage,
                    total: result.total,
                    onPage: setPage,
                    onPerPage: (n) => {
                      setPerPage(n);
                      setPage(1);
                    },
                  }
                : null
            }
          />
        </Section>
      </div>
    </TomasUi>
  );
}

/* ================================================================== My Assignments */

type Group = AssignmentGroup;
const GROUPS = ASSIGNMENT_GROUPS;
const GROUP_LINK = oneOf(GROUPS) as LinkCodec<Group | "">;
const GROUP_KEY: Record<Group, string> = {
  answer: "Waiting for your answer",
  today: "Today",
  report: "Report outstanding",
  upcoming: "Upcoming",
  other: "Everything else",
};

/**
 * The engineer's own visits (GET /api/v1/site-visits/my-assignments: the API returns only the caller's assignments). The
 * summary chips count each group and show only it; each card says where and when, who to call and when the report is due,
 * with the one next step as its button: answer the job, continue on site, or open it.
 */
export function MyAssignmentsPage({ onOpen, notify }: { onOpen: (visitId: number) => void; notify: (message: string) => void }) {
  const t = useT(),
    { lang } = useLanguage(),
    states = useTableStates();
  const [includeClosed, setIncludeClosed] = useLinkedState("closed", false, flagLink, { remember: false });
  const [group, setGroup] = useLinkedState<Group | "">("group", "", GROUP_LINK, { remember: false });
  const [rows, setRows] = useState<{ closed: boolean; items: MyAssignmentRecord[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [respond, setRespond] = useState<MyAssignmentRecord | null>(null);
  const keepPlace = useKeepListPlace();
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setFailed(false);
      void loadMyAssignments({ includeClosed })
        .then((items) => {
          if (!cancelled) setRows({ closed: includeClosed, items });
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [includeClosed, retry]);
  const loading = !failed && rows?.closed !== includeClosed;
  const [today] = useState(() => businessDay(new Date()));
  const items = rows?.items ?? [];
  const grouped = GROUPS.map((key) => ({ key, rows: items.filter((row) => assignmentGroup(row, today, businessDay) === key) }));
  const shown = grouped.filter((g) => g.rows.length && (!group || g.key === group));
  const open = (visitId: number) => {
    keepPlace();
    onOpen(visitId);
  };
  return (
    <TomasUi>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <h1 className="text-xl font-semibold text-foreground">{t("My Assignments")}</h1>
            <p className="text-sm text-muted-foreground">{t("Accept the job, check in when you arrive, and write the report before the clock runs out.")}</p>
          </div>
          <Label className="flex items-center gap-2 text-sm font-normal">
            <Switch checked={includeClosed} onCheckedChange={(checked) => setIncludeClosed(checked === true)} />
            {t("Include closed")}
          </Label>
        </div>
        <Chips
          label={t("My Assignments")}
          guide="visit.groups"
          items={grouped.map((g) => ({
            key: g.key,
            label: t(GROUP_KEY[g.key]),
            value: g.rows.length,
            tone: g.key === "answer" ? "amber" : g.key === "report" ? "red" : g.key === "today" ? "blue" : "slate",
          }))}
          active={group}
          onPick={(key) => setGroup(key as Group | "")}
        />
        {failed ? <LoadError message={states.failed} retryLabel={states.retry} onRetry={() => setRetry((value) => value + 1)} /> : null}
        {loading && !items.length ? (
          <Section flush>
            <LoadingRows label={states.loading} rows={3} />
          </Section>
        ) : !items.length && !failed ? (
          <Section flush>
            <EmptyBlock icon="calendar" title={t("Nothing assigned to you")} hint={t("Assignments appear here as soon as a coordinator places you on a visit.")} />
          </Section>
        ) : (
          shown.map((g) => (
            <Section key={g.key} title={`${t(GROUP_KEY[g.key])} · ${g.rows.length}`} flush>
              <ol className={`grid divide-y ${loading ? "opacity-60" : ""}`} aria-busy={loading || undefined}>
                {g.rows.map((row) => (
                  <AssignmentCard key={row.assignmentId} row={row} lang={lang} onRespond={() => setRespond(row)} onOpen={() => open(row.visitId)} />
                ))}
              </ol>
            </Section>
          ))
        )}
      </div>
      {respond ? (
        <CrmFormDialog
          title="Respond to assignment"
          description={`${respond.visitNumber} · ${respond.customerName}`}
          initial={{ response: "Accepted", note: "" }}
          size="sm"
          fitVisibleViewport
          fields={(value) => [
            {
              key: "response",
              label: "Response",
              required: true,
              options: ["Accepted", "Declined", "Information Requested", "New Time Proposed"].map((option) => ({ value: option, label: t(option) })),
            },
            {
              key: "note",
              label: "Note",
              type: "textarea",
              wide: true,
              maxLength: 2000,
              required: ["Declined", "Information Requested"].includes(text(value.response)),
              hint: "Required when declining or asking for information",
            },
          ]}
          onClose={() => setRespond(null)}
          onSave={async (value) => {
            await respondToAssignment(respond.visitId, respond.assignmentId, { response: text(value.response), note: text(value.note) || undefined, rowVersion: respond.assignmentRowVersion });
            notify(`${respond.visitNumber}: ${t(text(value.response))}`);
            setRetry((current) => current + 1);
          }}
        />
      ) : null}
    </TomasUi>
  );
}

function AssignmentCard({ row, lang, onRespond, onOpen }: { row: MyAssignmentRecord; lang: string; onRespond: () => void; onOpen: () => void }) {
  const t = useT();
  const onSite = Boolean(row.checkedInAt && !row.checkedOutAt);
  const late = row.reportSlaState === "overdue";
  return (
    <li className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <strong className="font-mono text-sm">{row.visitNumber}</strong>
        <Tone tone={VISIT_TONE[row.visitStatus] ?? "slate"}>{t(row.visitStatus)}</Tone>
        {row.assignmentStatus !== "Accepted" ? <Tone tone={row.assignmentStatus === "Declined" ? "red" : "amber"}>{t(row.assignmentStatus)}</Tone> : null}
        <span className="text-xs text-muted-foreground">{t(row.assignmentRole)}</span>
      </div>
      <div className="grid min-w-0 gap-0.5">
        <strong className="text-sm font-semibold wrap-anywhere text-foreground">{row.customerName}</strong>
        <span className="text-sm wrap-anywhere">{row.subject}</span>
        <span className="flex items-start gap-1.5 text-xs wrap-anywhere text-muted-foreground">
          <NamedIcon name="map-pin" className="mt-0.5 size-3.5 shrink-0" />
          {[row.siteName, row.siteAddress].filter(Boolean).join(" · ") || "—"}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <NamedIcon name="calendar" className="size-3.5 shrink-0" />
          {row.scheduledStart ? `${day(row.scheduledStart, lang)} · ${time(row.scheduledStart, lang)}–${time(row.scheduledEnd, lang)}` : t("Not scheduled")}
        </span>
        {row.reportDueAt ? (
          <span className={`flex items-center gap-1.5 text-xs ${late ? "font-medium text-red-700" : "text-muted-foreground"}`}>
            <NamedIcon name="file-text" className="size-3.5 shrink-0" />
            {t("Report due")} {day(row.reportDueAt, lang)} {time(row.reportDueAt, lang)} · {t(SLA_LABEL[row.reportSlaState] ?? row.reportSlaState)}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {row.assignmentStatus === "Proposed" ? (
          <>
            <Button type="button" data-guide="visit.respond" onClick={onRespond}>
              <NamedIcon name="check" className="size-4" />
              {t("Accept or decline")}
            </Button>
            <Button type="button" variant="outline" data-guide="visit.open" onClick={onOpen}>
              {t("Open visit")}
            </Button>
          </>
        ) : (
          <Button type="button" data-guide="visit.open" onClick={onOpen}>
            <NamedIcon name="arrow-right" className="size-4" />
            {onSite ? t("Continue on site") : t("Open visit")}
          </Button>
        )}
        {row.contactPhone ? (
          <Button asChild variant="ghost" className="h-auto min-h-9 max-w-full whitespace-normal text-left">
            <a href={`tel:${dialable(row.contactPhone)}`} aria-label={`${t("Call site")}: ${row.contactName} ${row.contactPhone}`}>
              <NamedIcon name="phone" className="size-4" />
              <span className="wrap-anywhere">
                {row.contactName ? `${row.contactName} · ` : ""}
                {row.contactPhone}
              </span>
            </a>
          </Button>
        ) : null}
      </div>
    </li>
  );
}

/* ================================================================== Site Visit Reference Data */

type RefTab = "types" | "skills" | "checklists" | "sla" | "profiles" | "availability";
const REF_TABS: RefTab[] = ["types", "skills", "checklists", "sla", "profiles", "availability"];
const REF_TAB_LINK = oneOf(REF_TABS) as LinkCodec<RefTab>;
const AVAILABILITY_KINDS = ["Leave", "Training", "Public Holiday", "Company Holiday", "Other Assignment", "Unavailable"];
const PROFICIENCIES = ["Learning", "Working", "Advanced", "Expert"];
const RESPONSE_TYPES = ["YesNo", "Text", "Number", "Measurement", "Photo", "Choice"];

export type VisitReferencePageProps = {
  bootstrap: BootstrapData;
  data: VisitMasterData | null;
  failed: boolean;
  onRetry: () => void;
  reload: () => Promise<void>;
  notify: (message: string) => void;
};

/**
 * Site Visit Reference Data in the words the team uses: visit purposes, skills, site checklists, report deadlines, the
 * engineers' skills and their time off. Each list has one search and one Add for those who keep it (visit.admin); the
 * rest read it. Time off follows the API's own rule: anyone records their own, visit.admin or visit.schedule anyone's.
 */
export function VisitReferencePage({ bootstrap, data, failed, onRetry, reload, notify }: VisitReferencePageProps) {
  const t = useT(),
    states = useTableStates();
  const [tab, setTab] = useLinkedState<RefTab>("tab", "types", REF_TAB_LINK, { remember: false });
  const [search, setSearch] = useLinkedState("q", "", textLink, { remember: false });
  const canAdmin = bootstrap.permissions.includes("visit.admin");
  const label: Record<RefTab, string> = {
    types: t("Sales.ref.types"),
    skills: t("Sales.ref.skills"),
    checklists: t("Sales.ref.checklists"),
    sla: t("Sales.ref.sla"),
    profiles: t("Sales.ref.profiles"),
    availability: t("Sales.ref.availability"),
  };
  return (
    <TomasUi>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <h1 className="text-xl font-semibold text-foreground">{t("Site Visit Reference Data")}</h1>
            <p className="text-sm text-muted-foreground">{t("Sales.ref.intro")}</p>
          </div>
          <Tone tone={canAdmin ? "green" : "slate"}>{t(canAdmin ? "You may edit" : "Read only")}</Tone>
        </div>
        <div className="overflow-x-auto">
          <Tabs
            value={tab}
            onValueChange={(value) => {
              setTab(value as RefTab);
              setSearch("");
            }}
          >
            <TabsList aria-label={t("Site Visit Reference Data")} data-guide="visitref.tabs">
              {REF_TABS.map((key) => (
                <TabsTrigger key={key} value={key} data-tab={`ref-${key}`}>
                  {label[key]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
        {failed ? <LoadError message={states.failed} retryLabel={states.retry} onRetry={onRetry} /> : null}
        {!data ? (
          failed ? null : (
            <Section flush>
              <LoadingRows label={states.loading} />
            </Section>
          )
        ) : tab === "types" ? (
          <VisitTypes data={data} canAdmin={canAdmin} search={search} setSearch={setSearch} reload={reload} notify={notify} />
        ) : tab === "skills" ? (
          <Skills data={data} canAdmin={canAdmin} search={search} setSearch={setSearch} reload={reload} notify={notify} />
        ) : tab === "checklists" ? (
          <Checklists data={data} canAdmin={canAdmin} search={search} setSearch={setSearch} reload={reload} notify={notify} />
        ) : tab === "sla" ? (
          <SlaPolicies data={data} canAdmin={canAdmin} search={search} setSearch={setSearch} reload={reload} notify={notify} />
        ) : tab === "profiles" ? (
          <EngineerSkills bootstrap={bootstrap} data={data} canAdmin={canAdmin} search={search} setSearch={setSearch} reload={reload} notify={notify} />
        ) : (
          <Availability bootstrap={bootstrap} data={data} search={search} setSearch={setSearch} reload={reload} notify={notify} />
        )}
      </div>
    </TomasUi>
  );
}

type RefListProps = { data: VisitMasterData; canAdmin: boolean; search: string; setSearch: (value: string) => void; reload: () => Promise<void>; notify: (message: string) => void };
const matches = (search: string, ...values: unknown[]) => {
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const haystack = values.map(text).join(" ").toLocaleLowerCase();
  return words.every((word) => haystack.includes(word));
};

/** The search box and the one Add button of a reference list. */
function RefToolbar({ search, setSearch, placeholder, add }: { search: string; setSearch: (value: string) => void; placeholder: string; add?: ReactNode }) {
  return (
    <Toolbar guide="visitref.toolbar">
      <SearchInput className="w-full sm:w-80" value={search} placeholder={placeholder} aria-label={placeholder} onValueChange={setSearch} />
      <span className="flex-1" />
      {add}
    </Toolbar>
  );
}
function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" data-guide="visitref.add" onClick={onClick}>
      <NamedIcon name="plus" className="size-4" />
      {label}
    </Button>
  );
}
function EditButton({ name, onClick }: { name: string; onClick: () => void }) {
  const t = useT();
  return (
    <Button type="button" variant="ghost" size="icon-sm" title={t("Edit")} aria-label={`${t("Edit")}: ${name}`} onClick={onClick}>
      <NamedIcon name="pencil" className="size-4" />
    </Button>
  );
}
const active = (on: boolean, t: (key: string) => string) => <Tone tone={on ? "green" : "slate"}>{t(on ? "Active" : "Inactive")}</Tone>;
/** A row's name in the reader's language first (English when that one is empty), the other two under it. */
function Names({ row }: { row: { nameEn: string; nameTh: string; nameJa: string } }) {
  const { lang } = useLanguage();
  const own = (lang === "TH" ? row.nameTh : lang === "JP" ? row.nameJa : row.nameEn) || row.nameEn;
  const others = [row.nameTh, row.nameEn, row.nameJa].filter((name) => name && name !== own);
  return (
    <div className="grid min-w-0 gap-0.5">
      <span className="wrap-anywhere">{own}</span>
      {others.length ? <small className="text-xs wrap-anywhere text-muted-foreground">{others.join(" · ")}</small> : null}
    </div>
  );
}
const names = (row: { nameEn: string; nameTh: string; nameJa: string }) => <Names row={row} />;
const nameFields = (): FieldSpec[] => [
  { key: "nameTh", label: "Thai name", maxLength: 200 },
  { key: "nameEn", label: "English name", required: true, maxLength: 200 },
  { key: "nameJa", label: "Japanese name", maxLength: 200 },
];

function VisitTypes({ data, canAdmin, search, setSearch, reload, notify }: RefListProps) {
  const t = useT(),
    states = useTableStates();
  const [edit, setEdit] = useState<CrmRecord | null>(null);
  const rows = data.visitTypes.filter((row) => matches(search, row.code, row.nameEn, row.nameTh, row.nameJa));
  const columns: Column<VisitMasterData["visitTypes"][number]>[] = [
    { key: "code", label: t("Code"), className: "w-28", render: (row) => <strong className="font-mono text-xs">{row.code}</strong> },
    { key: "name", label: t("Name"), className: "max-w-0 w-[34%] whitespace-normal", render: names },
    {
      key: "default",
      label: t("Sales.ref.defaults"),
      render: (row) => (
        <span className="text-sm">
          {Math.round((row.defaultDurationMinutes / 60) * 10) / 10} {t("h")} · {row.defaultEngineerCount} {t("Engineers")}
          {row.requiresManagerApproval ? (
            <>
              {" "}
              <Tone tone="amber">{t("Manager approval")}</Tone>
            </>
          ) : null}
        </span>
      ),
    },
    {
      key: "checklist",
      label: t("Checklist"),
      className: "max-[720px]:hidden",
      render: (row) => data.checklistTemplates.find((c) => c.id === row.checklistTemplateId)?.code ?? <span className="text-muted-foreground">CL_GENERAL</span>,
    },
    { key: "active", label: t("Active"), render: (row) => active(row.isActive, t) },
    ...(canAdmin
      ? [{ key: "edit", label: t("Action"), className: "w-12", render: (row: VisitMasterData["visitTypes"][number]) => <EditButton name={row.code} onClick={() => setEdit({ ...row })} /> }]
      : []),
  ];
  return (
    <>
      <RefToolbar
        search={search}
        setSearch={setSearch}
        placeholder={t("Sales.ref.searchTypes")}
        add={
          canAdmin ? (
            <AddButton
              label={t("New visit type")}
              onClick={() =>
                setEdit({
                  code: "",
                  nameEn: "",
                  nameTh: "",
                  nameJa: "",
                  description: "",
                  defaultDurationMinutes: 240,
                  defaultEngineerCount: 1,
                  requiresManagerApproval: false,
                  sortOrder: (data.visitTypes.at(-1)?.sortOrder ?? 0) + 10,
                  isActive: true,
                })
              }
            />
          ) : null
        }
      />
      <Section title={`${rows.length} ${t("visit purposes")}`} subtitle={t("A purpose carries the default duration, crew size and checklist a coordinator starts from")} guide="visitref.list" flush>
        <RecordTable
          label={t("Sales.ref.types")}
          columns={columns}
          rows={rows}
          rowKey={(row) => String(row.id)}
          states={states}
          empty={<EmptyBlock title={t("CRM.empty")} hint={t("CRM.emptyHintSearch")} />}
        />
      </Section>
      {edit ? (
        <CrmFormDialog
          title={edit.id ? "Edit visit type" : "New visit type"}
          description={text(edit.code) || undefined}
          initial={edit}
          fitVisibleViewport
          fields={[
            { key: "code", label: "Code", required: true, maxLength: 40, disabled: Boolean(edit.id), hint: "Letters, digits, underscore. Cannot be changed once used." },
            { key: "sortOrder", label: "Sort order", type: "number" },
            ...nameFields(),
            { key: "defaultDurationMinutes", label: "Default duration (minutes)", type: "number", required: true },
            { key: "defaultEngineerCount", label: "Default engineers", type: "number", required: true },
            { key: "description", label: "Description", type: "textarea", wide: true, maxLength: 1000 },
            { key: "requiresManagerApproval", label: "Requires manager approval before scheduling", type: "checkbox" },
            { key: "isActive", label: "Active", type: "checkbox" },
          ]}
          check={(value): Record<string, string> =>
            Number(value.defaultDurationMinutes) < 15 || Number(value.defaultDurationMinutes) > 10080 ? { defaultDurationMinutes: "Sales.ref.durationRange" } : {}
          }
          onClose={() => setEdit(null)}
          onSave={async (value) => {
            await saveVisitType({
              code: text(value.code).trim(),
              nameEn: text(value.nameEn).trim(),
              nameTh: text(value.nameTh),
              nameJa: text(value.nameJa),
              description: text(value.description),
              defaultDurationMinutes: Number(value.defaultDurationMinutes),
              defaultEngineerCount: Number(value.defaultEngineerCount),
              requiresManagerApproval: value.requiresManagerApproval === true,
              sortOrder: Number(value.sortOrder) || 0,
              isActive: value.isActive !== false,
            });
            notify(`${text(value.code)} ${t("saved")}`);
            await reload();
          }}
        />
      ) : null}
    </>
  );
}

function Skills({ data, canAdmin, search, setSearch, reload, notify }: RefListProps) {
  const t = useT(),
    states = useTableStates();
  const [edit, setEdit] = useState<CrmRecord | null>(null);
  const rows = data.skills.filter((row) => matches(search, row.code, row.nameEn, row.nameTh, row.nameJa, row.discipline));
  const columns: Column<VisitMasterData["skills"][number]>[] = [
    { key: "code", label: t("Code"), className: "w-28", render: (row) => <strong className="font-mono text-xs">{row.code}</strong> },
    { key: "name", label: t("Name"), className: "max-w-0 w-[36%] whitespace-normal", render: names },
    { key: "discipline", label: t("Discipline"), className: "max-[720px]:hidden", render: (row) => row.discipline },
    { key: "engineers", label: t("Engineers holding it"), render: (row) => (row.engineerCount === 0 ? <Tone tone="red">0</Tone> : row.engineerCount) },
    { key: "active", label: t("Active"), render: (row) => active(row.isActive, t) },
    ...(canAdmin
      ? [{ key: "edit", label: t("Action"), className: "w-12", render: (row: VisitMasterData["skills"][number]) => <EditButton name={row.code} onClick={() => setEdit({ ...row })} /> }]
      : []),
  ];
  return (
    <>
      <RefToolbar
        search={search}
        setSearch={setSearch}
        placeholder={t("Sales.ref.searchSkills")}
        add={
          canAdmin ? (
            <AddButton
              label={t("New skill")}
              onClick={() => setEdit({ code: "", nameEn: "", nameTh: "", nameJa: "", discipline: "General", sortOrder: (data.skills.at(-1)?.sortOrder ?? 0) + 10, isActive: true })}
            />
          ) : null
        }
      />
      <Section title={`${rows.length} ${t("skills")}`} subtitle={t("The vocabulary used for skill matching and for engineer profiles")} flush>
        <RecordTable
          label={t("Sales.ref.skills")}
          columns={columns}
          rows={rows}
          rowKey={(row) => String(row.id)}
          states={states}
          empty={<EmptyBlock title={t("CRM.empty")} hint={t("CRM.emptyHintSearch")} />}
        />
      </Section>
      {edit ? (
        <CrmFormDialog
          title={edit.id ? "Edit skill" : "New skill"}
          description={text(edit.code) || undefined}
          initial={edit}
          fitVisibleViewport
          fields={[
            { key: "code", label: "Code", required: true, maxLength: 40, disabled: Boolean(edit.id) },
            { key: "sortOrder", label: "Sort order", type: "number" },
            ...nameFields(),
            { key: "discipline", label: "Discipline", maxLength: 100 },
            { key: "isActive", label: "Active", type: "checkbox" },
          ]}
          onClose={() => setEdit(null)}
          onSave={async (value) => {
            await saveVisitSkill({
              code: text(value.code).trim(),
              nameEn: text(value.nameEn).trim(),
              nameTh: text(value.nameTh),
              nameJa: text(value.nameJa),
              discipline: text(value.discipline),
              sortOrder: Number(value.sortOrder) || 0,
              isActive: value.isActive !== false,
            });
            notify(`${text(value.code)} ${t("saved")}`);
            await reload();
          }}
        />
      ) : null}
    </>
  );
}

function Checklists({ data, canAdmin, search, setSearch, reload, notify }: RefListProps) {
  const t = useT(),
    states = useTableStates();
  const [edit, setEdit] = useState<ChecklistTemplateRecord | null>(null);
  const rows = data.checklistTemplates.filter((row) => matches(search, row.code, row.name, row.visitTypeName, ...row.items.map((item) => item.prompt)));
  const columns: Column<ChecklistTemplateRecord>[] = [
    { key: "code", label: t("Code"), className: "w-32", render: (row) => <strong className="font-mono text-xs">{row.code}</strong> },
    {
      key: "name",
      label: t("Name"),
      className: "max-w-0 w-[40%] whitespace-normal",
      render: (row) => (
        <div className="grid min-w-0 gap-0.5">
          <span className="wrap-anywhere">{row.name}</span>
          <small className="text-xs text-muted-foreground">
            {row.visitTypeName ?? t("Any (fallback)")} · {t("Version")} {row.version}
          </small>
        </div>
      ),
    },
    { key: "items", label: t("Sales.ref.items"), render: (row) => row.items.filter((item) => item.isActive !== false).length },
    { key: "active", label: t("Active"), render: (row) => active(row.isActive, t) },
    {
      key: "edit",
      label: t("Action"),
      className: "w-32",
      render: (row) => (
        <Button type="button" variant="outline" size="sm" onClick={() => setEdit(row)}>
          {t(canAdmin ? "Sales.ref.editItems" : "Sales.ref.viewItems")}
        </Button>
      ),
    },
  ];
  return (
    <>
      <RefToolbar search={search} setSearch={setSearch} placeholder={t("Sales.ref.searchChecklists")} />
      <Section title={t("Checklist templates")} subtitle={t("Answered items are deactivated rather than deleted, so a finished visit keeps the question it answered")} flush>
        <RecordTable
          label={t("Sales.ref.checklists")}
          columns={columns}
          rows={rows}
          rowKey={(row) => String(row.id)}
          states={states}
          empty={
            search ? (
              <EmptyBlock title={t("CRM.empty")} hint={t("CRM.emptyHintSearch")} />
            ) : (
              <EmptyBlock icon="list-checks" title={t("No template")} hint={t("Run the master seed, or create a template.")} />
            )
          }
        />
      </Section>
      {edit ? (
        <ChecklistDialog
          template={edit}
          canAdmin={canAdmin}
          onClose={() => setEdit(null)}
          onSaved={async () => {
            notify(`${edit.code} ${t("saved")}`);
            await reload();
          }}
        />
      ) : null}
    </>
  );
}

/** A checklist's questions, one row each; read-only without visit.admin. Saving sends the whole list in its new order. */
function ChecklistDialog({ template, canAdmin, onClose, onSaved }: { template: ChecklistTemplateRecord; canAdmin: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const t = useT();
  const [items, setItems] = useState<ChecklistItemRecord[]>(() => template.items);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ReturnType<typeof crmFailure> | null>(null);
  const dirty = JSON.stringify(items) !== JSON.stringify(template.items);
  const update = (index: number, patch: Partial<ChecklistItemRecord>) => setItems((list) => list.map((row, position) => (position === index ? { ...row, ...patch } : row)));
  const save = async () => {
    if (!canAdmin) return onClose();
    if (items.some((item) => !item.prompt.trim())) {
      setFailure({ key: "Sales.ref.promptRequired" });
      return;
    }
    setBusy(true);
    setFailure(null);
    try {
      await saveChecklistTemplate({
        code: template.code,
        name: template.name,
        visitTypeId: template.visitTypeId,
        description: template.description,
        isActive: template.isActive,
        items: items.map((item, index) => ({
          sortOrder: (index + 1) * 10,
          section: item.section,
          prompt: item.prompt.trim(),
          responseType: item.responseType,
          unit: item.unit,
          isRequired: item.isRequired,
          guidance: item.guidance,
        })),
      });
      await onSaved();
      onClose();
    } catch (error) {
      setFailure(crmFailure(error));
      setBusy(false);
    }
  };
  return (
    <CrmDialog
      title={`${template.code} · ${template.name}`}
      description={t("Answered items are deactivated rather than deleted, so a finished visit keeps the question it answered")}
      size="xl"
      dirty={dirty}
      busy={busy}
      failure={failure}
      onClose={onClose}
      onSubmit={() => void save()}
      submitLabel="Save template"
      readOnly={!canAdmin}
      fitVisibleViewport
      formId={`checklist-${template.id}`}
    >
      <div className="grid gap-3">
        {items.map((item, index) => (
          <fieldset key={`${item.id}-${index}`} className="grid gap-2 rounded-md border p-3 sm:grid-cols-[3rem_minmax(0,1fr)_minmax(0,2fr)]" disabled={!canAdmin}>
            <legend className="sr-only">{`${t("Sales.ref.item")} ${index + 1}`}</legend>
            <span className="text-sm font-semibold tabular-nums text-muted-foreground">{index + 1}</span>
            <Label className="grid gap-1 text-xs text-muted-foreground">
              {t("Section")}
              <Input value={item.section} maxLength={200} onChange={(event) => update(index, { section: event.target.value })} />
            </Label>
            <Label className="grid gap-1 text-xs text-muted-foreground">
              {t("Prompt")}
              <Input value={item.prompt} maxLength={500} aria-invalid={!item.prompt.trim() || undefined} onChange={(event) => update(index, { prompt: event.target.value })} />
            </Label>
            <span className="max-sm:hidden" />
            <div className="grid grid-cols-2 gap-2 sm:col-span-2 sm:grid-cols-[minmax(0,1fr)_7rem_auto_auto]">
              <Label className="grid gap-1 text-xs text-muted-foreground">
                {t("Type")}
                <OptionSelect
                  ariaLabel={t("Type")}
                  value={item.responseType}
                  disabled={!canAdmin}
                  options={RESPONSE_TYPES.map((value) => ({ value, label: t(value) }))}
                  onChange={(next) => update(index, { responseType: String(next ?? "Text") })}
                />
              </Label>
              <Label className="grid gap-1 text-xs text-muted-foreground">
                {t("Unit")}
                <Input value={item.unit} maxLength={40} onChange={(event) => update(index, { unit: event.target.value })} />
              </Label>
              <Label className="flex items-center gap-2 self-end pb-2 text-sm font-normal">
                <Checkbox checked={item.isRequired} disabled={!canAdmin} onCheckedChange={(checked) => update(index, { isRequired: checked === true })} />
                {t("Required")}
              </Label>
              {canAdmin ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="self-end"
                  aria-label={`${t("Remove")} ${index + 1}`}
                  onClick={() => setItems((list) => list.filter((_, position) => position !== index))}
                >
                  <NamedIcon name="trash-2" className="size-4" />
                </Button>
              ) : null}
              <Label className="col-span-2 grid gap-1 text-xs text-muted-foreground sm:col-span-4">
                {t("Guidance")}
                <Input value={item.guidance} maxLength={1000} onChange={(event) => update(index, { guidance: event.target.value })} />
              </Label>
            </div>
          </fieldset>
        ))}
        {canAdmin ? (
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            onClick={() =>
              setItems((list) => [
                ...list,
                { id: 0, sortOrder: (list.length + 1) * 10, section: "General", prompt: "", responseType: "Text", unit: "", isRequired: false, guidance: "", isActive: true },
              ])
            }
          >
            <NamedIcon name="plus" className="size-4" />
            {t("Add item")}
          </Button>
        ) : null}
      </div>
    </CrmDialog>
  );
}

function SlaPolicies({ data, canAdmin, search, setSearch, reload, notify }: RefListProps) {
  const t = useT(),
    states = useTableStates();
  const [edit, setEdit] = useState<CrmRecord | null>(null);
  const rows = data.slaPolicies.filter((row) => matches(search, row.code, row.name, row.visitTypeName));
  const columns: Column<VisitMasterData["slaPolicies"][number]>[] = [
    { key: "code", label: t("Code"), className: "w-28", render: (row) => <strong className="font-mono text-xs">{row.code}</strong> },
    {
      key: "name",
      label: t("Name"),
      className: "max-w-0 w-[30%] whitespace-normal",
      render: (row) => (
        <div className="grid min-w-0 gap-0.5">
          <span className="wrap-anywhere">{row.name}</span>
          <small className="text-xs text-muted-foreground">
            {row.visitTypeName ?? t("All")}
            {row.isDefault ? ` · ${t("Default")}` : ""}
          </small>
        </div>
      ),
    },
    { key: "report", label: t("Report due (days)"), render: (row) => row.reportDueDays },
    { key: "review", label: t("Review (days)"), className: "max-[720px]:hidden", render: (row) => row.reviewResponseDays },
    { key: "lead", label: t("Lead (days)"), className: "max-[720px]:hidden", render: (row) => row.scheduleLeadDays },
    { key: "warn", label: t("Warn (hours)"), className: "max-[720px]:hidden", render: (row) => row.reportWarningHours },
    { key: "active", label: t("Active"), render: (row) => active(row.isActive, t) },
    ...(canAdmin
      ? [{ key: "edit", label: t("Action"), className: "w-12", render: (row: VisitMasterData["slaPolicies"][number]) => <EditButton name={row.code} onClick={() => setEdit({ ...row })} /> }]
      : []),
  ];
  return (
    <>
      <RefToolbar search={search} setSearch={setSearch} placeholder={t("Sales.ref.searchSla")} />
      <Section title={t("Service levels")} subtitle={t("Report due days drive the check-out clock, the 'due soon' warning and the SLA compliance figure")} flush>
        <RecordTable
          label={t("Sales.ref.sla")}
          columns={columns}
          rows={rows}
          rowKey={(row) => String(row.id)}
          states={states}
          empty={<EmptyBlock title={t("CRM.empty")} hint={t("CRM.emptyHintSearch")} />}
        />
      </Section>
      {edit ? (
        <CrmFormDialog
          title="Sales.ref.editSla"
          description={text(edit.code)}
          initial={edit}
          fitVisibleViewport
          fields={[
            { key: "name", label: "Name", required: true, wide: true, maxLength: 200 },
            { key: "reportDueDays", label: "Report due (days)", type: "number", required: true },
            { key: "reportWarningHours", label: "Warn (hours)", type: "number", required: true },
            { key: "reviewResponseDays", label: "Review (days)", type: "number", required: true },
            { key: "scheduleLeadDays", label: "Lead (days)", type: "number", required: true },
            { key: "isDefault", label: "Default", type: "checkbox" },
            { key: "isActive", label: "Active", type: "checkbox" },
          ]}
          onClose={() => setEdit(null)}
          onSave={async (value) => {
            await saveSlaPolicy({
              code: text(value.code),
              name: text(value.name).trim(),
              visitTypeId: value.visitTypeId == null ? null : Number(value.visitTypeId),
              reviewResponseDays: Number(value.reviewResponseDays),
              scheduleLeadDays: Number(value.scheduleLeadDays),
              reportDueDays: Number(value.reportDueDays),
              reportWarningHours: Number(value.reportWarningHours),
              isDefault: value.isDefault === true,
              isActive: value.isActive !== false,
            });
            notify(`${text(value.code)} ${t("saved")}`);
            await reload();
          }}
        />
      ) : null}
    </>
  );
}

function EngineerSkills({ bootstrap, data, canAdmin, search, setSearch, reload, notify }: RefListProps & { bootstrap: BootstrapData }) {
  const t = useT(),
    states = useTableStates();
  const [grant, setGrant] = useState(false);
  const [failure, setFailure] = useState("");
  const people = useMemo(() => {
    const map = new Map<number, VisitMasterData["engineerSkills"]>();
    for (const row of data.engineerSkills) map.set(row.userId, [...(map.get(row.userId) ?? []), row]);
    return [...map.entries()].map(([userId, skills]) => ({ userId, name: skills[0]!.userName, department: skills[0]!.department, skills }));
  }, [data.engineerSkills]);
  const rows = people.filter((row) => matches(search, row.name, row.department, ...row.skills.map((s) => s.skillName)));
  const remove = async (id: number) => {
    setFailure("");
    try {
      await deleteEngineerSkill(id);
      notify(t("Skill removed"));
      await reload();
    } catch (error) {
      setFailure(crmFailure(error).key);
    }
  };
  const columns: Column<(typeof people)[number]>[] = [
    {
      key: "engineer",
      label: t("Engineer"),
      className: "max-w-0 w-[30%] whitespace-normal",
      render: (row) => (
        <div className="grid min-w-0 gap-0.5">
          <strong className="text-sm font-medium wrap-anywhere">{row.name}</strong>
          <small className="text-xs text-muted-foreground">{row.department}</small>
        </div>
      ),
    },
    {
      key: "skills",
      label: t("Skills"),
      render: (row) => (
        <div className="flex flex-wrap gap-1.5">
          {row.skills.map((skill) => (
            <span key={skill.id} className="inline-flex items-center gap-1 rounded-full border bg-muted/40 px-2 py-0.5 text-xs">
              {skill.skillName} · {t(skill.proficiency)}
              {canAdmin ? (
                <button
                  type="button"
                  className="rounded-full px-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  aria-label={`${t("Remove")} ${skill.skillName}: ${row.name}`}
                  onClick={() => void remove(skill.id)}
                >
                  ×
                </button>
              ) : null}
            </span>
          ))}
        </div>
      ),
    },
  ];
  return (
    <>
      <RefToolbar search={search} setSearch={setSearch} placeholder={t("Sales.ref.searchPeople")} add={canAdmin ? <AddButton label={t("Grant a skill")} onClick={() => setGrant(true)} /> : null} />
      {failure ? (
        <div role="alert">
          <LoadError message={t(failure)} retryLabel={t("CRM.retry")} />
        </div>
      ) : null}
      <Section title={t("Engineer skill profiles")} subtitle={t("Skill match on the assignment screen reads directly from this table")} flush>
        <RecordTable
          label={t("Sales.ref.profiles")}
          columns={columns}
          rows={rows}
          rowKey={(row) => String(row.userId)}
          states={states}
          empty={
            search ? (
              <EmptyBlock title={t("CRM.empty")} hint={t("CRM.emptyHintSearch")} />
            ) : (
              <EmptyBlock icon="users" title={t("No skill profile yet")} hint={t("Until engineers have skills, every skill match reads 0%.")} />
            )
          }
        />
      </Section>
      {grant ? (
        <CrmFormDialog
          title="Grant a skill"
          initial={{ userId: "", skillId: "", proficiency: "Working" }}
          size="sm"
          fitVisibleViewport
          fields={[
            { key: "userId", label: "Engineer", required: true, searchable: true, options: bootstrap.team.map((m) => ({ value: String(m.id), label: m.name, detail: m.department })) },
            { key: "skillId", label: "Skill", required: true, options: data.skills.filter((s) => s.isActive).map((s) => ({ value: String(s.id), label: s.nameTh || s.nameEn, detail: s.code })) },
            { key: "proficiency", label: "Proficiency", required: true, options: PROFICIENCIES.map((value) => ({ value, label: t(value) })) },
          ]}
          onClose={() => setGrant(false)}
          onSave={async (value) => {
            await saveEngineerSkill({ userId: Number(value.userId), skillId: Number(value.skillId), proficiency: text(value.proficiency) });
            notify(t("Skill granted"));
            await reload();
          }}
        />
      ) : null}
    </>
  );
}

function Availability({ bootstrap, data, search, setSearch, reload, notify }: Omit<RefListProps, "canAdmin"> & { bootstrap: BootstrapData }) {
  const t = useT(),
    { lang } = useLanguage(),
    states = useTableStates();
  const [record, setRecord] = useState(false);
  const [failure, setFailure] = useState("");
  // The API's rule: anyone records and removes their own; visit.admin or visit.schedule anyone's.
  const forAnyone = bootstrap.permissions.includes("visit.admin") || bootstrap.permissions.includes("visit.schedule");
  const mayChange = (userId: number) => forAnyone || userId === bootstrap.user.id;
  const rows = data.availability.filter((row) => matches(search, row.userName, row.kind, t(row.kind), row.reason));
  const remove = async (id: number) => {
    setFailure("");
    try {
      await deleteEngineerAvailability(id);
      notify(t("Removed"));
      await reload();
    } catch (error) {
      setFailure(crmFailure(error).key);
    }
  };
  const [tomorrow] = useState(() => businessDay(new Date(Date.now() + 86_400_000)));
  const columns: Column<VisitMasterData["availability"][number]>[] = [
    { key: "engineer", label: t("Engineer"), className: "max-w-0 w-[26%] whitespace-normal", render: (row) => <span className="wrap-anywhere">{row.userName}</span> },
    {
      key: "kind",
      label: t("Kind"),
      render: (row) => (
        <div className="grid justify-items-start gap-0.5">
          <Tone tone="slate">{t(row.kind)}</Tone>
          {row.reason ? <small className="text-xs wrap-anywhere text-muted-foreground">{row.reason}</small> : null}
        </div>
      ),
    },
    {
      key: "when",
      label: t("Sales.ref.period"),
      render: (row) => (
        <span className="text-sm">
          {day(row.startsAt, lang)} {time(row.startsAt, lang)} – {day(row.endsAt, lang)} {time(row.endsAt, lang)}
        </span>
      ),
    },
    {
      key: "remove",
      label: t("Action"),
      className: "w-12",
      render: (row) =>
        mayChange(row.userId) ? (
          <Button type="button" variant="ghost" size="icon-sm" title={t("Remove")} aria-label={`${t("Remove")}: ${row.userName} ${t(row.kind)}`} onClick={() => void remove(row.id)}>
            <NamedIcon name="trash-2" className="size-4" />
          </Button>
        ) : null,
    },
  ];
  return (
    <>
      <RefToolbar search={search} setSearch={setSearch} placeholder={t("Sales.ref.searchPeople")} add={<AddButton label={t("Record unavailability")} onClick={() => setRecord(true)} />} />
      {failure ? <LoadError message={t(failure)} retryLabel={t("CRM.retry")} /> : null}
      <Section
        title={t("Recorded unavailability")}
        subtitle={`${t("From 30 days ago onwards")} · ${t("Leave, training or a holiday. The assignment check refuses a booking that overlaps one of these.")}`}
        flush
      >
        <RecordTable
          label={t("Sales.ref.availability")}
          columns={columns}
          rows={rows}
          rowKey={(row) => String(row.id)}
          states={states}
          empty={
            search ? (
              <EmptyBlock title={t("CRM.empty")} hint={t("CRM.emptyHintSearch")} />
            ) : (
              <EmptyBlock icon="calendar" title={t("Nobody has recorded time off")} hint={t("Recording leave here is what stops a booking landing on it.")} />
            )
          }
        />
      </Section>
      {record ? (
        <CrmFormDialog
          title="Record unavailability"
          initial={{ userId: String(bootstrap.user.id), kind: "Leave", startsAt: `${tomorrow}T09:00`, endsAt: `${tomorrow}T18:00`, reason: "" }}
          fitVisibleViewport
          fields={[
            {
              key: "userId",
              label: "Engineer",
              required: true,
              searchable: true,
              disabled: !forAnyone,
              options: (forAnyone ? bootstrap.team : bootstrap.team.filter((m) => m.id === bootstrap.user.id)).map((m) => ({ value: String(m.id), label: m.name, detail: m.department })),
            },
            { key: "kind", label: "Kind", required: true, options: AVAILABILITY_KINDS.map((value) => ({ value, label: t(value) })) },
            { key: "startsAt", label: "From", type: "datetime-local", required: true },
            { key: "endsAt", label: "To", type: "datetime-local", required: true },
            { key: "reason", label: "Reason", wide: true, maxLength: 300 },
          ]}
          check={(value): Record<string, string> => (text(value.endsAt) <= text(value.startsAt) ? { endsAt: "Sales.ref.endAfterStart" } : {})}
          onClose={() => setRecord(false)}
          onSave={async (value) => {
            const result = await saveEngineerAvailability({
              userId: Number(value.userId),
              kind: text(value.kind),
              reason: text(value.reason),
              startsAt: new Date(text(value.startsAt)).toISOString(),
              endsAt: new Date(text(value.endsAt)).toISOString(),
            });
            notify(result.conflictingVisits.length ? `${t("Recorded, but these visits overlap")}: ${result.conflictingVisits.join(", ")}` : t("Unavailability recorded"));
            await reload();
          }}
        />
      ) : null}
    </>
  );
}
