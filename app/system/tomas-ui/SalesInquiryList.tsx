"use client";
/*
 * The RFQ intake & estimating list on @tomas-tc/ui (sales lean 2026-11-28; the CRM pages are the reference). InquiryScreens
 * loads it lazily and keeps the role rules, the create and detail screens and the old dialogs (delete, trash / archive),
 * which sit beside this root, never inside it.
 *
 * Find and receive first: the search box and Receive RFQ lead. Each row says the customer, who owns it, its status and the
 * next step. Every count is the filter it names: the status bar counts each status under the other filters, and the
 * My work / Team work switch counts both sides, so Team work with no filter is the menu entry's number. The filters keep
 * the names the old list put in the address and remembered for each person (customer, type, owner, status, priority,
 * interest, probability); the search, the queue, the dates and the page join them, so Back from an inquiry returns to the
 * same list.
 */
import { Badge, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Input, Label, NamedIcon, Popover, PopoverContent, PopoverTrigger, SearchInput } from "@tomas-tc/ui";
import { useEffect, useMemo, useState } from "react";
import { listInquiries, type BootstrapData, type InquiryStatusCount, type InquirySummary } from "../api-client";
import { useLanguage, useT } from "../i18n";
import { choiceLink, numberLink, textLink, useKeepListPlace, useLinkedState, type LinkCodec } from "../screen-link";
import { estimateBusinessDate } from "../../../lib/estimate-ux";
import { inquiryNextAction, type InquiryNextAction, type InquiryQueueScope } from "../../../lib/inquiry-queue";
import { INQUIRY_STATUSES, inquiryStatusCell } from "../../../lib/sales-look";
import { formatDay } from "../production/crm-records";
import { EmptyBlock, OpenLink, RecordTable, Section, SummaryBar, Toolbar, type Column } from "./CrmKitParts";
import { EntityPicker } from "./CrmForms";
import { useTableStates } from "./CrmPeoplePages";
import { TONE_BADGE, type KitTone } from "./tones";
import { TomasUi } from "./TomasUi";

const PROJECT_TYPES = ["Automation", "Robot", "IoT", "Data Collection", "AMR", "WMS", "Traceability", "Electrical", "Machine", "Software", "IoT / Automation"];
const PRIORITIES = ["Urgent", "High", "Normal", "Low"];
const GRADES = ["A", "B", "C", "D"];
/* The old list's probability choices; their labels are what the address and the remembered filter hold. */
export const PROBABILITY_RANGES = [
  { label: "High · 75–100%", from: 75, to: 100 },
  { label: "Medium · 50–74%", from: 50, to: 74 },
  { label: "Early · 25–49%", from: 25, to: 49 },
  { label: "Low · 0–24%", from: 0, to: 24 },
] as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STATUS_TONE: Record<string, KitTone> = {
  New: "slate",
  Estimating: "blue",
  "Waiting Supplier Price": "amber",
  "Estimate Completed": "violet",
  "Engineering Review": "violet",
  Approved: "green",
  Cancelled: "red",
};
const PRIORITY_TONE: Record<string, KitTone> = { Urgent: "red", High: "amber", Normal: "blue", Low: "slate" };
/* The next step of a row in words: the CRM ones the deal page also says, the rest in the Sales copy. */
const NEXT_KEY: Record<InquiryNextAction, string> = {
  await_cost_approval: "CRM.awaitCostApproval",
  verify_order: "CRM.verifyOrder",
  follow_sales: "CRM.followSales",
  follow_customer: "CRM.followCustomer",
  verify_sales: "CRM.verifySales",
  project_created: "CRM.projectCreated",
  review_cancellation: "Sales.next.review_cancellation",
  restore_estimate: "Sales.next.restore_estimate",
  review_inputs: "Sales.next.review_inputs",
  complete_costs: "Sales.next.complete_costs",
  follow_supplier: "Sales.next.follow_supplier",
  submit_review: "Sales.next.submit_review",
  engineering_review: "Sales.next.engineering_review",
  handover_project: "Sales.next.handover_project",
  closed: "Sales.next.closed",
};
const oneOf = (values: readonly string[]): LinkCodec<string> => ({ parse: (text) => (values.includes(text) ? text : null), format: (value) => value });
const dayLink: LinkCodec<string> = { parse: (text) => (DAY.test(text) ? text : null), format: (value) => value };
const SCOPE_LINK = choiceLink(["mine", "team"] as const);
const STATUS_LINK = oneOf(INQUIRY_STATUSES);
const PRIORITY_LINK = oneOf(PRIORITIES);
const PROBABILITY_LINK = oneOf(PROBABILITY_RANGES.map((r) => r.label));
const GRADE_LINK = oneOf(GRADES);

export type InquiryListPageProps = {
  bootstrap: BootstrapData;
  /** The queue a person lands on (lib/inquiry-queue.ts): engineers their own work, coordinators and managers the team's. */
  defaultScope: InquiryQueueScope;
  /** The people who may own an estimate, for the owner filter of Team work. */
  owners: { id: number; name: string }[];
  canWrite: boolean;
  isAdmin: boolean;
  /** Bumped by the screen after a delete or a change in Trash / Archive, so the list reads again. */
  revision: number;
  onCreate: () => void;
  onOpen: (id: number) => void;
  onHistory: () => void;
  onDelete: (id: number) => void;
  openOpportunity?: (id: number) => void;
};

export function InquiryListPage({ bootstrap, defaultScope, owners, canWrite, isAdmin, revision, onCreate, onOpen, onHistory, onDelete, openOpportunity }: InquiryListPageProps) {
  const t = useT(),
    { lang } = useLanguage(),
    states = useTableStates();
  // A remembered customer or owner that is no longer on the list is dropped, as the old list's selects did.
  const customerLink = useMemo(() => oneOf(bootstrap.customers.map((c) => c.code)), [bootstrap.customers]);
  const ownerLink = useMemo(() => oneOf(owners.map((o) => o.name)), [owners]);
  // The old list's filters, under the same names and remembered the same way; the rest are on the address only.
  const [search, setSearch] = useLinkedState("q", "", textLink, { remember: false });
  const [scope, setScope] = useLinkedState<InquiryQueueScope>("scope", defaultScope, SCOPE_LINK, { remember: false });
  const [customer, setCustomer] = useLinkedState("customer", "", customerLink);
  const [projectType, setProjectType] = useLinkedState("type", "", textLink);
  const [owner, setOwner] = useLinkedState("owner", "", ownerLink);
  const [status, setStatus] = useLinkedState("status", "", STATUS_LINK);
  const [priority, setPriority] = useLinkedState("priority", "", PRIORITY_LINK);
  const [interest, setInterest] = useLinkedState("interest", "", GRADE_LINK);
  const [probability, setProbability] = useLinkedState("probability", "", PROBABILITY_LINK);
  const [inquiryFrom, setInquiryFrom] = useLinkedState("from", "", dayLink, { remember: false });
  const [dueTo, setDueTo] = useLinkedState("due", "", dayLink, { remember: false });
  const [page, setPage] = useLinkedState("page", 1, numberLink, { remember: false });
  const [perPage, setPerPage] = useState(10);
  const keepPlace = useKeepListPlace();
  const change =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };
  const customerId = bootstrap.customers.find((c) => c.code === customer)?.id;
  const ownerId = owners.find((o) => o.name === owner)?.id;
  const range = PROBABILITY_RANGES.find((r) => r.label === probability);
  const filters = {
    search: search.trim() || undefined,
    customerId,
    projectType: projectType || undefined,
    priority: priority || undefined,
    interestGrade: interest || undefined,
    probabilityFrom: range?.from,
    probabilityTo: range?.to,
    inquiryFrom: inquiryFrom || undefined,
    dueTo: dueTo || undefined,
  };
  const scopeOwner = (which: InquiryQueueScope) => (which === "mine" ? bootstrap.user.id : ownerId);
  const query = JSON.stringify({ filters, scope, ownerId, status, page, perPage, revision });
  const [result, setResult] = useState<{ query: string; items: InquirySummary[]; total: number; counts: InquiryStatusCount[]; other: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let cancelled = false;
    const other: InquiryQueueScope = scope === "mine" ? "team" : "mine";
    const timer = window.setTimeout(() => {
      setFailed(false);
      // The page with its status counts, and the other queue's total under the same filters (one row is enough).
      void Promise.all([
        listInquiries({ ...filters, ownerId: scopeOwner(scope), status: status || undefined, page, pageSize: perPage, summary: true }),
        listInquiries({ ...filters, ownerId: scopeOwner(other), status: status || undefined, page: 1, pageSize: 1 }),
      ])
        .then(([found, otherQueue]) => {
          if (cancelled) return;
          // A delete that emptied the last page: step back to the page that now ends the list.
          if (!found.items.length && page > 1 && found.total > 0) setPage(Math.ceil(found.total / perPage));
          setResult({ query, items: found.items, total: found.total, counts: found.statusSummary ?? [], other: otherQueue.total });
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    }, 220);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // The query string holds every input; the functions and objects above are rebuilt from it on each render.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [query, retry]);
  const loading = !failed && result?.query !== query;
  const rows = result?.items ?? [];
  const counts = result?.counts ?? [];
  const mineCount = result ? (scope === "mine" ? result.total : result.other) : null,
    teamCount = result ? (scope === "team" ? result.total : result.other) : null;
  const [today] = useState(() => estimateBusinessDate(new Date(), process.env.NEXT_PUBLIC_BUSINESS_TIME_ZONE ?? "Asia/Bangkok"));
  const statusLabel = (value: string) => t(value === "Approved" ? "CRM.costApproved" : value);
  const menuFilters = [projectType, priority, interest, probability, inquiryFrom, dueTo].filter(Boolean).length;
  const filtered = Boolean(search || customer || owner || status || menuFilters);
  const clear = () => {
    setSearch("");
    setCustomer("");
    setOwner("");
    setStatus("");
    setProjectType("");
    setPriority("");
    setInterest("");
    setProbability("");
    setInquiryFrom("");
    setDueTo("");
    setPage(1);
  };
  const open = (id: number) => {
    keepPlace();
    onOpen(id);
  };
  const columns: Column<InquirySummary>[] = [
    {
      key: "status",
      label: t("CRM.inquiryStatus"),
      className: "w-36 max-[720px]:hidden",
      render: (item) => (
        <div className="grid justify-items-start gap-1">
          <Badge variant="outline" className={TONE_BADGE[STATUS_TONE[item.status] ?? "slate"]}>
            {statusLabel(item.status)}
          </Badge>
          <small className="text-xs tabular-nums text-muted-foreground">{Number(item.progress)}%</small>
        </div>
      ),
    },
    {
      key: "inquiry",
      label: t("Sales.inquiryColumn"),
      className: "max-w-0 w-[34%] whitespace-normal max-[720px]:w-auto max-[720px]:max-w-none",
      render: (item) => {
        const late = item.dueDate < today && item.status !== "Approved" && item.status !== "Cancelled";
        return (
          <div className="grid min-w-0 gap-0.5">
            <OpenLink className="inquiry-name w-fit max-w-full wrap-anywhere" onOpen={() => open(item.id)}>
              {item.projectName}
            </OpenLink>
            <small className="text-xs text-muted-foreground">
              <span className="font-mono">{item.number}</span> · {item.projectType}
            </small>
            <small className="text-xs text-muted-foreground">
              {item.opportunityNo && item.opportunityId && openOpportunity ? (
                <OpenLink className="text-xs" onOpen={() => openOpportunity(Number(item.opportunityId))}>
                  {item.opportunityNo} · {t(`CRM.${item.opportunityStage}`)}
                </OpenLink>
              ) : (
                t(item.hasOpportunity ? "CRM.sourceOpportunity" : "CRM.directInquiries")
              )}
            </small>
            {/* On a phone the status, customer and owner columns fold under the name. */}
            <span className="flex flex-wrap items-center gap-1 min-[720px]:hidden">
              <Badge variant="outline" className={TONE_BADGE[STATUS_TONE[item.status] ?? "slate"]}>
                {statusLabel(item.status)}
              </Badge>
              <small className="text-xs tabular-nums text-muted-foreground">{Number(item.progress)}%</small>
            </span>
            <small className="grid text-xs text-muted-foreground min-[900px]:hidden">
              <span className="wrap-anywhere text-foreground/80">
                {item.customerCode ? `${item.customerCode} · ` : ""}
                {item.customerName}
              </span>
              <span className={late ? "text-red-700" : undefined}>
                {item.estimateOwnerName} · {t("Due")} {formatDay(item.dueDate, lang)}
              </span>
            </small>
          </div>
        );
      },
    },
    {
      key: "customer",
      label: t("Customer"),
      className: "max-w-0 w-[24%] whitespace-normal max-[900px]:hidden",
      render: (item) => (
        <div className="grid min-w-0 gap-0.5">
          <strong className="text-sm font-medium">{item.customerCode || "—"}</strong>
          <span className="text-xs wrap-anywhere text-foreground/80">{item.customerName}</span>
          <small className="text-xs wrap-anywhere text-muted-foreground">
            {t("End user:")} {item.endUserName || t("CRM.notSpecified")}
          </small>
        </div>
      ),
    },
    {
      key: "owner",
      label: t("Owner / due"),
      className: "min-w-40 whitespace-normal max-[900px]:hidden",
      render: (item) => {
        const late = item.dueDate < today && item.status !== "Approved" && item.status !== "Cancelled";
        return (
          <div className="grid gap-0.5">
            <span className="text-sm">{item.estimateOwnerName}</span>
            <small className={`text-xs ${late ? "font-medium text-red-700" : "text-muted-foreground"}`}>
              {late ? `${t("CRM.Overdue")} · ` : ""}
              {t("Due")} {formatDay(item.dueDate, lang)}
            </small>
            <small className="text-xs text-muted-foreground">
              {t("Sales")}: {item.salesOwner || "—"}
            </small>
          </div>
        );
      },
    },
    {
      key: "next",
      label: t("Next action"),
      className: "max-w-0 w-[22%] whitespace-normal max-[720px]:w-28 max-[720px]:max-w-none",
      render: (item) => (
        <div className="grid min-w-0 justify-items-start gap-1">
          <span className="text-sm font-medium wrap-anywhere">
            {t(
              NEXT_KEY[
                inquiryNextAction(item.status, Boolean(item.estimateId), item.estimateStatus, {
                  stage: item.opportunityStage,
                  proposalSentOn: item.proposalSentOn,
                  wonOn: item.wonOn,
                  hasProject: item.hasProject,
                })
              ],
            )}
          </span>
          {item.priority !== "Normal" ? (
            <Badge variant="outline" className={TONE_BADGE[PRIORITY_TONE[item.priority] ?? "slate"]}>
              {t(item.priority)}
            </Badge>
          ) : null}
        </div>
      ),
    },
    ...(isAdmin
      ? [
          {
            key: "actions",
            label: t("Action"),
            className: "w-12",
            render: (item: InquirySummary) => (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`${t("More actions")}: ${item.number}`}>
                    <NamedIcon name="ellipsis" className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem variant="destructive" onSelect={() => onDelete(item.id)}>
                    <NamedIcon name="trash-2" className="size-4" />
                    {t("Delete inquiry")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ),
          },
        ]
      : []),
  ];
  const queueButton = (value: InquiryQueueScope, label: string, count: number | null) => (
    <button
      type="button"
      role="radio"
      aria-checked={scope === value}
      onClick={() => {
        setScope(value);
        setPage(1);
      }}
      className="inline-flex h-full items-center gap-1.5 rounded-[4px] px-3 text-sm font-medium text-muted-foreground transition-colors aria-checked:bg-background aria-checked:text-foreground aria-checked:shadow-sm"
    >
      {label}
      <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums">{count == null ? "—" : count.toLocaleString("en-US")}</span>
    </button>
  );
  const dateField = (label: string, value: string, set: (value: string) => void) => (
    <Label className="grid gap-1 px-2 py-1 text-xs text-muted-foreground">
      {label}
      <Input type="date" className="h-8" value={value} onChange={(event) => change(set)(event.target.value)} />
    </Label>
  );
  const menuSelect = (label: string, value: string, options: { value: string; label: string }[], set: (value: string) => void) => (
    <div className="grid gap-1 px-2 py-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="flex flex-wrap gap-1">
        {[{ value: "", label: t("All") }, ...options].map((option) => (
          <button
            key={option.value || "all"}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => change(set)(option.value)}
            className="h-7 rounded-md border px-2 text-xs transition-colors hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:font-medium"
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
  return (
    <TomasUi>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <h1 className="text-xl font-semibold text-foreground">{t("CRM.rfqTitle")}</h1>
            <p className="text-sm text-muted-foreground">{t("CRM.rfqSubtitle")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="icon" aria-label={t("More actions")} title={t("More actions")}>
                  <NamedIcon name="ellipsis" className="size-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={onHistory}>
                  <NamedIcon name="archive" className="size-4" />
                  {t("Trash / Archive")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {canWrite ? (
              <Button type="button" data-guide="inquiry.receive" onClick={onCreate}>
                <NamedIcon name="plus" className="size-4" />
                {t("CRM.receiveRfq")}
              </Button>
            ) : null}
          </div>
        </div>
        <Toolbar guide="inquiry.find">
          <SearchInput
            className="w-full sm:w-96"
            value={search}
            maxLength={200}
            placeholder={t("Search inquiry, project, customer, end user or RFQ…")}
            aria-label={t("Search inquiry, project, customer, end user or RFQ…")}
            onValueChange={change(setSearch)}
          />
          <div role="radiogroup" aria-label={t("Sales.queue")} data-guide="inquiry.queue" className="inline-flex h-9 items-center gap-0.5 rounded-md bg-muted p-[3px]">
            {queueButton("mine", t("Sales.queueMine"), mineCount)}
            {queueButton("team", t("Sales.queueTeam"), teamCount)}
          </div>
          <div className="w-full sm:w-56">
            <EntityPicker
              ariaLabel={t("Customer")}
              placeholder={t("All customers")}
              value={customer}
              clearable
              options={bootstrap.customers.map((c) => ({ value: c.code, label: c.name, detail: c.code, keywords: `${c.nameTh} ${c.nameEn} ${c.nameJa} ${c.shortName}` }))}
              onChange={change(setCustomer)}
            />
          </div>
          {scope === "team" ? (
            <div className="w-full sm:w-52">
              <EntityPicker
                ariaLabel={t("Estimate owner")}
                placeholder={t("All owners")}
                value={owner}
                clearable
                options={owners.map((o) => ({ value: o.name, label: o.name }))}
                onChange={change(setOwner)}
              />
            </div>
          ) : null}
          {/* Type, priority, interest, probability and the two dates: used less often, so one menu holds them. */}
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" data-guide="inquiry.filters">
                <NamedIcon name="sliders-horizontal" className="size-4" />
                {t("CRM.filtersMenu")}
                {menuFilters ? (
                  <Badge variant="secondary" className="ml-0.5 h-5 min-w-5 justify-center px-1 tabular-nums">
                    {menuFilters}
                  </Badge>
                ) : null}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="grid w-80 max-w-[calc(100vw-2rem)] gap-1 p-2">
              {menuSelect(
                t("Project type"),
                projectType,
                [...new Set([...PROJECT_TYPES, ...rows.map((r) => r.projectType)])].sort().map((v) => ({ value: v, label: v })),
                setProjectType,
              )}
              {menuSelect(
                t("Priority"),
                priority,
                PRIORITIES.map((v) => ({ value: v, label: t(v) })),
                setPriority,
              )}
              {menuSelect(
                t("Customer interest"),
                interest,
                GRADES.map((v) => ({ value: v, label: v })),
                setInterest,
              )}
              {menuSelect(
                t("Project probability"),
                probability,
                PROBABILITY_RANGES.map((r) => ({ value: r.label, label: t(r.label) })),
                setProbability,
              )}
              <div className="grid grid-cols-2 gap-1">
                {dateField(t("Inquiry from date"), inquiryFrom, setInquiryFrom)}
                {dateField(t("Due through date"), dueTo, setDueTo)}
              </div>
            </PopoverContent>
          </Popover>
          {filtered ? (
            <Button type="button" variant="ghost" size="sm" onClick={clear}>
              {t("CRM.clearFilters")}
            </Button>
          ) : null}
        </Toolbar>
        {/* Each cell counts one status under the other filters and sets the status filter; pressed again, it clears. */}
        <SummaryBar
          label={t("Status")}
          guide="inquiry.summary"
          cells={["", ...INQUIRY_STATUSES].map((cell) => ({
            key: cell || "all",
            label: cell ? statusLabel(cell) : t("All status"),
            value: inquiryStatusCell(counts, cell || "All status"),
            tone: cell ? (STATUS_TONE[cell] ?? null) : null,
            pressed: status === cell,
          }))}
          onPick={(key, pressed) => change(setStatus)(key === "all" || pressed ? "" : key)}
        />
        <Section title={`${result?.total ?? 0} ${t("inquiries")}`} subtitle={filtered ? t("CRM.filteredResults") : undefined} guide="inquiry.list" flush>
          <RecordTable
            label={t("CRM.rfqTitle")}
            columns={columns}
            rows={rows}
            rowKey={(item) => String(item.id)}
            loading={loading}
            failed={failed}
            onRetry={() => setRetry((value) => value + 1)}
            states={states}
            empty={
              filtered ? (
                <EmptyBlock
                  title={t("No inquiry matches the filter")}
                  hint={t("Adjust the filters above or register a new customer inquiry.")}
                  action={
                    <Button type="button" variant="outline" size="sm" onClick={clear}>
                      {t("CRM.clearFilters")}
                    </Button>
                  }
                />
              ) : (
                <EmptyBlock
                  title={t(scope === "mine" ? "Sales.noMyInquiries" : "No inquiry matches the filter")}
                  hint={t(scope === "mine" ? "Sales.noMyInquiriesHint" : "Adjust the filters above or register a new customer inquiry.")}
                  action={
                    scope === "mine" ? (
                      <Button type="button" variant="outline" size="sm" onClick={() => setScope("team")}>
                        {t("Sales.queueTeam")}
                      </Button>
                    ) : null
                  }
                />
              )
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
