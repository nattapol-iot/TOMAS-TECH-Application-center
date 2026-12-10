"use client";
import { hasRole } from "../../../backend-node/src/user-roles";
import { confirmDialog } from "../dialogs";
import { useT as useStaticCopy } from "../i18n";

import { currentLocale, useLanguage, useT as useUiText } from "../i18n";
import { changeLabel, changeText } from "./schedule-change-text";
import { LocalizedText } from "../LocalizedText";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CreateSignableDocumentModal } from "./SigningScreens";
import { ResourceTaskWorkspace, type ResourceTask } from "./ResourceTaskWorkspace";
import { SearchMultiPicker } from "./SearchMultiPicker";
import { PLAN_DISCIPLINES, disciplineLabel, isPlanDiscipline, type PlanDiscipline } from "../../../lib/plan-discipline";
import { MyIssuesPanel } from "./MyIssues";
import { MyWorkTable } from "./MyWorkTable";
import { estimateBusinessDate } from "../../../lib/estimate-ux";
import { useActivitySubView } from "../use-activity-presence";
import { MyWorkQueue } from "./LazyScreens";
import { listProjectOverview, type ProjectOverviewItem } from "../project-overview-client";
import { dayNumber, ganttFitWindow, ganttShift, ganttWindow, linkedStart, planDatesLoop, shiftGanttAnchor } from "../../../lib/gantt";
import { GanttChart, GanttLegend, GanttToolbar, scheduleTone, type GanttAlert, type GanttRowSpec, type GanttZoomChoice } from "./GanttChart";
import { useFullscreen } from "../use-fullscreen";
import { loadTeamBoard, type TeamBoardData } from "../resource-workload-client";
import { weeklyCapacity, workingDayFinish, type Commitment } from "../../../lib/resource-planning";
import { boardDays, dailyLoad, dateRuns, outlookLoad, overlapDays, withOutlook, type Overlap } from "../../../lib/team-board";
import { PicLoadPanel, useLoadNote, usePicLoads } from "./PlanPicLoad";
import { choiceLink, placeId, useLinkedState, useScreenPlace } from "../screen-link";
import { HealthBadge } from "./ProjectPlanFields";
import { ThbRateField } from "./ThbRateField";
import { PlanManHours, type PlanManHoursData } from "./PlanManHours";
import { PlanPeopleGrid } from "./PlanPeopleGrid";
import { PlanSheet } from "./PlanSheet";
import { onPlanBaselineRequest, takePlanBaseline } from "./plan-baseline-request";
import { PlanPersonDays } from "./PlanPersonDays";
import { SearchSelect } from "./SearchSelect";
import { peopleShares, sharesTotal } from "../../../lib/plan-people";
import { remainingForRow } from "../../../lib/manhour-budget";
import "./pegasus-skin.css";
import "./my-work.css";
import {
  ApiClientError,
  addProjectMember,
  apiRequest,
  listProjectMembers,
  createReferencePrice,
  createSupplierQuotation,
  deleteSupplierQuotation,
  downloadSupplierQuotation,
  findOrCreateSupplier,
  updateSupplierQuotation,
  listAllQuotationLinesForPriceLibrary,
  listMyEstimateAssignments,
  listProjects,
  listQuotationLines,
  lookupCostItems,
  type CostItemLookupField,
  type CostItemLookupRecord,
  listSupplierQuotations,
  listSupplierPriceHistory,
  listWaitingSupplierPrices,
  listEstimatePriceLines,
  saveQuotationLines,
  type BootstrapData,
  type MyEstimateAssignment,
  type PagedResult,
  type ProjectHealth,
  type ProjectSummary,
  type QuotationLineForPriceLibrary,
  type QuotationLineItem,
  type SupplierQuotationRecord,
  type WaitingSupplierPriceLine,
} from "../api-client";
import { CopyLinkButton, Badge, Drawer, EmptyState, Field, Icon, Modal, PageHeader, Panel, Pill, ProgressCell, SearchInput, Tabs, Toolbar, LoadingBlock } from "../ui";
import { COST_ITEM_LOOKUP_MIN_CHARS } from "../../../lib/cost-item-lookup";
import { assignmentNextAction, assignmentQueueSummary, assignmentUrgency, isActionableAssignment, sectionName, sortAssignmentQueue } from "../../../lib/estimate-assignment-queue";
import {
  canAnswerDayRequests,
  canFinishWork,
  canImportDrawingRow,
  canProgressScheduleRow,
  canRequestMoreDays,
  isLateAgainstPlan,
  percentChangePatch,
  statusChangePatch,
  isStaleInProgress,
  myWorkNeedsAttention,
  needsForecastDate,
  needsZeroProgressFinishConfirmation,
  offersDayRequest,
  offersPersonalTask,
  parseMyWorkExpansion,
  sortMyWorkGroups,
  type MyWorkExpansion,
} from "../../../lib/my-work";

import { CrmMyWork } from "./CrmScreens";
import { DateInput } from "../DateInput";
import { MyWeek } from "./MyWeekScreen";
import { VendorWork } from "./VendorWork";
import type { QuotationHeader } from "../tomas-ui/SupplierQuotationDialogs";
/* Price Library, Supplier Quotation and Waiting Supplier Price are drawn on @tomas-tc/ui (owner 2026-11-28); the kit loads with the page. */
const KitPriceLibrary = lazy(() => import("../tomas-ui/EstimatingLibraryPages").then((module) => ({ default: module.PriceLibraryView })));
const KitSupplierQuotations = lazy(() => import("../tomas-ui/EstimatingLibraryPages").then((module) => ({ default: module.SupplierQuotationsView })));
const KitWaitingSupplierPrice = lazy(() => import("../tomas-ui/EstimatingLibraryPages").then((module) => ({ default: module.WaitingSupplierPriceView })));

type ProductionPlanningProps = {
  /** The plan shown inside a project's own page (task doc 5.2): that project only, no project picker. */
  lockedProject?: boolean;
  openCrmOpportunity?: (id: number) => void;
  bootstrap: BootstrapData;
  notify: (message: string) => void;
  refreshBootstrap?: () => Promise<void>;
  openProjectSchedule?: (projectId: number, taskId?: number) => void;
  openEstimate?: (estimateId: number) => void;
  preferredProjectId?: number | null;
  /** Opens the plan with this task's drawer, e.g. from a bar in the portfolio timeline. */
  preferredTaskId?: number | null;
  /** Called once the Plan has used the preferred project and task, so a later visit does not reopen them. */
  onPreferredConsumed?: () => void;
  onMyWorkUrgentCountChange?: (count: number) => void;
  newAssignmentCount?: number;
  onNewAssignmentChanged?: () => void;
  /** Opens a customer issue batch on Projects > Punchlist. */
  openIssueBatch?: (batchId: number) => void;
  /** My Work only: links to related screens, shown in its header. */
  relatedLinks?: ReactNode;
};

type MyWorkItem = {
  projectId: number;
  projectNo: string;
  projectName: string;
  managerId: number;
  managerName: string;
  projectStatus: string;
  scheduleVersion: string | null;
  canUpdate: boolean;
  isOwnDetail: boolean;
  canAddDetail: boolean;
  canDeleteDetail: boolean;
  /** A Resource Plan task owns this row: only its assignee updates progress, and dates change through Resource Plan. */
  managedByResourcePlan?: boolean;
  /** Server verdict: canUpdate, not managed, and no request already waiting. */
  canRequestDays?: boolean;
  /** A row with no PIC on one of the reader's projects: any member may update its progress. Kept out of the personal counts. */
  unassigned?: boolean;
  taskId: number;
  parentId: number | null;
  wbs: string;
  name: string;
  kind: "task" | "detail";
  origin: string;
  isMilestone: boolean;
  phaseWbs: string | null;
  phaseName: string | null;
  planStart: string | null;
  planFinish: string | null;
  workDays: number;
  planManDays: number;
  actualManDays: number;
  percentComplete: number;
  status: string;
  actualStart: string | null;
  actualFinish: string | null;
  forecastFinish: string | null;
  remark: string | null;
  pendingRequest: {
    id: number;
    requestDays: number;
    comment: string | null;
    occurredAt: string;
  } | null;
  rowVersion: string;
  updatedAt: string;
  /** When progress was last reported; plan edits and baselines also touch updatedAt, so quiet days count from this. */
  lastProgressAt?: string | null;
};

type MyWorkUpdate = {
  id: number;
  projectId: number;
  projectNo: string;
  projectName: string;
  taskId: number | null;
  wbs: string | null;
  taskName: string | null;
  field: string;
  fromValue: string | null;
  toValue: string | null;
  comment: string | null;
  requestDays: number;
  answer: string | null;
  answerNote: string | null;
  occurredAt: string;
};

/** active false: the PIC left or was taken off the team, so the row is open to every project member until the PM sets a new PIC. */
type SchedulePic = { id: number; name: string; email: string; active?: boolean; department?: string };

export type ScheduleTask = {
  id: number;
  parentId: number | null;
  sortOrder: number;
  wbs: string;
  depth: number;
  kind: "phase" | "task" | "detail";
  name: string;
  isMilestone: boolean;
  origin: string;
  visibility: string;
  planStart: string | null;
  planFinish: string | null;
  /** The start as stored; null for a phase or a row linked to a predecessor. */
  storedPlanStart?: string | null;
  planDays: number;
  workDays: number;
  startMode: string;
  predecessorId: number | null;
  lagDays: number;
  /** The other rows a linked row waits for (migration 126); it starts after the latest. */
  extraLinks?: { predecessorId: number; lagDays: number }[];
  pics: SchedulePic[];
  picExternal: string;
  planManDays: number;
  baselineStart: string | null;
  baselineFinish: string | null;
  baselineDays: number;
  baselineRevision: number;
  actualStart: string | null;
  actualFinish: string | null;
  forecastFinish: string | null;
  percentComplete: number;
  status: string;
  remark: string | null;
  actualManDays: number;
  rowVersion: string;
  updatedAt: string;
  updatedBy: number;
  /** A Resource Plan task owns this row; the server refuses plan edits and drawings on it. */
  managedByResourcePlan?: boolean;
  /** Progress rights for this user and row, including the linked assignment state. */
  canProgress?: boolean;
  resourceProgressState?: "inactive" | "awaitingAcknowledgment" | "ready";
  canAddChild?: boolean;
  canEditOwn?: boolean;
  /** False for a Master Plan frame leaf, which the shared summary leaves out of late and blocked counts. */
  countsTowardHealth?: boolean;
  /** The People table (PlanPeopleGrid.tsx): our own staff or outsourced manpower, the supplier, and people per day from the plan start. */
  laborSource?: string;
  laborSupplier?: string;
  peopleByDay?: number[];
  /** The discipline the row needs (migration 123): a row with it and no PIC waits for the head on Team overview > Allocation. */
  discipline?: string | null;
  /** Hours people confirmed on the row in My Work (task doc 3.1); an older API omits it. */
  actualHours?: number;
  /** The purchase request an outsourced row is bought on (task doc 3.7, migration 128). */
  purchaseRequest?: { id: number; prNo: string; status: string } | null;
  children: ScheduleTask[];
};

type ScheduleBaseline = {
  id: number;
  revision: number;
  label: string;
  takenAt: string;
  takenBy: string;
  reason: string;
  taskCount: number;
  promisedFinish: string | null;
};

type ScheduleUpdate = {
  id: number;
  taskId: number | null;
  field: string;
  fromValue: string | null;
  toValue: string | null;
  comment: string | null;
  requestDays: number;
  answer: string | null;
  answerBy: { id: number; name: string } | null;
  answerNote: string | null;
  answeredAt: string | null;
  occurredAt: string;
  actor: { id: number; name: string };
};

export type ProjectSchedule = {
  projectId: number;
  projectNo: string;
  projectName: string;
  managerId: number;
  projectStatus: string;
  scheduleVersion: string | null;
  canPlan: boolean;
  canBaseline?: boolean;
  leadEngineerId?: number | null;
  canUpdateProgress: boolean;
  /** Whether the signed-in user may answer day requests; an older API omits it and canPlan decides. */
  canAnswerRequests?: boolean;
  /** Estimated against planned man-days (backend-node/src/manhour-budget.ts); an older API omits it. */
  manHours?: PlanManHoursData;
  /** Confirmed hours by labor discipline, counted as the Overview and Cost tabs count them (project-cost-model.ts actualDiscipline). */
  actualByDiscipline?: { discipline: string; hours: number }[];
  summary: {
    planStart: string | null;
    planFinish: string | null;
    workDays: number;
    percentComplete: number;
    taskCount: number;
    doneCount: number;
    blockedCount: number;
    /** The shared health and progress summary (backend-node/src/project-health.ts); an older API omits these. */
    health?: ProjectHealth;
    plannedProgress?: number | null;
    overdueCount?: number;
    slipDays?: number | null;
  };
  latestBaseline: ScheduleBaseline | null;
  baselines: ScheduleBaseline[];
  recentUpdates: ScheduleUpdate[];
  tasks: ScheduleTask[];
  /** Company holidays, to place a linked row's start as the API does; an older API omits them. */
  holidays?: string[];
  /** Task doc 4.4-4.5 (migration 130): each holiday's name and when the app first saw it (null: before 130). */
  holidayList?: { date: string; name: string; addedAt: string | null }[];
  /** What the plan's managers decided about a new holiday on a row. */
  holidayDecisions?: { taskId: number; date: string; decision: string }[];
  /**
   * Task doc 3.8: the customer schedule last kept in folder 08 (null when none has been sent), and the rows changed
   * since, from the plan's change log; a deleted row comes with its parent; moved: a change that can move its dates.
   */
  customerFile?: {
    name: string;
    sentAt: string;
    changes?: { taskId: number; parentId: number | null; name: string; kind: string; deleted: boolean; moved: boolean }[];
  } | null;
  /** Task doc 3.8: the days of the last two weeks each person named on a row has still to confirm in My Work. */
  unconfirmedHours?: { userId: number; dates: string[] }[];
};

export type PriceRecord = {
  key: string;
  /* "Web Reference" is a price someone read off a public page: a link and a date,
     with no document behind it. It is kept apart from the three evidenced kinds. */
  sourceKind: "Estimate" | "Historical Purchase" | "Supplier Quotation" | "Web Reference";
  estimateId: number;
  estimateNo: string;
  estimateStatus: string;
  projectName: string;
  customerName: string;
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
  lineTotal: number;
  priceSource: string;
  referenceNumber: string | null;
  priceDate: string | null;
  ownerName: string;
  lineStatus: string;
  ageDays: number | null;
  /** Set only for a web reference: the page the price was read from. */
  sourceUrl: string | null;
};

type PriceLoadState = {
  records: PriceRecord[];
  estimateCount: number;
  historicalCount: number;
  quotationLineCount: number;
  skippedWorkspaces: number;
};

export type ScheduleLoadState = {
  projects: ProjectSummary[];
  schedules: ProjectSchedule[];
  skippedSchedules: number;
};

type ProgressTarget = {
  taskId: number;
  projectNo: string;
  wbs: string;
  name: string;
  percentComplete: number;
  status: string;
  actualStart: string | null;
  actualFinish: string | null;
  forecastFinish: string | null;
  remark: string | null;
  /** The note as stored, when the form shows a cleaned-up version of it; sent back unchanged unless edited. */
  originalRemark?: string | null;
  /** The version the dialog opened on; it saves against this, not a newer one a background reload brought. */
  rowVersion: string;
};

const toError = (error: unknown) => (error instanceof Error ? error.message : "The request could not be completed.");
const isConcurrencyConflict = (error: unknown) => error instanceof ApiClientError && error.status === 409 && error.code === "concurrency_conflict";
const money = (value: number) =>
  new Intl.NumberFormat(currentLocale(), {
    style: "currency",
    currency: "THB",
    maximumFractionDigits: 2,
  }).format(value);
const number = (value: number, maximumFractionDigits = 2) => new Intl.NumberFormat(currentLocale(), { maximumFractionDigits }).format(value);
const date = (value: string | null) => (value ? new Intl.DateTimeFormat(currentLocale(), { dateStyle: "medium" }).format(new Date(`${value.slice(0, 10)}T00:00:00`)) : "—");
const dateTime = (value: string) =>
  new Intl.DateTimeFormat(currentLocale(), {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
// The business day in the configured zone, whatever zone the reader's device is set to.
export const isoToday = () => estimateBusinessDate(new Date(), process.env.NEXT_PUBLIC_BUSINESS_TIME_ZONE ?? "Asia/Bangkok");
const ageInDays = (value: string | null) => {
  if (!value) return null;
  const parsed = Date.parse(`${value.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return null;
  const today = Date.parse(`${isoToday()}T00:00:00Z`);
  return Math.max(0, Math.floor((today - parsed) / 86_400_000));
};
const flattenTasks = (tasks: ScheduleTask[]): ScheduleTask[] => tasks.flatMap((task) => [task, ...flattenTasks(task.children)]);

/* Rows a Resource Plan task owns: progress comes from its assignee and the dates from Resource Plan. */
function ResourcePlanLock() {
  return (
    <Badge tone="slate">
      <Icon name="lock" />
      <LocalizedText text={"Resource Plan"} />
    </Badge>
  );
}

function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div className="callout danger" role="alert">
      <Icon name="alertTriangle" />
      <span>
        <strong>
          <LocalizedText text={"Could not load"} />
        </strong>
        <small>{message}</small>
      </span>
      <button className="btn ghost" type="button" onClick={retry}>
        <Icon name="refresh" />
        <LocalizedText text={"Try again"} />
      </button>
    </div>
  );
}

function PermissionNotice({ permission, message }: { permission: string; message: string }) {
  const localizeCopy = useStaticCopy();
  return (
    <Panel title={localizeCopy("Access unavailable")} subtitle={`${localizeCopy("Required permission")}: ${permission}`}>
      <EmptyState icon="lock" title={localizeCopy("This page is restricted by role")} message={message} />
    </Panel>
  );
}

async function loadAllProjects() {
  const items: ProjectSummary[] = [];
  let page = 1;
  while (true) {
    const result = await listProjects({ page, pageSize: 100 });
    items.push(...result.items);
    if (items.length >= result.total || result.items.length === 0) return items;
    page += 1;
  }
}

/* The first page gives the total; the rest are read four at a time rather than one after another. */
async function loadAllSupplierPriceHistory() {
  const pageSize = 200;
  const first = await listSupplierPriceHistory({ page: 1, pageSize });
  const pages = Math.ceil(first.total / pageSize);
  const rest = await mapSettledLimited(
    Array.from({ length: Math.max(0, pages - 1) }, (_, index) => index + 2),
    4,
    (page) => listSupplierPriceHistory({ page, pageSize }),
  );
  if (rest.some((result) => !result.ok)) throw new Error("Price history could not be loaded completely. Refresh to try again.");
  return [...first.items, ...rest.flatMap((result) => (result.ok ? result.value.items : []))];
}

async function mapSettledLimited<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>) {
  const results: ({ ok: true; value: R } | { ok: false })[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      try {
        results[index] = { ok: true, value: await work(items[index]) };
      } catch {
        results[index] = { ok: false };
      }
    }
  });
  await Promise.all(workers);
  return results;
}

/** One estimate line as a Price Library / follow-up record. */
function estimateLineRecord(item: WaitingSupplierPriceLine): PriceRecord {
  return {
    key: `${item.estimateId}:${item.id}`,
    sourceKind: "Estimate",
    estimateId: item.estimateId,
    estimateNo: item.estimateNo,
    estimateStatus: item.estimateStatus,
    projectName: item.projectName,
    customerName: item.customerName,
    itemId: item.id,
    itemCode: item.itemCode,
    description: item.description,
    brand: item.brand,
    model: item.model,
    supplierId: item.supplierId,
    supplierName: item.supplierName,
    quantity: item.quantity,
    unit: item.unit,
    unitCost: item.unitCost,
    lineTotal: item.lineTotal,
    priceSource: item.priceSource,
    referenceNumber: item.referenceNumber,
    priceDate: item.priceDate,
    ownerName: item.ownerName,
    lineStatus: item.lineStatus,
    ageDays: ageInDays(item.priceDate),
    sourceUrl: null,
  };
}

/* The Price Library reads the priced estimate lines in one request (owner 2026-12-09: it hung while it opened every
   estimate's workspace, five at a time; and requests left running after the tab changed held up Supplier Quotation). */
async function loadPriceRecords(): Promise<PriceLoadState> {
  const [estimateLines, historical, quotationLines] = await Promise.all([
    listEstimatePriceLines(),
    loadAllSupplierPriceHistory(),
    listAllQuotationLinesForPriceLibrary().catch(() => [] as QuotationLineForPriceLibrary[]),
  ]);
  const records: PriceRecord[] = estimateLines.items.map(estimateLineRecord);
  historical.forEach((item) =>
    records.push({
      key: `history:${item.id}`,
      sourceKind: "Historical Purchase",
      estimateId: 0,
      estimateNo: item.purchaseOrderNumber || item.projectNumber,
      estimateStatus: "Purchased",
      projectName: `${item.projectNumber} · ${item.projectName}`,
      customerName: item.customerName,
      itemId: item.id,
      itemCode: item.itemCode,
      description: item.description,
      brand: item.brand,
      model: "",
      supplierId: item.supplierId,
      supplierName: item.supplierName,
      quantity: Number(item.quantity),
      unit: item.unit,
      unitCost: Number(item.actualUnitCost),
      lineTotal: Number(item.actualLineCost),
      priceSource: "Historical Purchase",
      referenceNumber: item.quotationNumber || item.purchaseOrderNumber,
      priceDate: item.quotationDate,
      ownerName: "PR import",
      lineStatus: item.purchaseOrderStatus || "Purchased",
      ageDays: ageInDays(item.quotationDate),
      sourceUrl: null,
    }),
  );
  quotationLines.forEach((item) =>
    records.push({
      key: `sqline:${item.id}`,
      /* Both kinds arrive through the same table; only the source tells them apart, and
       the library must never present a page someone read as a price a supplier sent. */
      sourceKind: item.sourceKind === "WebReference" ? "Web Reference" : "Supplier Quotation",
      estimateId: 0,
      estimateNo: item.quotationNumber,
      estimateStatus: "Quoted",
      projectName: item.supplierReference || item.quotationNumber,
      customerName: "",
      itemId: item.id ?? 0,
      itemCode: item.itemCode,
      description: item.description,
      brand: item.brand,
      model: item.model,
      supplierId: item.supplierId,
      supplierName: item.supplierName,
      quantity: Number(item.qty),
      unit: item.unit,
      unitCost: Number(item.unitPrice),
      lineTotal: Number(item.lineTotal ?? item.qty * item.unitPrice),
      priceSource: item.sourceKind === "WebReference" ? "Web Reference" : "Supplier Quotation",
      referenceNumber: item.quotationNumber,
      priceDate: item.receivedDate,
      ownerName: item.supplierName,
      lineStatus: item.sourceKind === "WebReference" ? "Referenced" : "Quoted",
      ageDays: ageInDays(item.receivedDate),
      sourceUrl: item.sourceUrl || null,
    }),
  );
  records.sort((a, b) => (b.priceDate ?? "").localeCompare(a.priceDate ?? "") || b.itemId - a.itemId);
  return {
    records,
    estimateCount: estimateLines.estimateCount,
    historicalCount: historical.length,
    quotationLineCount: quotationLines.length,
    skippedWorkspaces: 0,
  };
}

export async function loadSchedules(): Promise<ScheduleLoadState> {
  const projects = await loadAllProjects();
  const settled = await mapSettledLimited(projects, 5, (project) => apiRequest<ProjectSchedule>(`/api/v1/projects/${project.id}/schedule`));
  return {
    projects,
    schedules: settled.flatMap((item) => (item.ok ? [item.value] : [])),
    skippedSchedules: settled.filter((item) => !item.ok).length,
  };
}

function usePrices(enabled: boolean) {
  const [state, setState] = useState<PriceLoadState>({ records: [], estimateCount: 0, historicalCount: 0, quotationLineCount: 0, skippedWorkspaces: 0 });
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError("");
    try {
      setState(await loadPriceRecords());
    } catch (requestError) {
      setError(toError(requestError));
    } finally {
      setLoading(false);
    }
  }, [enabled]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  return { ...state, loading, error, load };
}

/** The first rule a progress entry breaks, as a dictionary key; null when it can be saved. Mirrors progressInput() on the server. */
function progressProblem(input: { initialStatus: string; percent: number; status: string; actualStart: string; actualFinish: string; forecastFinish: string; remark: string }): string | null {
  const { percent, status, actualStart, actualFinish, forecastFinish } = input;
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) return "Progress.percentRange";
  if (status === "Done" && !canFinishWork(input.initialStatus)) return "Progress.doneWhileBlocked";
  if (status === "Done" && (percent !== 100 || !actualStart || !actualFinish)) return "Progress.doneNeeds";
  if (status === "Not Started" && (percent !== 0 || actualStart || actualFinish)) return "Progress.notStartedNeeds";
  if (status !== "Done" && percent === 100) return input.initialStatus === "Blocked" ? "Progress.doneWhileBlocked" : "Progress.hundredNeedsDone";
  if (status === "Blocked" && !input.remark.trim()) return "Progress.blockedNeedsReason";
  if (actualFinish && (!actualStart || actualFinish < actualStart)) return "Progress.finishBeforeStart";
  if (forecastFinish && actualStart && forecastFinish < actualStart) return "Progress.forecastBeforeStart";
  return null;
}

function ProgressModal({
  target,
  latestRowVersion,
  onClose,
  onSubmit,
  onConflict,
}: {
  target: ProgressTarget;
  /** The row's version in the latest data; adopted only after this dialog's own save met a conflict. */
  latestRowVersion?: string | undefined;
  onClose: () => void;
  onSubmit: (
    input: { percentComplete: number; status: string; actualStart: string | null; actualFinish: string | null; forecastFinish: string | null; remark: string },
    rowVersion: string,
  ) => Promise<void>;
  /** Reloads the latest task; the dialog stays open with the user's entry so they can check it and save again. */
  onConflict?: () => Promise<void>;
}) {
  const localizeCopy = useStaticCopy();
  const uiText = useUiText();
  const [percent, setPercent] = useState<number | "">(Number(target.percentComplete));
  const [status, setStatus] = useState(target.status);
  const [actualStart, setActualStart] = useState(target.actualStart ?? "");
  const [actualFinish, setActualFinish] = useState(target.actualFinish ?? "");
  const [forecastFinish, setForecastFinish] = useState(target.forecastFinish ?? "");
  const [remark, setRemark] = useState(target.remark ?? "");
  const [remarkEdited, setRemarkEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const changeStatus = (next: string) => {
    if (!canFinishWork(target.status) && next === "Done") return;
    setStatus(next);
    if (next === "Not Started") {
      setPercent(0);
      setActualStart("");
      setActualFinish("");
    } else if (next === "Done") {
      setPercent(100);
      setActualStart((value) => value || isoToday());
      setActualFinish((value) => value || isoToday());
    } else if (next === "In Progress" || next === "Blocked") {
      setPercent((value) => (value === 100 ? 99 : next === "In Progress" && value === 0 ? 1 : value));
      setActualStart((value) => value || isoToday());
      setActualFinish("");
    }
  };
  // A typed percent moves the status with it, the way the one-click strip does.
  const changePercent = (value: number | "") => {
    setPercent(value);
    if (value === "") return;
    if (value === 100 && status !== "Blocked" && canFinishWork(target.status)) {
      setStatus("Done");
      setActualStart((current) => current || isoToday());
      setActualFinish((current) => current || isoToday());
    } else if (value > 0 && value < 100 && (status === "Not Started" || status === "Done")) {
      setStatus("In Progress");
      setActualStart((current) => current || isoToday());
      setActualFinish("");
    }
  };
  const problem = progressProblem({ initialStatus: target.status, percent: percent === "" ? Number.NaN : percent, status, actualStart, actualFinish, forecastFinish, remark });
  const submit = async () => {
    if (
      needsZeroProgressFinishConfirmation(Number(target.percentComplete), status) &&
      !(await confirmDialog(localizeCopy("This task is at 0%. Confirm that the work is complete and finish it today?")))
    )
      return;
    setBusy(true);
    setError("");
    setConflict(false);
    try {
      await onSubmit(
        {
          percentComplete: Number(percent),
          status,
          actualStart: actualStart || null,
          actualFinish: actualFinish || null,
          forecastFinish: forecastFinish || null,
          // An untouched note keeps what was stored, including a provenance line the form does not show.
          remark: remarkEdited ? remark.trim() : (target.originalRemark ?? remark).trim(),
        },
        conflict ? (latestRowVersion ?? target.rowVersion) : target.rowVersion,
      );
      onClose();
    } catch (requestError) {
      if (isConcurrencyConflict(requestError) && onConflict) {
        try {
          await onConflict();
          setConflict(true);
        } catch (reloadError) {
          setError(toError(reloadError));
        }
        return;
      }
      setError(toError(requestError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={`${uiText("Update")} ${target.wbs} · ${target.name}`}
      subtitle={target.projectNo}
      onClose={onClose}
      footer={
        <>
          {problem ? (
            <span className="progress-problem" role="status">
              <Icon name="alertCircle" />
              {uiText(problem)}
            </span>
          ) : null}
          <span className="spacer" />
          <button className="btn ghost" type="button" onClick={onClose} disabled={busy}>
            <LocalizedText text={"Cancel"} />
          </button>
          <button
            aria-busy={busy}
            className="btn primary"
            type="button"
            onClick={() => {
              void submit();
            }}
            disabled={busy || problem !== null}
          >
            <Icon name="check" />
            {busy ? <LocalizedText text={"Saving…"} /> : <LocalizedText text={"Save progress"} />}
          </button>
        </>
      }
    >
      {conflict ? (
        <div className="callout warning" role="alert">
          <Icon name="alertTriangle" />
          <span>{uiText("Progress.conflict")}</span>
        </div>
      ) : null}
      {error ? (
        <LoadError
          message={error}
          retry={() => {
            void submit();
          }}
        />
      ) : null}
      <div className="form-grid two">
        <label className="field">
          <span>
            <LocalizedText text={"Status *"} />
          </span>
          <select value={status} onChange={(event) => changeStatus(event.target.value)}>
            <option value={"Not Started"}>
              <LocalizedText text={"Not Started"} />
            </option>
            <option value={"In Progress"}>
              <LocalizedText text={"In Progress"} />
            </option>
            <option value={"Blocked"}>
              <LocalizedText text={"Blocked"} />
            </option>
            <option value={"Done"} disabled={target.status === "Blocked"}>
              <LocalizedText text={"Done"} />
            </option>
          </select>
        </label>
        <label className="field">
          <span>
            <LocalizedText text={"Percent complete *"} />
          </span>
          <input type="number" min="0" max="100" step="1" value={percent} onChange={(event) => changePercent(event.target.value === "" ? "" : Number(event.target.value))} />
        </label>
        <label className="field">
          <span>
            <LocalizedText text={"Actual start"} />
          </span>
          <DateInput value={actualStart} onChange={(event) => setActualStart(event.target.value)} />
        </label>
        <label className="field">
          <span>
            <LocalizedText text={"Actual finish"} />
          </span>
          <DateInput min={actualStart || undefined} value={actualFinish} onChange={(event) => setActualFinish(event.target.value)} />
        </label>
        <label className="field">
          <span>
            <LocalizedText text={"Forecast finish"} />
          </span>
          <DateInput min={actualStart || undefined} value={forecastFinish} onChange={(event) => setForecastFinish(event.target.value)} />
        </label>
        <label className="field span-2">
          <span>{status === "Blocked" ? <LocalizedText text={"Blocked reason *"} /> : <LocalizedText text={"Remark"} />}</span>
          <textarea
            maxLength={20000}
            value={remark}
            onChange={(event) => {
              setRemark(event.target.value);
              setRemarkEdited(true);
            }}
          />
        </label>
      </div>
    </Modal>
  );
}

// The due date that counts: the plan finish while the work is open (a forecast does not move it), the actual finish once done.
const workEffectiveFinish = (item: MyWorkItem) => (item.status === "Done" ? (item.actualFinish ?? item.planFinish) : item.planFinish);
// The shared rules in lib/my-work.ts: late against the current plan, a forecast owed, quiet too long.
const workIsLate = (item: MyWorkItem) => isLateAgainstPlan(item, isoToday());
const workNeedsForecast = (item: MyWorkItem) => needsForecastDate(item, isoToday());
const workIsStale = (item: MyWorkItem) => isStaleInProgress({ status: item.status, updatedAt: workLastReport(item) }, Date.now());
/** The last progress report; an older API without it falls back to the row's update time. */
const workLastReport = (item: MyWorkItem) => item.lastProgressAt ?? item.updatedAt;
const workNeedsUpdate = (item: MyWorkItem) => myWorkNeedsAttention({ ...item, canUpdate: true, updatedAt: workLastReport(item) }, isoToday(), Date.now());
const workUserNote = (value: string | null) => (value?.trim().startsWith("Imported from Overall Project Plan") ? "" : (value ?? ""));
/** A progress save copies the task's note onto every field it changes, so in a history only a day request, its answer and a baseline carry words written for that event. */
const historyReason = (entry: { field: string; comment: string | null }) => (entry.comment && ["request", "request_answer", "baseline"].includes(entry.field) ? ` · “${entry.comment}”` : "");
/** The plan importer wrote its provenance into the note and the blocked reason; nobody typed it, so a history shows it as empty. */
const historyNoteFields = ["remark", "blocked_reason"];
const historyValue = (field: string, value: string | null) => (historyNoteFields.includes(field) && /^\s*Imported (?:from Overall Project Plan|source status:)/.test(value ?? "") ? null : value);
/** A note or blocked-reason row that only moved the importer's text says nothing. */
const historyShown = (entry: { field: string; fromValue: string | null; toValue: string | null }) =>
  !historyNoteFields.includes(entry.field) || historyValue(entry.field, entry.fromValue) !== historyValue(entry.field, entry.toValue);
const daysFromToday = (value: string | null) => (value ? Math.round((Date.parse(`${value.slice(0, 10)}T00:00:00Z`) - Date.parse(`${isoToday()}T00:00:00Z`)) / 86_400_000) : null);
const quietDays = (updatedAt: string) => {
  const updated = Date.parse(updatedAt);
  return Number.isNaN(updated) ? 0 : Math.max(0, Math.floor((Date.now() - updated) / 86_400_000));
};
/** One plan change in words, in the screen's language (schedule-change-text.ts); members by name where the team knows them. */
function useChangeWords(team: readonly { id: number; name: string }[]) {
  const { lang } = useLanguage();
  const uiText = useUiText();
  return useCallback(
    (entry: { field: string; fromValue: string | null; toValue: string | null }) => {
      const text = changeText(
        { field: entry.field, from: historyValue(entry.field, entry.fromValue), to: historyValue(entry.field, entry.toValue) },
        { lang, t: uiText, day: (iso) => date(iso), personName: (id) => team.find((person) => person.id === id)?.name },
      );
      const label = changeLabel(entry.field, lang);
      return { label, detail: text.startsWith(`${label}: `) ? text.slice(label.length + 2) : "" };
    },
    [lang, uiText, team],
  );
}

type MyWorkProgressInput = {
  percentComplete: number;
  status: string;
  actualStart: string | null;
  actualFinish: string | null;
  forecastFinish: string | null;
  remark: string;
};

type MyWorkFilter = "attention" | "open" | "late" | "blocked" | "week" | "waiting";
type MyWorkSort = "priority" | "due" | "project";
type MyWorkTab = "week" | "new" | "active" | "queue" | "followup" | "issues" | "unassigned" | "inquiry" | "updates" | "vendor";
/** My Work's three tabs (owner design 2026-11-23); new, active work and the work order sit under "Assigned to me". */
type MyWorkTop = "week" | "assigned" | "updates" | "vendor";
const ASSIGNED_TABS: readonly MyWorkTab[] = ["active", "new", "queue", "followup", "issues", "unassigned", "inquiry"];
type MyWorkSource = "all" | "estimate" | "project" | "service" | "personal";
type ScheduleWorkGroup = {
  key: string;
  source: Exclude<MyWorkSource, "all" | "estimate" | "service">;
  projectId: number;
  projectNo: string;
  projectName: string;
  phaseWbs: string | null;
  phaseName: string;
  managerName: string;
  items: MyWorkItem[];
  lateCount: number;
  blockedCount: number;
  needsUpdateCount: number;
  dueThisWeekCount: number;
  waitingCount: number;
  progress: number;
  effort: number;
  nearestDue: string | null;
  updatedAt: string;
  urgency: number;
};

type EstimateWorkGroup = {
  key: string;
  estimateId: number;
  estimateNumber: string;
  revision: number;
  projectName: string;
  customerName: string;
  rows: MyEstimateAssignment[];
  lateCount: number;
  blockedCount: number;
  needsUpdateCount: number;
  dueThisWeekCount: number;
  progress: number;
  nearestDue: string | null;
  updatedAt: string;
  urgency: number;
};

const MY_WORK_SOURCE_OPTIONS: { id: MyWorkSource; label: string }[] = [
  { id: "all", label: "All" },
  { id: "estimate", label: "Inquiry / Estimate" },
  { id: "project", label: "Project" },
  { id: "service", label: "Service" },
  { id: "personal", label: "Personal" },
];

const MY_WORK_SOURCE_AVAILABILITY: Record<MyWorkTab, MyWorkSource[]> = {
  week: ["all"],
  new: ["all", "estimate", "project", "service"],
  active: ["all", "estimate", "project", "personal"],
  unassigned: ["all"],
  followup: ["all"],
  issues: ["all"],
  inquiry: ["all"],
  queue: ["all"],
  updates: ["all"],
  vendor: ["all"],
};

const matchesWorkFilter = (item: MyWorkItem, filter: MyWorkFilter) => {
  if (filter === "attention") return item.canUpdate && item.status !== "Done" && workNeedsUpdate(item);
  if (filter === "open") return item.status !== "Done";
  if (filter === "late") return item.canUpdate && workIsLate(item);
  if (filter === "blocked") return item.canUpdate && item.status === "Blocked";
  if (filter === "week") {
    const days = daysFromToday(workEffectiveFinish(item));
    return item.canUpdate && item.status !== "Done" && days !== null && days >= 0 && days <= 7;
  }
  if (filter === "waiting") return Boolean(item.pendingRequest);
  return item.status !== "Done";
};

function groupScheduleWork(items: MyWorkItem[]): ScheduleWorkGroup[] {
  const groups = new Map<string, MyWorkItem[]>();
  for (const item of items) {
    const key = item.isOwnDetail ? `personal:${item.projectId}:${workEffectiveFinish(item) ?? "no-date"}` : `project:${item.projectId}:${item.phaseWbs ?? "other"}`;
    const current = groups.get(key);
    if (current) current.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.entries()]
    .map(([key, rows]) => {
      const first = rows[0]!;
      const lateCount = rows.filter(workIsLate).length;
      const blockedCount = rows.filter((item) => item.status === "Blocked").length;
      const needsUpdateCount = rows.filter(workNeedsUpdate).length;
      const dueThisWeekCount = rows.filter((item) => {
        const days = daysFromToday(workEffectiveFinish(item));
        return days !== null && days >= 0 && days <= 7;
      }).length;
      const waitingCount = rows.filter((item) => item.pendingRequest).length;
      const nearestDue =
        rows
          .map(workEffectiveFinish)
          .filter((value): value is string => Boolean(value))
          .sort()[0] ?? null;
      const updatedAt = rows.reduce((latest, item) => (Date.parse(workLastReport(item)) > Date.parse(latest) ? workLastReport(item) : latest), workLastReport(first));
      const urgency = blockedCount ? 0 : lateCount ? 1 : needsUpdateCount ? 2 : dueThisWeekCount ? 3 : waitingCount ? 4 : 5;
      return {
        key,
        source: (first.isOwnDetail ? "personal" : "project") as ScheduleWorkGroup["source"],
        projectId: first.projectId,
        projectNo: first.projectNo,
        projectName: first.projectName,
        phaseWbs: first.isOwnDetail ? null : first.phaseWbs,
        phaseName: first.isOwnDetail ? "Personal tasks" : (first.phaseName ?? "Other work"),
        managerName: first.managerName,
        items: [...rows].sort((left, right) => left.wbs.localeCompare(right.wbs, undefined, { numeric: true })),
        lateCount,
        blockedCount,
        needsUpdateCount,
        dueThisWeekCount,
        waitingCount,
        progress: Math.round(rows.reduce((sum, item) => sum + Number(item.percentComplete), 0) / rows.length),
        effort: rows.reduce((sum, item) => sum + Number(item.planManDays || 0), 0),
        nearestDue,
        updatedAt,
        urgency,
      };
    })
    .sort(
      (left, right) => left.urgency - right.urgency || (left.nearestDue ?? "9999-12-31").localeCompare(right.nearestDue ?? "9999-12-31") || Date.parse(left.updatedAt) - Date.parse(right.updatedAt),
    );
}

function groupEstimateWork(assignments: MyEstimateAssignment[], todayIso: string): EstimateWorkGroup[] {
  const grouped = new Map<string, MyEstimateAssignment[]>();
  for (const record of sortAssignmentQueue(assignments.filter(isActionableAssignment), todayIso)) {
    const key = `estimate:${record.estimateId}:${record.revision}`;
    const rows = grouped.get(key);
    if (rows) rows.push(record);
    else grouped.set(key, [record]);
  }
  return [...grouped.entries()]
    .map(([key, rows]) => {
      const first = rows[0]!;
      const lateCount = rows.filter((record) => assignmentUrgency(record, todayIso) === "overdue").length;
      const blockedCount = rows.filter((record) => record.status === "Blocked").length;
      const needsUpdateCount = rows.filter((record) => assignmentUrgency(record, todayIso) === "overdue" || record.status === "Not Started" || quietDays(record.updatedAt) > 5).length;
      const dueThisWeekCount = rows.filter((record) => assignmentUrgency(record, todayIso) === "due-soon").length;
      const nearestDue =
        rows
          .map((record) => record.dueDate ?? record.estimateDueDate)
          .filter((value): value is string => Boolean(value))
          .sort()[0] ?? null;
      const updatedAt = rows.reduce((latest, record) => (Date.parse(record.updatedAt) > Date.parse(latest) ? record.updatedAt : latest), first.updatedAt);
      const urgency = blockedCount ? 0 : lateCount ? 1 : needsUpdateCount ? 2 : dueThisWeekCount ? 3 : 5;
      return {
        key,
        estimateId: first.estimateId,
        estimateNumber: first.estimateNumber,
        revision: first.revision,
        projectName: first.projectName,
        customerName: first.customerName,
        rows,
        lateCount,
        blockedCount,
        needsUpdateCount,
        dueThisWeekCount,
        progress: Math.round(rows.reduce((sum, record) => sum + Number(record.progress), 0) / rows.length),
        nearestDue,
        updatedAt,
        urgency,
      };
    })
    .sort(
      (left, right) => left.urgency - right.urgency || (left.nearestDue ?? "9999-12-31").localeCompare(right.nearestDue ?? "9999-12-31") || Date.parse(left.updatedAt) - Date.parse(right.updatedAt),
    );
}

const estimateGroupMatchesFilter = (group: EstimateWorkGroup, filter: MyWorkFilter, todayIso: string) =>
  group.rows.some((record) => {
    if (filter === "late") return assignmentUrgency(record, todayIso) === "overdue";
    if (filter === "week") return assignmentUrgency(record, todayIso) === "due-soon";
    if (filter === "blocked" || filter === "waiting") return false;
    if (filter === "attention") return assignmentUrgency(record, todayIso) === "overdue" || record.status === "Not Started" || quietDays(record.updatedAt) > 5;
    return true;
  });

const ASSIGNMENT_TONE: Record<string, Parameters<typeof Badge>[0]["tone"]> = { overdue: "red", "due-soon": "amber", "on-track": "blue", none: "slate" };

/**
 * Estimate sections assigned to the signed-in engineer.
 *
 * Project schedule tasks and the estimate ledger are two different queues, and
 * only the first one had a home in My Work. An assigned section used to surface
 * nowhere until somebody had already worked on it, so the engineer had to guess
 * which estimate to open. This panel lists the assignment itself — estimate,
 * discipline, status, due date — with the next step and a direct way in.
 */
function MyEstimateAssignmentsPanel({
  assignments,
  loading,
  error,
  todayIso,
  filter,
  isExpanded,
  onToggle,
  onOpenEstimate,
  onReload,
}: {
  assignments: MyEstimateAssignment[];
  loading: boolean;
  error: string;
  todayIso: string;
  filter: MyWorkFilter;
  isExpanded: (key: string, urgent: boolean) => boolean;
  onToggle: (key: string, current: boolean) => void;
  onOpenEstimate?: ((estimateId: number) => void) | undefined;
  onReload: () => void;
}) {
  const localizeCopy = useStaticCopy();
  const summary = useMemo(() => assignmentQueueSummary(assignments, todayIso), [assignments, todayIso]);
  const groups = useMemo(() => groupEstimateWork(assignments, todayIso).filter((group) => estimateGroupMatchesFilter(group, filter, todayIso)), [assignments, filter, todayIso]);
  return (
    <Panel
      title={localizeCopy("Estimate work")}
      subtitle={localizeCopy("Grouped by Estimate and revision so each job has one clear place to continue.")}
      flush
      actions={
        <button className="btn ghost sm" type="button" disabled={loading} onClick={onReload}>
          <Icon name="refresh" />
          <LocalizedText text={"Refresh"} />
        </button>
      }
    >
      <div className="my-work-filter-row" role="status">
        <span className="my-work-result-count">
          <LocalizedText text={"Assigned to me"} /> <strong>{summary.actionable}</strong>
        </span>
        <span className="my-work-result-count">
          <LocalizedText text={"Not started"} /> <strong>{summary.notStarted}</strong>
        </span>
        <span className="my-work-result-count">
          <LocalizedText text={"Overdue"} /> <strong>{summary.overdue}</strong>
        </span>
        <span className="my-work-result-count">
          <LocalizedText text={"Due this week"} /> <strong>{summary.dueThisWeek}</strong>
        </span>
      </div>
      {error ? <LoadError message={error} retry={onReload} /> : null}
      {loading && !assignments.length ? (
        <LoadingBlock>
          <LocalizedText text={"Loading your estimate assignments…"} />
        </LoadingBlock>
      ) : null}
      {!loading && !groups.length ? (
        <EmptyState
          icon="checkCircle"
          title={localizeCopy("No estimate section is waiting for you")}
          message={localizeCopy("A section appears here as soon as the estimate owner assigns it to you, before any work starts.")}
        />
      ) : null}
      {groups.length ? (
        <div className="estimate-work-groups">
          {groups.map((group) => (
            <EstimateWorkGroupCard
              key={group.key}
              group={group}
              todayIso={todayIso}
              expanded={isExpanded(group.key, group.urgency <= 2)}
              onToggle={() => onToggle(group.key, isExpanded(group.key, group.urgency <= 2))}
              onOpenEstimate={onOpenEstimate}
            />
          ))}
        </div>
      ) : null}
    </Panel>
  );
}

/** A work group's figures on one line; late, blocked and needs-update show only when there are some. */
function WorkGroupMeta({
  count,
  countLabel,
  late,
  blocked,
  needsUpdate,
  effort,
  progress,
  nearestDue,
  updatedAt,
  manager,
}: {
  count: number;
  countLabel: string;
  late: number;
  blocked: number;
  needsUpdate: number;
  effort: number | null;
  progress: number;
  nearestDue: string | null;
  updatedAt: string;
  manager: string | null;
}) {
  return (
    <div className="work-group-metrics">
      <span>
        {count} <LocalizedText text={countLabel} />
      </span>
      {late ? (
        <span className="danger-text">
          {late} <LocalizedText text={"Late"} />
        </span>
      ) : null}
      {blocked ? (
        <span className="warning-text">
          {blocked} <LocalizedText text={"Blocked"} />
        </span>
      ) : null}
      {needsUpdate ? (
        <span>
          {needsUpdate} <LocalizedText text={"Needs update"} />
        </span>
      ) : null}
      {effort !== null ? (
        <span>
          <LocalizedText text={"Estimated effort"} /> {effort || "—"} MD
        </span>
      ) : null}
      <span>
        <LocalizedText text={"Progress"} /> {progress}%
      </span>
      <span>
        <LocalizedText text={"Nearest due"} /> {date(nearestDue)}
      </span>
      <span>
        <LocalizedText text={"Last update"} /> {date(updatedAt)} · {quietDays(updatedAt)} <LocalizedText text={"quiet days"} />
      </span>
      {manager ? (
        <span>
          <LocalizedText text={"PM:"} /> {manager}
        </span>
      ) : null}
    </div>
  );
}

function EstimateWorkGroupCard({
  group,
  todayIso,
  expanded,
  onToggle,
  onOpenEstimate,
}: {
  group: EstimateWorkGroup;
  todayIso: string;
  expanded: boolean;
  onToggle: () => void;
  onOpenEstimate?: ((estimateId: number) => void) | undefined;
}) {
  return (
    <article className={`estimate-work-group urgency-${group.urgency}${expanded ? " expanded" : ""}`}>
      <header className="estimate-work-group-head">
        <button className="schedule-work-group-toggle" type="button" aria-expanded={expanded} aria-controls={`${group.key}-items`} onClick={onToggle}>
          <Icon name={expanded ? "chevronDown" : "chevronRight"} />
          <span className="schedule-work-group-title">
            <span className="estimate-work-reference">
              <Badge tone="slate">
                <LocalizedText text={"Inquiry / Estimate"} />
              </Badge>
              <strong className="mono">{group.estimateNumber}</strong>
              <Badge tone="slate">R{String(group.revision).padStart(2, "0")}</Badge>
            </span>
            <strong className="schedule-work-group-name">{group.projectName}</strong>
            <span className="schedule-work-group-project">{group.customerName}</span>
          </span>
        </button>
        <div className="estimate-work-group-actions">
          {onOpenEstimate ? (
            <button className="btn ghost sm" type="button" onClick={() => onOpenEstimate(group.estimateId)}>
              <Icon name="arrowRight" />
              <LocalizedText text={"Open Estimate"} />
            </button>
          ) : null}
        </div>
      </header>
      <WorkGroupMeta
        count={group.rows.length}
        countLabel="Sections"
        late={group.lateCount}
        blocked={group.blockedCount}
        needsUpdate={group.needsUpdateCount}
        effort={null}
        progress={group.progress}
        nearestDue={group.nearestDue}
        updatedAt={group.updatedAt}
        manager={null}
      />
      {expanded ? (
        <div className="estimate-work-sections" id={`${group.key}-items`}>
          {group.rows.map((record) => {
            const urgency = assignmentUrgency(record, todayIso);
            const next = assignmentNextAction(record);
            return (
              <section className="estimate-work-section" key={record.assignmentId}>
                <div className="estimate-work-section-title">
                  <strong>
                    {record.sectionCode} · <LocalizedText text={sectionName(record.sectionCode)} />
                  </strong>
                  <Badge tone={ASSIGNMENT_TONE[urgency]}>
                    <LocalizedText text={record.status} />
                  </Badge>
                </div>
                <p>
                  <EstimateNextActionDetail record={record} code={next.code} />
                </p>
                <div className="estimate-work-section-meta">
                  <span>{record.role}</span>
                  <span>
                    <LocalizedText text={"Due Date"} /> {date(record.dueDate ?? record.estimateDueDate)}
                  </span>
                  <span>
                    {record.costLineCount} <LocalizedText text={"cost lines"} />
                  </span>
                  <span>{Math.round(record.progress)}%</span>
                </div>
              </section>
            );
          })}
        </div>
      ) : null}
    </article>
  );
}

function EstimateNextActionDetail({ record, code }: { record: MyEstimateAssignment; code: string }) {
  const section = (
    <>
      <strong>
        {record.sectionCode} · <LocalizedText text={sectionName(record.sectionCode)} />
      </strong>{" "}
    </>
  );
  if (code === "waiting-supplier")
    return (
      <>
        {section}
        <LocalizedText text={"is waiting for a supplier price. Follow up on the quotation, then update this section."} />
      </>
    );
  if (code === "waiting-information")
    return (
      <>
        {section}
        <LocalizedText text={"is waiting for information from"} /> {record.estimateOwnerName}.
      </>
    );
  if (code === "first-cost-line")
    return (
      <>
        {section}
        <LocalizedText text={"has no cost line yet. Add the first line in Cost Items."} />
      </>
    );
  if (code === "continue-costing")
    return (
      <>
        {section}
        <LocalizedText text={"has"} /> {record.costLineCount} <LocalizedText text={"cost lines at"} /> {Math.round(record.progress)}%.{" "}
        <LocalizedText text={"Continue costing and update the section status."} />
      </>
    );
  return <LocalizedText text={assignmentNextAction(record).detail} />;
}

/** Loads the caller's estimate assignments; the API returns only their own rows. */
function useMyEstimateAssignments(enabled: boolean) {
  const [assignments, setAssignments] = useState<MyEstimateAssignment[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError("");
    try {
      setAssignments(await listMyEstimateAssignments({ includeClosed: true }));
    } catch (requestError) {
      setError(toError(requestError));
    } finally {
      setLoading(false);
    }
  }, [enabled]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  return {
    assignments,
    loading,
    error,
    reload: () => {
      void load();
    },
  };
}

export function ProductionMyWork({
  bootstrap,
  notify,
  openProjectSchedule,
  openEstimate,
  onMyWorkUrgentCountChange,
  newAssignmentCount = 0,
  onNewAssignmentChanged,
  openCrmOpportunity,
  openIssueBatch,
  relatedLinks,
}: ProductionPlanningProps) {
  const localizeCopy = useStaticCopy();
  const uiText = useUiText();
  const changeWords = useChangeWords(bootstrap.team);
  const hasProgressPermission = bootstrap.permissions.includes("schedule.progress");
  const hasReadPermission = bootstrap.permissions.includes("schedule.read");
  const allowed = hasProgressPermission && hasReadPermission;
  const [items, setItems] = useState<MyWorkItem[]>([]);
  const [updates, setUpdates] = useState<MyWorkUpdate[]>([]);
  const [loading, setLoading] = useState(allowed);
  const [error, setError] = useState("");
  // My week opens first (owner decision 2026-11-23): the calendar is where the week is planned and its hours confirmed.
  const [tab, setTab] = useState<MyWorkTab>("week");
  const [saving, setSaving] = useState<Set<number>>(() => new Set());
  const [requestFor, setRequestFor] = useState<MyWorkItem | null>(null);
  const [inquiryWork, setInquiryWork] = useState<ResourceTask[]>([]);
  const [inquirySaving, setInquirySaving] = useState<number | null>(null);
  // The dialog saves against the row it opened on; the latest row is offered only after its own conflict.
  const [editingFor, setEditingFor] = useState<MyWorkItem | null>(null);
  const editingLatest = editingFor ? (items.find((item) => item.taskId === editingFor.taskId) ?? null) : null;
  const [personalTaskFor, setPersonalTaskFor] = useState<{ parentId: number | null } | null>(null);
  const [taskFilter, setTaskFilter] = useState<MyWorkFilter>("open");
  const [sourceFilter, setSourceFilter] = useState<MyWorkSource>("all");
  const pickTab = (nextTab: MyWorkTab) => {
    setTab(nextTab);
    setWorkDetailKey(null);
    if (!MY_WORK_SOURCE_AVAILABILITY[nextTab].includes(sourceFilter)) setSourceFilter("all");
  };
  const [expandedGroups, setExpandedGroups] = useState<MyWorkExpansion>({});
  const [expansionReady, setExpansionReady] = useState(false);
  const expansionOwner = useRef("");
  // The chosen sort is remembered per user, like the expanded groups.
  const sortStorageKey = `tomas-tech-my-work-sort:${bootstrap.user.id}`;
  const [taskSort, setTaskSortState] = useState<MyWorkSort>(() => {
    try {
      const stored = window.localStorage.getItem(sortStorageKey);
      return stored === "due" || stored === "project" ? stored : "priority";
    } catch {
      return "priority";
    }
  });
  const setTaskSort = (next: MyWorkSort) => {
    setTaskSortState(next);
    try {
      window.localStorage.setItem(sortStorageKey, next);
    } catch {
      /* The sort is a convenience when storage is blocked. */
    }
  };
  const [workDetailKey, setWorkDetailKey] = useState<string | null>(null);
  const [taskSearch, setTaskSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  /* Estimate assignments are read on their own permission and their own request:
     an engineer without schedule rights still has to find the sections they own. */
  const estimateQueue = useMyEstimateAssignments(bootstrap.permissions.includes("estimate.read"));
  const todayIso = isoToday();
  const expansionStorageKey = `tomas-tech-my-work-groups:${bootstrap.user.id}`;
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const stored = window.localStorage.getItem(expansionStorageKey);
        expansionOwner.current = expansionStorageKey;
        setExpandedGroups(parseMyWorkExpansion(stored));
      } catch {
        setExpandedGroups({});
      }
      setExpansionReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [expansionStorageKey]);
  useEffect(() => {
    if (!expansionReady || expansionOwner.current !== expansionStorageKey) return;
    try {
      window.localStorage.setItem(expansionStorageKey, JSON.stringify(expandedGroups));
    } catch {
      /* Expansion preferences are optional when storage is blocked. */
    }
  }, [expandedGroups, expansionReady, expansionStorageKey]);
  const isGroupExpanded = useCallback((key: string, urgent: boolean) => expandedGroups[key] ?? urgent, [expandedGroups]);
  const toggleGroup = useCallback((key: string, current: boolean) => {
    setExpandedGroups((values) => ({ ...values, [key]: !current }));
  }, []);
  const estimateAssignmentsPanel =
    bootstrap.permissions.includes("estimate.read") && (sourceFilter === "all" || sourceFilter === "estimate") && taskFilter !== "blocked" && taskFilter !== "waiting" ? (
      <MyEstimateAssignmentsPanel
        assignments={estimateQueue.assignments}
        loading={estimateQueue.loading}
        error={estimateQueue.error}
        todayIso={todayIso}
        filter={taskFilter}
        isExpanded={isGroupExpanded}
        onToggle={toggleGroup}
        onOpenEstimate={openEstimate}
        onReload={estimateQueue.reload}
      />
    ) : null;

  // Only the newest reload may land: a quick save starts one in the background, and an older one
  // finishing later must not bring back the values (and row version) the save just replaced.
  const loadSequence = useRef(0);
  const load = useCallback(async () => {
    if (!allowed) return;
    const request = ++loadSequence.current;
    setLoading(true);
    setError("");
    try {
      const [loadedItems, loadedUpdates, loadedInquiryWork] = await Promise.all([
        apiRequest<MyWorkItem[]>("/api/v1/me/work"),
        apiRequest<MyWorkUpdate[]>("/api/v1/me/work/updates"),
        // Approved Inquiry / Estimate tasks have no schedule row, so /me/work never lists them; after
        // acknowledgment they are worked here. A failure leaves them out rather than failing My Work.
        apiRequest<PagedResult<ResourceTask>>("/api/v1/resource-tasks?mine=true&filter=Approved&source=estimate&pageSize=100").catch(() => null),
      ]);
      if (request !== loadSequence.current) return;
      setItems(loadedItems);
      setUpdates(loadedUpdates);
      setInquiryWork((loadedInquiryWork?.items ?? []).filter((task) => task.acknowledgedAt && !task.scheduleTaskId && task.status !== "Done"));
    } catch (requestError) {
      if (request === loadSequence.current) setError(toError(requestError));
    } finally {
      if (request === loadSequence.current) setLoading(false);
    }
  }, [allowed]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  // Rows without a PIC are listed for any member to update, but they are nobody's own work: the counts stay personal.
  const assignedItems = useMemo(() => items.filter((item) => !item.unassigned), [items]);
  const open = useMemo(() => assignedItems.filter((item) => item.status !== "Done"), [assignedItems]);
  const actionableOpen = useMemo(() => open.filter((item) => item.canUpdate), [open]);
  const needsUpdate = useMemo(() => actionableOpen.filter(workNeedsUpdate), [actionableOpen]);
  const dueThisWeek = useMemo(
    () =>
      actionableOpen.filter((item) => {
        const days = daysFromToday(workEffectiveFinish(item));
        return days !== null && days >= 0 && days <= 7;
      }),
    [actionableOpen],
  );
  const waiting = useMemo(() => assignedItems.filter((item) => item.pendingRequest), [assignedItems]);
  const actionableEstimateAssignments = useMemo(() => estimateQueue.assignments.filter(isActionableAssignment), [estimateQueue.assignments]);
  const lateEstimateAssignments = useMemo(() => actionableEstimateAssignments.filter((record) => assignmentUrgency(record, todayIso) === "overdue"), [actionableEstimateAssignments, todayIso]);
  const dueEstimateAssignments = useMemo(() => actionableEstimateAssignments.filter((record) => assignmentUrgency(record, todayIso) === "due-soon"), [actionableEstimateAssignments, todayIso]);
  const estimateAssignmentsNeedingUpdate = useMemo(
    () => actionableEstimateAssignments.filter((record) => assignmentUrgency(record, todayIso) === "overdue" || record.status === "Not Started" || quietDays(record.updatedAt) > 5),
    [actionableEstimateAssignments, todayIso],
  );
  const projectOptions = useMemo(() => Array.from(new Map(items.map((item) => [String(item.projectId), `${item.projectNo} · ${item.projectName}`])).entries()), [items]);
  const personalTaskParents = useMemo(() => items.filter(offersPersonalTask), [items]);
  const visibleScheduleItems = useMemo(() => {
    const needle = taskSearch.trim().toLocaleLowerCase();
    return items.filter((item) => {
      if (item.status === "Done") return false;
      if (sourceFilter === "estimate" || sourceFilter === "service") return false;
      if (sourceFilter === "project" && item.isOwnDetail) return false;
      if (sourceFilter === "personal" && !item.isOwnDetail) return false;
      if (projectFilter !== "all" && String(item.projectId) !== projectFilter) return false;
      if (needle && ![item.projectNo, item.projectName, item.wbs, item.name, item.phaseName ?? "", item.status].some((value) => value.toLocaleLowerCase().includes(needle))) return false;
      return true;
    });
  }, [items, projectFilter, sourceFilter, taskSearch]);
  const scheduleGroups = useMemo(() => {
    const groups = groupScheduleWork(visibleScheduleItems.filter((item) => !item.unassigned)).filter((group) => group.items.some((item) => matchesWorkFilter(item, taskFilter)));
    if (taskSort === "project")
      return [...groups].sort((left, right) => `${left.projectNo}:${left.phaseWbs ?? ""}`.localeCompare(`${right.projectNo}:${right.phaseWbs ?? ""}`, undefined, { numeric: true }));
    if (taskSort === "due") return [...groups].sort((left, right) => (left.nearestDue ?? "9999-12-31").localeCompare(right.nearestDue ?? "9999-12-31"));
    return groups;
  }, [taskFilter, taskSort, visibleScheduleItems]);
  const unassignedGroups = useMemo(
    () => groupScheduleWork(visibleScheduleItems.filter((item) => item.unassigned)).map((group) => ({ ...group, key: `unassigned:${group.key}` })),
    [visibleScheduleItems],
  );
  const visibleEstimateGroups = useMemo(() => {
    if (sourceFilter !== "all" && sourceFilter !== "estimate") return [];
    if (projectFilter !== "all") return [];
    const needle = taskSearch.trim().toLocaleLowerCase();
    return groupEstimateWork(estimateQueue.assignments, todayIso)
      .filter((group) => estimateGroupMatchesFilter(group, taskFilter, todayIso))
      .filter((group) => !needle || [group.estimateNumber, group.projectName, group.customerName].some((value) => value.toLocaleLowerCase().includes(needle)));
  }, [estimateQueue.assignments, projectFilter, sourceFilter, taskFilter, taskSearch, todayIso]);
  const activeWorkGroups = useMemo(() => {
    const groups = [...scheduleGroups.map((group) => ({ kind: "schedule" as const, group })), ...visibleEstimateGroups.map((group) => ({ kind: "estimate" as const, group }))];
    return sortMyWorkGroups(groups, taskSort, (entry) => {
      return entry.kind === "schedule" ? `${entry.group.projectNo}:${entry.group.phaseWbs ?? ""}` : entry.group.estimateNumber;
    });
  }, [scheduleGroups, taskSort, visibleEstimateGroups]);
  const visibleUpdates = updates.filter(historyShown);
  const activeLoading = loading || ((sourceFilter === "all" || sourceFilter === "estimate") && estimateQueue.loading);
  const activeEstimateError = sourceFilter === "all" || sourceFilter === "estimate" ? estimateQueue.error : "";

  useEffect(() => {
    onMyWorkUrgentCountChange?.(needsUpdate.length);
  }, [needsUpdate.length, onMyWorkUrgentCountChange]);

  const saveProgress = useCallback(
    async (item: MyWorkItem, input: MyWorkProgressInput, message: string) => {
      setSaving((current) => new Set(current).add(item.taskId));
      try {
        const saved = await apiRequest<{ rowVersion: string }>(`/api/v1/schedule/tasks/${item.taskId}/updates`, {
          method: "POST",
          body: JSON.stringify({ scheduleVersion: item.scheduleVersion, rowVersion: item.rowVersion, ...input }),
        });
        // Show the saved values at once; the reload behind it brings the server's derived flags and times.
        loadSequence.current += 1;
        setItems((current) => current.map((entry) => (entry.taskId === item.taskId ? { ...entry, ...input, rowVersion: saved.rowVersion } : entry)));
        notify(message);
        void load();
      } catch (requestError) {
        if (isConcurrencyConflict(requestError)) {
          notify(`${item.projectNo} · ${item.wbs} changed by another user; reloaded the latest data`);
          await load();
        } else {
          setError(toError(requestError));
        }
      } finally {
        setSaving((current) => {
          const next = new Set(current);
          next.delete(item.taskId);
          return next;
        });
      }
    },
    [load, notify],
  );

  // Resource-task progress (no schedule row): the same one-click control, saved against the task's row version.
  // The saved task replaces the card at once, so a second click sends the new row version; the error of a
  // refused save stays on screen because only a success or a conflict reloads.
  const saveInquiryProgress = useCallback(
    async (task: ResourceTask, patch: Partial<MyWorkProgressInput>, message: string) => {
      setInquirySaving(task.id);
      try {
        const saved = await apiRequest<ResourceTask>(`/api/v1/resource-tasks/${task.id}/progress`, {
          method: "POST",
          body: JSON.stringify({
            rowVersion: task.rowVersion,
            percentComplete: Number(task.percentComplete),
            status: task.status,
            actualStart: task.actualStart,
            actualFinish: task.actualFinish,
            forecastFinish: null,
            remark: null,
            ...patch,
          }),
        });
        loadSequence.current += 1;
        setInquiryWork((current) =>
          current.map((entry) =>
            entry.id === task.id
              ? {
                  ...entry,
                  percentComplete: saved.percentComplete,
                  status: saved.status,
                  actualStart: saved.actualStart,
                  actualFinish: saved.actualFinish,
                  rowVersion: saved.rowVersion,
                  updatedAt: saved.updatedAt,
                }
              : entry,
          ),
        );
        notify(message);
        void load();
      } catch (requestError) {
        if (isConcurrencyConflict(requestError)) {
          notify(`${task.reference} · ${uiText("Plan.changedReloaded")}`);
          await load();
        } else {
          setError(toError(requestError));
        }
      } finally {
        setInquirySaving(null);
      }
    },
    [load, notify, uiText],
  );

  const patchProgress = useCallback(
    (item: MyWorkItem, patch: Partial<MyWorkProgressInput>, message: string) => {
      const input: MyWorkProgressInput = {
        percentComplete: Number(item.percentComplete),
        status: item.status,
        actualStart: item.actualStart,
        actualFinish: item.actualFinish,
        forecastFinish: item.forecastFinish,
        remark: item.remark ?? "",
        ...patch,
      };
      void saveProgress(item, input, message);
    },
    [saveProgress],
  );

  if (!allowed) {
    if (bootstrap.permissions.includes("crm.read")) return <CrmMyWork openOpportunity={openCrmOpportunity} />;
    const missing = [!hasProgressPermission ? "schedule.progress" : "", !hasReadPermission ? "schedule.read" : ""].filter(Boolean).join(" + ");
    return (
      <>
        <PageHeader eyebrow="PERSONAL WORKSPACE" title={uiText("My Work")} subtitle={uiText("Schedule work assigned to the signed-in user")} />
        <PermissionNotice permission={missing} message={uiText("Ask an administrator for Schedule read and progress permissions.")} />
        {estimateAssignmentsPanel}
      </>
    );
  }

  // One summary bar (pegasus-design C.2): every cell counts and sets the filter it names.
  const summaryCells: { id: MyWorkFilter; label: string; value: number; tone?: "red" | "amber" | "violet" }[] = [
    { id: "open", label: "All open", value: open.length + actionableEstimateAssignments.length },
    { id: "late", label: "Late", value: actionableOpen.filter(workIsLate).length + lateEstimateAssignments.length, tone: "red" },
    { id: "blocked", label: "Blocked", value: actionableOpen.filter((item) => item.status === "Blocked").length, tone: "amber" },
    { id: "attention", label: "Needs update", value: needsUpdate.length + estimateAssignmentsNeedingUpdate.length },
    { id: "week", label: "Due this week", value: dueThisWeek.length + dueEstimateAssignments.length },
    { id: "waiting", label: "Awaiting the PM", value: waiting.length, tone: "violet" },
  ];
  const sourceOptions = MY_WORK_SOURCE_OPTIONS.filter((option) => MY_WORK_SOURCE_AVAILABILITY[tab].includes(option.id));
  const activeList = tab === "active";
  const scheduleList = activeList || tab === "unassigned";
  const canFollowUp = bootstrap.permissions.includes("crm.read");
  const groupRows = tab === "unassigned" ? unassignedGroups.map((group) => ({ kind: "schedule" as const, group })) : activeWorkGroups;
  const selectedGroup = groupRows.find((entry) => entry.group.key === workDetailKey);
  const selectedInquiry = inquiryWork.find((task) => `inquiry:${task.id}` === workDetailKey);
  const tableKey = JSON.stringify([tab, taskFilter, sourceFilter, projectFilter, taskSearch, taskSort]);
  const closeWorkDetail = () => setWorkDetailKey(null);
  const openWorkDetail = (key: string, title: string, reference: string) => (
    <button type="button" className="my-work-table-link" data-guide="work.group" onClick={() => setWorkDetailKey(key)}>
      <strong>{title}</strong>
      <small>{reference}</small>
    </button>
  );
  const deletePersonalTask = async (item: MyWorkItem) => {
    if (!(await confirmDialog(`${localizeCopy("Delete your task")} “${item.name}”?`, { danger: true }))) return;
    setSaving((current) => new Set(current).add(item.taskId));
    try {
      await apiRequest(`/api/v1/schedule/tasks/${item.taskId}/details`, {
        method: "DELETE",
        body: JSON.stringify({ scheduleVersion: item.scheduleVersion, rowVersion: item.rowVersion }),
      });
      notify(`${item.wbs} ${localizeCopy("deleted")}`);
      await load();
    } catch (requestError) {
      setError(toError(requestError));
    } finally {
      setSaving((current) => {
        const next = new Set(current);
        next.delete(item.taskId);
        return next;
      });
    }
  };

  return (
    <div className="pg-skin my-work-pg my-work-workspace" data-work-tab={tab}>
      {/* One header row (owner 2026-11-23): title, a line on what the tab is for, related links, and the tab's own actions. */}
      <PageHeader
        title={uiText("My Work")}
        subtitle={
          tab === "week" ? uiText("MyWeek.subtitle") : uiText("You update the tasks assigned to you. Dates and scope belong to the project manager — use Request more days when you need a change.")
        }
        actions={
          <>
            {newAssignmentCount > 0 && tab !== "new" ? (
              <button className="btn default" type="button" data-guide="work.newCard" onClick={() => pickTab("new")}>
                <Icon name="bell" /> {uiText("MyWork.newBadge").replace("{n}", String(newAssignmentCount))}
              </button>
            ) : null}
            {relatedLinks ? (
              <details className="my-work-links">
                <summary className="btn ghost">
                  {uiText("MyWork.related")} <Icon name="chevronDown" />
                </summary>
                <div className="my-work-links-menu">{relatedLinks}</div>
              </details>
            ) : null}
            {ASSIGNED_TABS.includes(tab) ? (
              <>
                <button
                  className="btn primary"
                  type="button"
                  disabled={loading || !personalTaskParents.length}
                  title={localizeCopy(personalTaskParents.length ? "Add work inside an eligible assigned schedule task" : "No eligible assigned schedule task is available")}
                  onClick={() => setPersonalTaskFor({ parentId: null })}
                >
                  <Icon name="plus" />
                  <LocalizedText text={"Add Personal Task"} />
                </button>
                <button
                  className="btn ghost"
                  type="button"
                  disabled={loading || estimateQueue.loading}
                  onClick={() => {
                    void load();
                    estimateQueue.reload();
                  }}
                >
                  <Icon name="refresh" />
                  <LocalizedText text={"Refresh"} />
                </button>
              </>
            ) : null}
          </>
        }
      />
      <Tabs<MyWorkTop>
        active={ASSIGNED_TABS.includes(tab) ? "assigned" : (tab as MyWorkTop)}
        onChange={(next) => pickTab(next === "assigned" ? "active" : next)}
        tabs={[
          { id: "week", label: "MyWeek.tab" },
          { id: "assigned", label: "MyWork.assignedTab", count: newAssignmentCount + open.length + actionableEstimateAssignments.length },
          { id: "updates", label: "My Updates", count: updates.length },
          // Task doc 3.6: an outside supplier's people per day, for the rows this person looks after.
          { id: "vendor", label: "Vendor.tab" },
        ]}
      />
      {ASSIGNED_TABS.includes(tab) ? (
        <div className="my-work-subtabs" data-guide="work.views">
          <Tabs<MyWorkTab>
            active={tab}
            onChange={pickTab}
            tabs={[
              { id: "active", label: "My Active Work", count: open.length + actionableEstimateAssignments.length },
              { id: "new", label: "New Assignments", count: newAssignmentCount },
              { id: "queue", label: "WorkQueue.myTab" },
              { id: "unassigned", label: "No PIC" },
              { id: "inquiry", label: "MyWork.inquiryWork", count: inquiryWork.length },
              ...(canFollowUp ? [{ id: "followup" as const, label: "Follow-up" }] : []),
              { id: "issues", label: "Issues.myTitle" },
            ]}
          />
        </div>
      ) : null}
      {activeList ? (
        <div className="pg-summary my-work-summary" role="group" aria-label={localizeCopy("Task overview")} data-guide="work.summary">
          {summaryCells.map((cell) => (
            <button
              key={cell.id}
              type="button"
              className={`pg-cell${cell.tone && cell.value ? ` ${cell.tone}` : ""}`}
              aria-pressed={tab === "active" && taskFilter === cell.id}
              onClick={() => {
                setTab("active");
                setSourceFilter("all");
                setTaskFilter(cell.id);
              }}
            >
              <span className="pg-cell-label">
                <LocalizedText text={cell.label} />
              </span>
              <span className="pg-cell-value">{cell.value}</span>
            </button>
          ))}
        </div>
      ) : null}
      {sourceOptions.length > 1 || scheduleList ? (
        <div className="toolbar my-work-toolbar">
          {sourceOptions.length > 1 ? (
            <label className="select-field my-work-source">
              <span className="sr-only">
                <LocalizedText text={"Filter by source"} />
              </span>
              <select
                value={sourceFilter}
                aria-label={localizeCopy("Filter by source")}
                onChange={(event) => {
                  const next = event.target.value as MyWorkSource;
                  setSourceFilter(next);
                  if (next === "estimate") setProjectFilter("all");
                }}
              >
                {sourceOptions.map((option) => (
                  <option key={option.id} value={option.id}>
                    {localizeCopy(option.id === "all" ? "MyWork.allSources" : option.label)}
                  </option>
                ))}
              </select>
              <Icon name="chevronDown" />
            </label>
          ) : null}
          {scheduleList && sourceFilter !== "estimate" ? (
            <label className="select-field my-work-project-filter">
              <span className="sr-only">
                <LocalizedText text={"Project"} />
              </span>
              <select value={projectFilter} onChange={(event) => setProjectFilter(event.target.value)} aria-label={localizeCopy("Project")}>
                <option value="all">{localizeCopy("All projects")}</option>
                {projectOptions.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
              <Icon name="chevronDown" />
            </label>
          ) : null}
          {activeList ? (
            <label className="select-field my-work-sort">
              <span className="sr-only">
                <LocalizedText text={"Sort tasks"} />
              </span>
              <select value={taskSort} onChange={(event) => setTaskSort(event.target.value as MyWorkSort)} aria-label={localizeCopy("Sort tasks")}>
                <option value="priority">{localizeCopy("Priority first")}</option>
                <option value="due">{localizeCopy("Due date")}</option>
                <option value="project">{localizeCopy("Project & WBS")}</option>
              </select>
              <Icon name="chevronDown" />
            </label>
          ) : null}
          {scheduleList ? <SearchInput link="q" value={taskSearch} onChange={setTaskSearch} placeholder="Search project, WBS or task…" /> : null}
          {scheduleList && (taskSearch || projectFilter !== "all" || sourceFilter !== "all" || (activeList && taskFilter !== "open")) ? (
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => {
                setTaskSearch("");
                setProjectFilter("all");
                setSourceFilter("all");
                setTaskFilter("open");
              }}
            >
              {uiText("Clear filters")}
            </button>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <LoadError
          message={error}
          retry={() => {
            void load();
          }}
        />
      ) : null}

      <div className="my-work-workspace-body">
        {tab === "week" ? <MyWeek notify={notify} /> : null}
        {tab === "vendor" ? <VendorWork notify={notify} /> : null}
        {tab === "new" ? (
          <ResourceTaskWorkspace
            bootstrap={bootstrap}
            notify={notify}
            mine
            initialFilter="Acknowledgment"
            variant="new-assignments"
            sourceFilter={sourceFilter}
            isGroupExpanded={isGroupExpanded}
            onToggleGroup={toggleGroup}
            openProjectSchedule={openProjectSchedule}
            onViewActive={() => pickTab("active")}
            onChanged={() => {
              void load();
              onNewAssignmentChanged?.();
            }}
          />
        ) : null}

        {tab === "followup" && canFollowUp ? <CrmMyWork openOpportunity={openCrmOpportunity} /> : null}
        {tab === "issues" ? <MyIssuesPanel notify={notify} openIssueBatch={openIssueBatch} /> : null}
        {tab === "active" || tab === "unassigned" ? (
          <Panel
            title={tab === "active" ? (taskFilter === "attention" ? "Needs your update" : "My Active Work") : "MyWork.unassignedTitle"}
            subtitle={tab === "unassigned" ? "MyWork.unassignedHint" : undefined}
            flush
          >
            {tab === "active" && activeEstimateError ? <LoadError message={activeEstimateError} retry={estimateQueue.reload} /> : null}
            <MyWorkTable
              key={tableKey}
              label={tab === "active" ? "My Active Work" : "MyWork.unassignedTitle"}
              columns={["Task", "Type", "Status", "Due date", "Progress"]}
              empty={tab === "active" ? "No work groups match these filters" : "MyWork.noUnassigned"}
              loading={tab === "active" ? activeLoading : loading}
              rows={groupRows.map((entry) => {
                const { group } = entry;
                const status = group.blockedCount ? "Blocked" : group.lateCount ? "Late" : group.needsUpdateCount ? "Needs update" : "MyWork.openGroup";
                const tone = group.blockedCount ? "amber" : group.lateCount ? "red" : group.needsUpdateCount ? "blue" : "slate";
                const type = entry.kind === "estimate" ? "Inquiry / Estimate" : entry.group.source === "personal" ? "Personal" : "Project";
                const reference =
                  entry.kind === "estimate"
                    ? `${entry.group.estimateNumber} · ${entry.group.customerName}`
                    : [entry.group.projectNo, entry.group.projectName, entry.group.phaseWbs && `WBS ${entry.group.phaseWbs}`].filter(Boolean).join(" · ");
                return {
                  key: group.key,
                  cells: [
                    openWorkDetail(group.key, entry.kind === "estimate" ? entry.group.projectName : uiText(entry.group.phaseName), reference),
                    <Badge key="type" tone="slate">
                      {uiText(type)}
                    </Badge>,
                    <Badge key="status" tone={tone}>
                      {uiText(status)}
                    </Badge>,
                    date(group.nearestDue),
                    <ProgressCell key="progress" value={group.progress} />,
                  ],
                };
              })}
            />
          </Panel>
        ) : null}
        {tab === "inquiry" ? (
          <Panel title="MyWork.inquiryWork" flush>
            <MyWorkTable
              label="MyWork.inquiryWork"
              columns={["Task", "Status", "Due date", "Progress"]}
              empty="MyWork.noInquiryWork"
              loading={loading}
              rows={inquiryWork.map((task) => ({
                key: String(task.id),
                cells: [
                  openWorkDetail(`inquiry:${task.id}`, task.title, `${task.reference} · ${task.sourceTitle}`),
                  <Badge key="status" tone={task.status === "Blocked" ? "amber" : "slate"}>
                    {uiText(task.status)}
                  </Badge>,
                  date(task.end),
                  <ProgressCell key="progress" value={Number(task.percentComplete)} />,
                ],
              }))}
            />
          </Panel>
        ) : null}

        {tab === "queue" ? <MyWorkQueue bootstrap={bootstrap} notify={notify} openProjectSchedule={openProjectSchedule} openEstimate={openEstimate} openIssueBatch={openIssueBatch} /> : null}
        {tab === "updates" ? (
          <Panel title={uiText("My Updates")} subtitle={uiText("What you reported, in order")} flush>
            <MyWorkTable
              label="My Updates"
              columns={["Task", "MyWork.updateDetail", "Last update"]}
              empty="No update yet."
              loading={loading}
              rows={visibleUpdates.map((entry) => {
                const change = changeWords(entry);
                return {
                  key: String(entry.id),
                  cells: [
                    <div key="task" className="my-work-table-name">
                      <strong>{entry.taskName ?? entry.projectName}</strong>
                      <small>
                        {entry.projectNo}
                        {entry.wbs ? ` · WBS ${entry.wbs}` : ""}
                      </small>
                    </div>,
                    <div key="detail">
                      {entry.field === "request" || entry.requestDays > 0 ? (
                        <>
                          <LocalizedText text={"Requested"} /> {entry.requestDays} <LocalizedText text={"more days"} /> · <LocalizedText text={entry.answer ?? "waiting"} />
                        </>
                      ) : (
                        <>
                          {change.label}
                          {change.detail ? `: ${change.detail}` : ""}
                        </>
                      )}
                      {historyReason(entry)}
                      {entry.answerNote ? ` · PM: “${entry.answerNote}”` : ""}
                    </div>,
                    dateTime(entry.occurredAt),
                  ],
                };
              })}
            />
          </Panel>
        ) : null}
      </div>

      {selectedGroup ? (
        <Drawer title={selectedGroup.kind === "estimate" ? selectedGroup.group.projectName : selectedGroup.group.phaseName} onClose={closeWorkDetail} width={760}>
          {selectedGroup.kind === "estimate" ? (
            <EstimateWorkGroupCard group={selectedGroup.group} todayIso={todayIso} expanded onToggle={closeWorkDetail} onOpenEstimate={openEstimate} />
          ) : (
            <ProductionScheduleWorkGroup
              group={selectedGroup.group}
              expanded
              onToggle={closeWorkDetail}
              saving={saving}
              notify={notify}
              patchProgress={patchProgress}
              openProjectSchedule={openProjectSchedule}
              onEdit={setEditingFor}
              onRequest={setRequestFor}
              onAdd={(item) => setPersonalTaskFor({ parentId: item.taskId })}
              onDelete={deletePersonalTask}
            />
          )}
        </Drawer>
      ) : null}
      {selectedInquiry ? (
        <Drawer title={selectedInquiry.title} subtitle={`${selectedInquiry.reference} · ${selectedInquiry.sourceTitle}`} onClose={closeWorkDetail}>
          <p className="muted">
            {date(selectedInquiry.start)} → {date(selectedInquiry.end)}
            {selectedInquiry.manDays === null ? "" : ` · ${selectedInquiry.manDays} ${uiText("estimated man-days")}`}
          </p>
          <QuickProgressControls
            target={{
              key: `rt:${selectedInquiry.id}`,
              wbs: selectedInquiry.reference,
              percentComplete: Number(selectedInquiry.percentComplete),
              status: selectedInquiry.status,
              actualStart: selectedInquiry.actualStart,
              actualFinish: selectedInquiry.actualFinish,
              forecastFinish: null,
              planFinish: selectedInquiry.end,
              remark: null,
              updatedAt: selectedInquiry.updatedAt,
            }}
            editable={inquirySaving === null}
            taskNotes={false}
            notify={notify}
            onPatch={(patch, message) => {
              void saveInquiryProgress(selectedInquiry, patch, message);
            }}
          />
        </Drawer>
      ) : null}
      {requestFor ? (
        <ProductionRequestDaysModal
          item={requestFor}
          onClose={() => setRequestFor(null)}
          onSubmitted={async () => {
            setRequestFor(null);
            notify(localizeCopy("Request sent to the project manager"));
            await load();
          }}
        />
      ) : null}
      {editingFor ? (
        <ProgressModal
          target={{ ...editingFor, remark: workUserNote(editingFor.remark), originalRemark: editingFor.remark }}
          latestRowVersion={editingLatest?.rowVersion}
          onClose={() => setEditingFor(null)}
          onConflict={load}
          onSubmit={async (input, rowVersion) => {
            await apiRequest(`/api/v1/schedule/tasks/${editingFor.taskId}/updates`, {
              method: "POST",
              body: JSON.stringify({ scheduleVersion: editingFor.scheduleVersion, rowVersion, ...input }),
            });
            notify(`${editingFor.wbs} ${localizeCopy("progress updated")}`);
            await load();
          }}
        />
      ) : null}
      {personalTaskFor ? (
        <ProductionPersonalTaskModal
          items={personalTaskParents}
          initialParentId={personalTaskFor.parentId}
          onClose={() => setPersonalTaskFor(null)}
          onCreated={async () => {
            setPersonalTaskFor(null);
            notify(localizeCopy("Your personal task was added to the live schedule"));
            await load();
          }}
        />
      ) : null}
    </div>
  );
}

type QuickProgressTarget = {
  key: string;
  wbs: string;
  percentComplete: number;
  status: string;
  actualStart: string | null;
  actualFinish: string | null;
  forecastFinish: string | null;
  planFinish: string | null;
  remark: string | null;
  updatedAt: string;
};

/**
 * The one-click progress control, on every My Work card and in the plan's task drawer: the percent
 * strip, the status, a forecast once the task is late, and the note. Choosing Blocked without a note
 * asks for the reason in place and saves once. Rules: percentChangePatch / statusChangePatch in lib/my-work.ts.
 * `taskNotes={false}` is for a row that keeps no note or forecast (a Resource Plan task without a schedule
 * row): those inputs are left out, and a Blocked row changes status first, since the API asks for the
 * blocking reason again on every save and the row has none to send.
 */
function QuickProgressControls({
  target,
  editable,
  notify,
  onPatch,
  extra,
  taskNotes = true,
}: {
  target: QuickProgressTarget;
  editable: boolean;
  notify: (message: string) => void;
  onPatch: (patch: Partial<MyWorkProgressInput>, message: string) => void;
  extra?: ReactNode;
  taskNotes?: boolean;
}) {
  const localizeCopy = useStaticCopy();
  const uiText = useUiText();
  const today = isoToday();
  const userNote = workUserNote(target.remark);
  const percent = Number(target.percentComplete);
  const [blockedReason, setBlockedReason] = useState<string | null>(null);
  const late = isLateAgainstPlan(target, today);
  const saveBlocked = () => {
    const reason = blockedReason?.trim() ?? "";
    if (!reason) return;
    const patch = statusChangePatch(target, "Blocked", today);
    setBlockedReason(null);
    if (patch) onPatch({ ...patch, remark: reason }, `${target.wbs} ${localizeCopy("status changed to")} ${localizeCopy("Blocked")}`);
  };
  return (
    <div className="quick-controls">
      <div className="pct-strip" role="group" aria-label={uiText("Percent done")} data-guide="work.percent">
        {[0, 25, 50, 75, 100].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={percent === value}
            disabled={!editable || (target.status === "Done" && value !== 100) || (target.status === "Blocked" && (value === 100 || !taskNotes))}
            className={percent === value ? "on" : undefined}
            onClick={async () => {
              const patch = percentChangePatch(target, value, today);
              if (!patch) return;
              if (
                needsZeroProgressFinishConfirmation(percent, value === 100 ? "Done" : target.status) &&
                !(await confirmDialog(localizeCopy("This task is at 0%. Confirm that the work is complete and finish it today?")))
              )
                return;
              onPatch(patch, `${target.wbs} ${localizeCopy("progress updated to")} ${value}%`);
            }}
          >
            {value}
          </button>
        ))}
      </div>
      <select
        disabled={!editable}
        value={target.status}
        aria-label={uiText("Status")}
        data-guide="work.status"
        onChange={async (event) => {
          const status = event.target.value;
          if (status === "Done" && !canFinishWork(target.status)) return;
          if (needsZeroProgressFinishConfirmation(percent, status) && !(await confirmDialog(localizeCopy("This task is at 0%. Confirm that the work is complete and finish it today?")))) return;
          if (status === "Blocked" && !userNote.trim()) {
            setBlockedReason("");
            return;
          }
          const patch = statusChangePatch(target, status, today);
          if (patch) onPatch(patch, `${target.wbs} ${localizeCopy("status changed to")} ${localizeCopy(status)}`);
        }}
      >
        <option value={"Not Started"}>
          <LocalizedText text={"Not Started"} />
        </option>
        <option value={"In Progress"}>
          <LocalizedText text={"In Progress"} />
        </option>
        <option value={"Blocked"}>
          <LocalizedText text={"Blocked"} />
        </option>
        <option value={"Done"} disabled={target.status === "Blocked"}>
          <LocalizedText text={"Done"} />
        </option>
      </select>
      {blockedReason !== null ? (
        <span className="blocked-reason">
          <input
            maxLength={20000}
            aria-label={localizeCopy("What is blocking it? (required)")}
            placeholder={localizeCopy("What is blocking it? (required)")}
            value={blockedReason}
            onChange={(event) => setBlockedReason(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") saveBlocked();
              // Escape cancels the reason only; preventDefault keeps the drawer underneath open.
              if (event.key === "Escape") {
                event.preventDefault();
                setBlockedReason(null);
              }
            }}
          />
          <button className="btn sm primary" type="button" disabled={!blockedReason.trim()} onClick={saveBlocked}>
            <Icon name="check" />
            {uiText("MyWork.saveBlocked")}
          </button>
          <button className="btn sm ghost" type="button" onClick={() => setBlockedReason(null)}>
            <LocalizedText text={"Cancel"} />
          </button>
        </span>
      ) : null}
      {taskNotes && (late || target.forecastFinish) ? (
        <label className="forecast-inline">
          <span>
            <LocalizedText text={"Forecast"} />
          </span>
          <DateInput
            key={`${target.key}:forecast:${target.forecastFinish ?? ""}`}
            disabled={!editable}
            defaultValue={target.forecastFinish ?? ""}
            className={workNeedsForecastFor(target) ? "needs-input" : undefined}
            min={target.actualStart ?? undefined}
            onChange={(event) => {
              // Only a whole date (or a cleared box) reaches here; a half-typed one keeps the stored forecast.
              const value = event.target.value || null;
              if (value === (target.forecastFinish ?? null)) return;
              onPatch({ forecastFinish: value }, `${target.wbs} ${localizeCopy("forecast updated")}`);
            }}
          />
        </label>
      ) : null}
      {taskNotes ? (
        <input
          key={`${target.key}:note:${userNote}`}
          className="note-inline"
          disabled={!editable}
          placeholder={localizeCopy(target.status === "Blocked" ? "What is blocking it? (required)" : "Note…")}
          defaultValue={userNote}
          onBlur={(event) => {
            const value = event.target.value.trim();
            if (value === userNote) return;
            if (target.status === "Blocked" && !value) {
              notify(localizeCopy("Blocked tasks require a reason"));
              return;
            }
            onPatch({ remark: value }, `${target.wbs} ${localizeCopy("note updated")}`);
          }}
        />
      ) : null}
      {extra}
    </div>
  );
}

const workNeedsForecastFor = (target: QuickProgressTarget) => needsForecastDate(target, isoToday());

const myWorkProgressTarget = (item: MyWorkItem): QuickProgressTarget => ({
  key: String(item.taskId),
  wbs: item.wbs,
  percentComplete: Number(item.percentComplete),
  status: item.status,
  actualStart: item.actualStart,
  actualFinish: item.actualFinish,
  forecastFinish: item.forecastFinish,
  planFinish: item.planFinish,
  remark: item.remark,
  updatedAt: item.updatedAt,
});

function ProductionWorkControls({
  item,
  busy,
  notify,
  patchProgress,
  onRequest,
}: {
  item: MyWorkItem;
  busy: boolean;
  notify: (message: string) => void;
  patchProgress: (item: MyWorkItem, patch: Partial<MyWorkProgressInput>, message: string) => void;
  onRequest: () => void;
}) {
  const localizeCopy = useStaticCopy();
  const editable = item.canUpdate && !busy;
  return (
    <QuickProgressControls
      target={myWorkProgressTarget(item)}
      editable={editable}
      notify={notify}
      onPatch={(patch, message) => patchProgress(item, patch, message)}
      extra={
        offersDayRequest(item) ? (
          <button
            className="row-action"
            type="button"
            disabled={!editable || !canRequestMoreDays(item)}
            title={localizeCopy(item.pendingRequest ? "A request is already waiting for the PM" : "Request more days")}
            aria-label={localizeCopy("Request more days")}
            onClick={onRequest}
          >
            <Icon name="clock" />
          </button>
        ) : null
      }
    />
  );
}

function ProductionScheduleWorkGroup({
  group,
  expanded,
  onToggle,
  saving,
  notify,
  patchProgress,
  openProjectSchedule,
  onEdit,
  onRequest,
  onAdd,
  onDelete,
}: {
  group: ScheduleWorkGroup;
  expanded: boolean;
  onToggle: () => void;
  saving: Set<number>;
  notify: (message: string) => void;
  patchProgress: (item: MyWorkItem, patch: Partial<MyWorkProgressInput>, message: string) => void;
  openProjectSchedule?: (projectId: number, taskId?: number) => void;
  onEdit: (item: MyWorkItem) => void;
  onRequest: (item: MyWorkItem) => void;
  onAdd: (item: MyWorkItem) => void;
  onDelete: (item: MyWorkItem) => Promise<void>;
}) {
  const uiText = useUiText();
  const focus = group.items.find((item) => item.status === "Blocked") ?? group.items.find(workIsLate) ?? group.items.find(workNeedsUpdate) ?? group.items[0]!;
  const urgent = group.urgency <= 2;
  return (
    <article className={`schedule-work-group urgency-${group.urgency}${expanded ? " expanded" : ""}`} data-guide="work.group">
      <header className="schedule-work-group-head">
        <button className="schedule-work-group-toggle" type="button" aria-expanded={expanded} aria-controls={`${group.key}-items`} onClick={onToggle}>
          <Icon name={expanded ? "chevronDown" : "chevronRight"} />
          <span className="schedule-work-group-title">
            <span className="estimate-work-reference">
              <Badge tone={group.source === "personal" ? "blue" : "slate"}>
                <LocalizedText text={group.source === "personal" ? "Personal" : "Project"} />
              </Badge>
              {group.items.every((item) => item.unassigned) ? (
                <Badge tone="amber">
                  <LocalizedText text={"No PIC"} />
                </Badge>
              ) : null}
              <strong className="mono">{group.projectNo}</strong>
              {group.phaseWbs ? <span className="mono">WBS {group.phaseWbs}</span> : null}
            </span>
            <strong className="schedule-work-group-name">
              <LocalizedText text={group.phaseName} />
            </strong>
            <span className="schedule-work-group-project">{group.projectName}</span>
          </span>
        </button>
        <div className="schedule-work-group-actions">
          {urgent ? (
            <span className="work-group-focus">
              <LocalizedText text={"Priority task"} />:{" "}
              {focus.canUpdate ? (
                <button className="pg-doclink" type="button" disabled={saving.has(focus.taskId)} title={uiText("Update progress")} onClick={() => onEdit(focus)}>
                  WBS {focus.wbs} · {focus.name}
                </button>
              ) : (
                <strong>
                  WBS {focus.wbs} · {focus.name}
                </strong>
              )}
            </span>
          ) : null}
          <button className="btn ghost sm" type="button" disabled={!openProjectSchedule} onClick={() => openProjectSchedule?.(group.projectId)}>
            <Icon name="calendar" />
            <LocalizedText text={"Open Project"} />
          </button>
        </div>
      </header>
      <WorkGroupMeta
        count={group.items.length}
        countLabel="Tasks"
        late={group.lateCount}
        blocked={group.blockedCount}
        needsUpdate={group.needsUpdateCount}
        effort={group.effort}
        progress={group.progress}
        nearestDue={group.nearestDue}
        updatedAt={group.updatedAt}
        manager={group.source === "project" ? group.managerName : null}
      />
      {expanded ? (
        <div className="schedule-work-group-items" id={`${group.key}-items`}>
          {group.items.map((item) => (
            <ProductionMyTaskRow
              key={item.taskId}
              item={item}
              busy={saving.has(item.taskId)}
              notify={notify}
              patchProgress={patchProgress}
              openProjectSchedule={openProjectSchedule}
              onEdit={() => onEdit(item)}
              onRequest={() => onRequest(item)}
              onAdd={() => onAdd(item)}
              onDelete={() => onDelete(item)}
            />
          ))}
        </div>
      ) : null}
    </article>
  );
}

function ProductionMyTaskRow({
  item,
  busy,
  notify,
  patchProgress,
  openProjectSchedule,
  onEdit,
  onRequest,
  onAdd,
  onDelete,
}: {
  item: MyWorkItem;
  busy: boolean;
  notify: (message: string) => void;
  patchProgress: (item: MyWorkItem, patch: Partial<MyWorkProgressInput>, message: string) => void;
  openProjectSchedule?: (projectId: number, taskId?: number) => void;
  onEdit: () => void;
  onRequest: () => void;
  onAdd: () => void;
  onDelete: () => Promise<void>;
}) {
  const localizeCopy = useStaticCopy();
  const late = workIsLate(item);
  const needsForecast = workNeedsForecast(item);
  // Due is the plan finish; a forecast is shown beside it but does not move the due date.
  const dueDays = daysFromToday(item.planFinish);
  const silentDays = quietDays(workLastReport(item));
  const attention = item.status === "Blocked" ? "Blocked" : late ? "Late" : workIsStale(item) ? "Update due" : null;
  const timing =
    item.status === "Done" ? (
      <LocalizedText text={"Completed"} />
    ) : dueDays === null ? (
      <LocalizedText text={"No due date"} />
    ) : dueDays < 0 ? (
      <>
        {Math.abs(dueDays)} <LocalizedText text={"days late"} />
      </>
    ) : dueDays === 0 ? (
      <LocalizedText text={"Due today"} />
    ) : dueDays <= 7 ? (
      <>
        <LocalizedText text={"Due in"} /> {dueDays} <LocalizedText text={"days"} />
      </>
    ) : (
      <>
        <LocalizedText text={"Due Date"} /> {date(item.planFinish)}
      </>
    );
  return (
    <article className={`my-task-card${late ? " late" : ""}${item.status === "Blocked" ? " blocked" : ""}`}>
      <div className="my-task-card-main">
        <div className="my-task-identity">
          <div className="my-task-kicker">
            {attention ? (
              <Badge>
                <LocalizedText text={attention} />
              </Badge>
            ) : (
              <Badge>
                <LocalizedText text={item.status} />
              </Badge>
            )}
            <span className="mono">WBS {item.wbs}</span>
            {item.isOwnDetail ? (
              <Pill tone="blue">
                <LocalizedText text={"own"} />
              </Pill>
            ) : null}
            {item.isMilestone ? (
              <Pill tone="violet">
                <LocalizedText text={"◆ Milestone"} />
              </Pill>
            ) : null}
            {item.managedByResourcePlan ? <ResourcePlanLock /> : null}
          </div>
          <h3>{item.name}</h3>
          <div className="my-task-meta">
            <span>
              <Icon name="calendar" />
              {date(item.planStart)} → {date(item.planFinish)}
            </span>
            <span>
              {item.workDays} <LocalizedText text={"work days"} />
            </span>
            {item.forecastFinish ? (
              <span>
                <LocalizedText text={"Forecast"} /> {date(item.forecastFinish)}
              </span>
            ) : null}
            {item.planManDays > 0 ? (
              <span>
                <Icon name="users" />
                {item.planManDays} <LocalizedText text={"estimated man-days"} />
                {item.actualManDays > 0 ? (
                  <>
                    {" "}
                    · {item.actualManDays} <LocalizedText text={"actual"} />
                  </>
                ) : null}
              </span>
            ) : null}
            <span>
              <Icon name="clock" />
              {item.lastProgressAt === null ? (
                <LocalizedText text={"MyWork.noReportYet"} />
              ) : (
                <>
                  <LocalizedText text={"Last update"} /> {dateTime(workLastReport(item))} · {silentDays} <LocalizedText text={"quiet days"} />
                </>
              )}
            </span>
          </div>
        </div>
        <div className="my-task-progress">
          <ProgressCell value={Number(item.percentComplete)} />
          <span className={late ? "late-text" : ""}>{timing}</span>
        </div>
      </div>

      {item.pendingRequest ? (
        <div className="my-task-request">
          <Icon name="clock" />
          <strong>
            <LocalizedText text={"Awaiting the PM"} />
          </strong>
          <span>
            {item.pendingRequest.requestDays} <LocalizedText text={"more days requested"} />
            {item.pendingRequest.comment ? ` · ${item.pendingRequest.comment}` : ""}
          </span>
        </div>
      ) : null}
      {needsForecast ? (
        <div className="my-task-alert">
          <Icon name="alertTriangle" />
          <span>
            <LocalizedText text={"This was due"} /> {date(item.planFinish)}
            <LocalizedText text={"MyWork.forecastBelow"} />
          </span>
        </div>
      ) : null}

      {item.canUpdate ? <ProductionWorkControls item={item} busy={busy} notify={notify} patchProgress={patchProgress} onRequest={onRequest} /> : null}

      <div className="my-task-actions">
        {item.canUpdate ? (
          <button className="btn default sm" type="button" data-guide="work.details" disabled={busy} onClick={onEdit}>
            <Icon name="edit" />
            <LocalizedText text={"Update details"} />
          </button>
        ) : null}
        <button className="btn ghost sm" type="button" disabled={!openProjectSchedule} onClick={() => openProjectSchedule?.(item.projectId, item.taskId)}>
          <Icon name="calendar" />
          <LocalizedText text={"Open plan"} />
        </button>
        <span className="spacer" />
        {offersDayRequest(item) || offersPersonalTask(item) || item.canDeleteDetail ? (
          <details className="my-task-more-actions">
            <summary>
              <LocalizedText text={"More actions"} />
              <Icon name="chevronDown" />
            </summary>
            <div>
              {offersDayRequest(item) ? (
                <button className="btn ghost sm" type="button" disabled={busy || !canRequestMoreDays(item)} onClick={onRequest}>
                  <Icon name="clock" />
                  <LocalizedText text={"Request more days"} />
                </button>
              ) : null}
              {offersPersonalTask(item) ? (
                <button className="btn ghost sm" type="button" disabled={busy} title={localizeCopy("Add a private detail task")} onClick={onAdd}>
                  <Icon name="plus" />
                  <LocalizedText text={"Add Personal Task"} />
                </button>
              ) : null}
              {item.canDeleteDetail ? (
                <button
                  className="btn ghost sm danger-text"
                  type="button"
                  disabled={busy}
                  title={localizeCopy("Delete my task")}
                  onClick={() => {
                    void onDelete();
                  }}
                >
                  <Icon name="trash" />
                  <LocalizedText text={"Delete my task"} />
                </button>
              ) : null}
            </div>
          </details>
        ) : null}
      </div>
    </article>
  );
}

function ProductionRequestDaysModal({ item, onClose, onSubmitted }: { item: MyWorkItem; onClose: () => void; onSubmitted: () => Promise<void> }) {
  const uiText = useUiText();
  const [days, setDays] = useState(2);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/api/v1/schedule/tasks/${item.taskId}/day-requests`, { method: "POST", body: JSON.stringify({ requestDays: days, comment: comment.trim() }) });
      await onSubmitted();
    } catch (requestError) {
      setError(toError(requestError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={uiText("Request more days")}
      subtitle={`${item.wbs} ${item.name} · plan ${date(item.planStart)} → ${date(item.planFinish)}`}
      onClose={onClose}
      footer={
        <>
          <span className="muted">
            <LocalizedText text={"The dates change only when the PM accepts."} />
          </span>
          <span className="spacer" />
          <button className="btn default" type="button" disabled={busy} onClick={onClose}>
            <LocalizedText text={"Cancel"} />
          </button>
          <button
            className="btn primary"
            type="button"
            disabled={busy || days < 1 || !comment.trim()}
            onClick={() => {
              void submit();
            }}
          >
            <Icon name="send" />
            {busy ? "Sending…" : <LocalizedText text={"Send request"} />}
          </button>
        </>
      }
    >
      {error ? (
        <LoadError
          message={error}
          retry={() => {
            void submit();
          }}
        />
      ) : null}
      <div className="form-grid">
        <Field label="Extra days needed">
          <input className="num" type="number" min="1" max="3650" value={days} onChange={(event) => setDays(Math.max(1, Number(event.target.value)))} />
        </Field>
        <Field label="Why? (required — the PM decides with this)" span={3}>
          <input maxLength={20000} value={comment} onChange={(event) => setComment(event.target.value)} placeholder={uiText("e.g. rack anchor rework — re-drilling takes 3 days")} />
        </Field>
      </div>
    </Modal>
  );
}

function ProductionPersonalTaskModal({
  items,
  initialParentId = null,
  onClose,
  onCreated,
}: {
  items: MyWorkItem[];
  /** The task a card opened the dialog from; the header button leaves it empty. */
  initialParentId?: number | null;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const uiText = useUiText();
  const [parentId, setParentId] = useState(String(initialParentId ?? items[0]?.taskId ?? ""));
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // No fallback to another task: a parent that stopped qualifying must not silently become a different one.
  const item = items.find((candidate) => String(candidate.taskId) === parentId);
  const planSpan =
    item?.planStart && item.planFinish ? Math.round((Date.parse(`${item.planFinish.slice(0, 10)}T00:00:00Z`) - Date.parse(`${item.planStart.slice(0, 10)}T00:00:00Z`)) / 86_400_000) + 1 : 1;
  const planDays = Number.isFinite(planSpan) ? Math.max(1, planSpan) : 1;
  const submit = async () => {
    if (!item) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/api/v1/schedule/tasks/${item.taskId}/details`, {
        method: "POST",
        body: JSON.stringify({ scheduleVersion: item.scheduleVersion, rowVersion: item.rowVersion, name: name.trim(), planDays }),
      });
      await onCreated();
    } catch (requestError) {
      setError(toError(requestError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={uiText("Add Personal Task")}
      subtitle={uiText("Add a private detail beneath one of your assigned schedule tasks.")}
      onClose={onClose}
      footer={
        <>
          <button className="btn default" type="button" disabled={busy} onClick={onClose}>
            <LocalizedText text={"Cancel"} />
          </button>
          <button
            className="btn primary"
            type="button"
            disabled={busy || !item || !name.trim()}
            onClick={() => {
              void submit();
            }}
          >
            <Icon name="plus" />
            {busy ? <LocalizedText text={"Adding…"} /> : <LocalizedText text={"Add task"} />}
          </button>
        </>
      }
    >
      {error ? (
        <LoadError
          message={error}
          retry={() => {
            void submit();
          }}
        />
      ) : null}
      {!item ? (
        <div className="callout warning" role="alert">
          <Icon name="alertTriangle" />
          <span>{uiText("MyWork.parentUnavailable")}</span>
        </div>
      ) : null}
      <div className="form-grid">
        <Field label={uiText("Project task")} span={3}>
          <select value={parentId} onChange={(event) => setParentId(event.target.value)}>
            {!item ? <option value={parentId}>—</option> : null}
            {items.map((candidate) => (
              <option key={candidate.taskId} value={candidate.taskId}>
                {candidate.projectNo} · WBS {candidate.wbs} · {candidate.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={uiText("Personal task")} span={3}>
          <input maxLength={500} value={name} onChange={(event) => setName(event.target.value)} placeholder={uiText("What will you do?")} />
        </Field>
        <Field label={uiText("Schedule window")}>
          <input value={item ? `${date(item.planStart)} → ${date(item.planFinish)}` : "—"} readOnly />
        </Field>
        <Field label={uiText("Days")}>
          <input className="num" type="number" value={planDays} readOnly />
        </Field>
      </div>
      <div className="info-strip">
        <Icon name="alertCircle" />
        <LocalizedText text={"The personal task follows the selected project task dates and does not add workload effort."} />
      </div>
    </Modal>
  );
}

/** Everyone can be picked; a person not yet on the project joins it first, because a PIC must be a member. */
function usePicOptions(bootstrap: BootstrapData) {
  return useMemo(() => bootstrap.team.map((member) => ({ id: member.id, label: member.name, detail: member.department })), [bootstrap.team]);
}
async function ensureScheduleMembers(projectId: number, managerId: number, userIds: number[]) {
  if (!userIds.length) return;
  const members = new Set((await listProjectMembers(projectId)).map((member) => member.userId));
  for (const userId of userIds) if (userId !== managerId && !members.has(userId)) await addProjectMember(projectId, { userId, roleOnProject: "Member" });
}
/** Members may pick only people already on this project; planners can still add people. */
function usePlanTeam(bootstrap: BootstrapData, schedule: ProjectSchedule | null) {
  const [members, setMembers] = useState<{ projectId: number; ids: number[] } | null>(null);
  const projectId = schedule?.projectId,
    canPlan = schedule?.canPlan;
  useEffect(() => {
    if (!projectId || canPlan) return;
    let cancelled = false;
    void listProjectMembers(projectId)
      .then((rows) => {
        if (!cancelled) setMembers({ projectId, ids: rows.map((row) => row.userId) });
      })
      .catch(() => {
        if (!cancelled) setMembers({ projectId, ids: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, canPlan]);
  const ids = new Set([bootstrap.user.id, schedule?.managerId, schedule?.leadEngineerId, ...(members?.projectId === projectId ? (members?.ids ?? []) : [])]);
  return canPlan ? bootstrap : { ...bootstrap, team: bootstrap.team.filter((person) => ids.has(person.id)) };
}
function PicPicker({ options, value, onChange }: { options: { id: number; label: string; detail?: string }[]; value: number[]; onChange: (value: number[]) => void }) {
  const t = useUiText();
  return (
    <div className="field span-2" data-guide="plan.pic">
      <span>{t("Schedule.pics")}</span>
      <SearchMultiPicker
        options={options}
        value={value}
        onChange={onChange}
        label={t("Schedule.pics")}
        placeholder={t("Schedule.searchPeople")}
        removeLabel={t("Schedule.removePic")}
        noMatchText={t("Schedule.noPersonMatch")}
        allChosenText={t("Schedule.everyoneChosen")}
      />
      <small>{t("Schedule.picsHint")}</small>
    </div>
  );
}

/** How a row's start is set: on a date, or after another row finishes, a lag of calendar days later (negative overlaps). */
type StartDraft = { mode: "manual" | "linked"; planStart: string; predecessorId: string; lagDays: number };
const startDraftOf = (task: ScheduleTask | null): StartDraft =>
  task
    ? {
        mode: task.startMode === "linked" ? "linked" : "manual",
        planStart: task.planStart ?? task.storedPlanStart ?? isoToday(),
        predecessorId: task.predecessorId ? String(task.predecessorId) : "",
        lagDays: task.lagDays,
      }
    : { mode: "manual", planStart: isoToday(), predecessorId: "", lagDays: 0 };
const startReady = (start: StartDraft) => (start.mode === "linked" ? Boolean(start.predecessorId) : Boolean(start.planStart));
/** The plan fields a start sends; a linked row keeps its stored date as the fallback while its predecessor has none. */
const startBody = (start: StartDraft, stored: string | null) =>
  start.mode === "linked"
    ? { startMode: "linked", predecessorId: Number(start.predecessorId), lagDays: start.lagDays, planStart: stored }
    : { startMode: "manual", predecessorId: null, lagDays: 0, planStart: start.planStart };

/**
 * The rows a row may follow: not itself, not a detail row or a Resource Plan row (the API refuses those), and none
 * that would loop back to it, such as its own phase. parentId is where the row sits (or will sit, when new).
 */
function predecessorChoices(schedule: ProjectSchedule, taskId: number | null, parentId: number | null): ScheduleTask[] {
  const rows = flattenTasks(schedule.tasks);
  const self = taskId ?? -1;
  const graph = [...rows.filter((row) => row.id !== self), { id: self, parentId, predecessorId: null, startMode: "manual" }].map((row) => ({
    id: row.id,
    parentId: row.id === self ? parentId : row.parentId,
    predecessorId: row.predecessorId,
    startMode: row.startMode,
  }));
  // The API also refuses a link that its parent and predecessor chains would lead back through.
  const edges = new Map(graph.map((row) => [row.id, [row.parentId, row.predecessorId].filter((id): id is number => id !== null)]));
  const reaches = (from: number, seen: Set<number>): boolean => from === self || (!seen.has(from) && Boolean(seen.add(from)) && (edges.get(from) ?? []).some((next) => reaches(next, seen)));
  return rows.filter(
    (row) =>
      row.id !== self &&
      row.kind !== "detail" &&
      !row.managedByResourcePlan &&
      !reaches(row.id, new Set()) &&
      !planDatesLoop(graph.map((entry) => (entry.id === self ? { ...entry, predecessorId: row.id, startMode: "linked" } : entry))),
  );
}

/** The start fields of the add and edit forms: a date, or a predecessor and lag with the start that gives. */
function PlanStartFields({
  schedule,
  taskId,
  parentId,
  value,
  onChange,
}: {
  schedule: ProjectSchedule;
  taskId: number | null;
  parentId: number | null;
  value: StartDraft;
  onChange: (value: StartDraft) => void;
}) {
  const t = useUiText();
  const choices = useMemo(() => predecessorChoices(schedule, taskId, parentId), [schedule, taskId, parentId]);
  const holidays = useMemo(() => new Set(schedule.holidays ?? []), [schedule.holidays]);
  const predecessor = choices.find((row) => String(row.id) === value.predecessorId) ?? null;
  const starts = predecessor ? linkedStart(predecessor.planFinish, value.lagDays, holidays) : null;
  return (
    <>
      <label className="field">
        <span>{t("Schedule.startMode")} *</span>
        <select value={value.mode} onChange={(event) => onChange({ ...value, mode: event.target.value === "linked" ? "linked" : "manual" })}>
          <option value="manual">{t("Schedule.startOnDate")}</option>
          <option value="linked" disabled={!choices.length && value.mode !== "linked"}>
            {t("Schedule.startAfter")}
          </option>
        </select>
      </label>
      {value.mode === "manual" ? (
        <label className="field">
          <span>
            <LocalizedText text={"Plan start *"} />
          </span>
          <DateInput value={value.planStart} onChange={(event) => onChange({ ...value, planStart: event.target.value })} />
        </label>
      ) : (
        <>
          <label className="field">
            <span>{t("Schedule.predecessor")} *</span>
            <select value={predecessor ? value.predecessorId : ""} onChange={(event) => onChange({ ...value, predecessorId: event.target.value })}>
              <option value="">{t("Schedule.pickPredecessor")}</option>
              {choices.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.wbs} · {row.name}
                  {row.planFinish ? ` (${t("Schedule.finishesOn").replace("{date}", date(row.planFinish))})` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t("Schedule.lagDays")}</span>
            <input type="number" min={-365} max={3650} step={1} value={value.lagDays} onChange={(event) => onChange({ ...value, lagDays: Math.trunc(Number(event.target.value) || 0) })} />
            <small>{t("Schedule.lagHint")}</small>
          </label>
          <p className="muted small plan-start-preview">
            {!predecessor ? t("Schedule.pickPredecessorHint") : starts ? t("Schedule.startsOn").replace("{date}", date(starts)) : t("Schedule.predecessorUndated")}
          </p>
        </>
      )}
    </>
  );
}

/** The dates a form's row would take, to read its PICs' load over them. */
/**
 * The dates a typed row covers. Plan days are typed as working days (Mon–Fri, holidays excluded; SUP-2026-00013),
 * so the finish skips weekends and holidays. The API stores the calendar span from start to that finish, so rows
 * nobody edits keep their dates.
 */
function draftSpan(schedule: ProjectSchedule, start: StartDraft, workDays: number, milestone: boolean): { from: string | null; to: string | null } {
  const predecessor = start.mode === "linked" ? (flattenTasks(schedule.tasks).find((row) => String(row.id) === start.predecessorId) ?? null) : null;
  const from = start.mode === "linked" ? linkedStart(predecessor?.planFinish ?? null, start.lagDays, new Set(schedule.holidays ?? [])) : start.planStart || null;
  return { from, to: !from ? null : milestone ? from : (workingDayFinish(from, Math.max(1, workDays), schedule.holidays ?? []) ?? ganttShift(from, Math.max(1, workDays) - 1)) };
}

/** The PIC list with each person's load over the row's dates beside their department, and the chosen ones' load below it. */
function PicFieldsWithLoad({
  bootstrap,
  span,
  taskId,
  value,
  onChange,
  manDays,
}: {
  bootstrap: BootstrapData;
  span: { from: string | null; to: string | null };
  taskId: number | null;
  value: number[];
  onChange: (value: number[]) => void;
  manDays: number;
}) {
  const picOptions = usePicOptions(bootstrap);
  const loads = usePicLoads(bootstrap, span.from, span.to, taskId);
  const note = useLoadNote();
  const options =
    loads.state === "ready"
      ? picOptions.map((option) => {
          const text = note(loads.byUser.get(option.id));
          return text ? { ...option, detail: `${option.detail} · ${text}` } : option;
        })
      : picOptions;
  return (
    <>
      <PicPicker options={options} value={value} onChange={onChange} />
      <PicLoadPanel loads={loads} chosen={value} manDays={manDays} team={bootstrap.team} dateLabel={date} onSwap={(from, to) => onChange(value.map((id) => (id === from ? to : id)))} />
    </>
  );
}

const MAX_PLAN_DEPTH = 5;
const canTakeSubTasks = (task: ScheduleTask, rows: ScheduleTask[]) =>
  task.kind === "task" &&
  task.depth < MAX_PLAN_DEPTH &&
  !rows.some((child) => child.parentId === task.id && child.kind === "detail") &&
  (task.children.length > 0 || (task.status === "Not Started" && Number(task.percentComplete) === 0 && !task.actualStart && !task.managedByResourcePlan));

/** A main heading's own dates are the customer's (the Master Plan); its bar follows the rows under it. */
const customerPeriod = (task: ScheduleTask) =>
  task.kind === "phase" && task.parentId === null && task.storedPlanStart ? { start: task.storedPlanStart, finish: ganttShift(task.storedPlanStart, Math.max(1, task.planDays) - 1) } : null;
const periodDays = (start: string, finish: string) => Math.round((Date.parse(`${finish}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;
/** A heading's customer dates come as a pair or not at all. */
const customerPeriodReady = (period: { start: string; finish: string }) => (!period.start && !period.finish) || Boolean(period.start && period.finish && period.finish >= period.start);

function CustomerPeriodFields({ value, onChange }: { value: { start: string; finish: string }; onChange: (value: { start: string; finish: string }) => void }) {
  const t = useUiText();
  return (
    <>
      <label className="field" data-guide="plan.customerDates">
        <span>{t("Plan.customerStart")}</span>
        <DateInput value={value.start} onChange={(event) => onChange({ ...value, start: event.target.value })} />
      </label>
      <label className="field">
        <span>{t("Plan.customerFinish")}</span>
        <DateInput min={value.start || undefined} value={value.finish} onChange={(event) => onChange({ ...value, finish: event.target.value })} />
      </label>
      <div className="info-strip span-2" role="note">
        <Icon name="calendar" />
        <span>{t("Plan.headingHint")}</span>
      </div>
    </>
  );
}

/*
 * Changes one schedule row's plan: name, visibility, its start (a date or after another row),
 * duration, effort and who is responsible. Progress stays where it is. A row whose dates come
 * from its detail rows keeps them; they are shown but not editable here.
 */
function EditScheduleTaskModal({
  bootstrap,
  schedule,
  task,
  onClose,
  onSaved,
  onDeleted,
  onConflict,
}: {
  bootstrap: BootstrapData;
  schedule: ProjectSchedule;
  task: ScheduleTask;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onDeleted: () => Promise<void>;
  onConflict: () => Promise<void>;
}) {
  const t = useUiText();
  const ownOnly = !schedule.canPlan;
  const planTeam = usePlanTeam(bootstrap, schedule);
  const isPhase = task.kind === "phase";
  const datesLocked = isPhase || task.children.length > 0;
  const [name, setName] = useState(task.name);
  const [visibility, setVisibility] = useState(task.visibility);
  const [start, setStart] = useState<StartDraft>(() => startDraftOf(task));
  // Plan days are typed as working days; a row saved with its days and start untouched keeps its stored span.
  const storedWorkDays = Math.max(1, Number(task.workDays) || task.planDays);
  const [planDays, setPlanDays] = useState(storedWorkDays);
  const [initialStart] = useState<StartDraft>(() => startDraftOf(task));
  const [milestone, setMilestone] = useState(task.isMilestone);
  const [planManDays, setPlanManDays] = useState(task.planManDays);
  // What the man-hour budget has left once this row is saved; only for a row with no sub rows, whose own figure is the one counted.
  const budgetLeft = schedule.manHours && !task.children.length ? remainingForRow(schedule.manHours, Number(task.planManDays), planManDays) : null;
  const [picUserIds, setPicUserIds] = useState<number[]>(task.pics.map((pic) => pic.id));
  const [picExternal, setPicExternal] = useState(task.picExternal);
  const [discipline, setDiscipline] = useState<PlanDiscipline | null>(isPlanDiscipline(task.discipline) ? task.discipline : null);
  const [customer, setCustomer] = useState(() => customerPeriod(task) ?? { start: "", finish: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failedAction, setFailedAction] = useState<"save" | "delete">("save");
  const removing = flattenTasks([task]);
  const deleteReason =
    ownOnly && removing.some((row) => !row.canEditOwn)
      ? "Plan.deleteOthers"
      : removing.some((row) => row.status !== "Not Started" || Number(row.percentComplete) > 0 || row.actualStart || row.actualFinish || Number(row.actualManDays) > 0)
        ? "Plan.deleteProgress"
        : removing.some((row) => row.kind === "detail")
          ? "Plan.deleteDetail"
          : "";
  const remove = async () => {
    if (busy || deleteReason) return;
    const confirmation = t("Plan.deleteConfirm").replace("{name}", task.name) + (removing.length > 1 ? `\n${t("Plan.deleteChildren").replace("{count}", String(removing.length - 1))}` : "");
    if (!(await confirmDialog(confirmation, { danger: true }))) return;
    setBusy(true);
    setError("");
    setFailedAction("delete");
    try {
      await apiRequest(`/api/v1/schedule/tasks/${task.id}`, { method: "DELETE", body: JSON.stringify({ scheduleVersion: schedule.scheduleVersion, rowVersion: task.rowVersion }) });
      await onDeleted();
      onClose();
    } catch (requestError) {
      if (isConcurrencyConflict(requestError)) {
        try {
          await onConflict();
          onClose();
        } catch (reloadError) {
          setError(toError(reloadError));
        }
      } else setError(toError(requestError));
    } finally {
      setBusy(false);
    }
  };
  // Locked dates go back exactly as stored, so the API sees them unchanged.
  const lockedStart = { startMode: task.startMode, predecessorId: task.predecessorId, lagDays: task.lagDays, planStart: task.storedPlanStart ?? null };
  // Typed working days become the calendar span the API stores; an untouched row sends its stored span back.
  const calendarDays = () => {
    if (planDays === storedWorkDays && !task.isMilestone && JSON.stringify(start) === JSON.stringify(initialStart)) return task.planDays;
    const span = draftSpan(schedule, start, planDays, false);
    return span.from && span.to ? Math.max(1, periodDays(span.from, span.to)) : planDays;
  };
  const submit = async () => {
    setBusy(true);
    setError("");
    setFailedAction("save");
    try {
      if (!isPhase && !ownOnly) await ensureScheduleMembers(schedule.projectId, schedule.managerId, picUserIds);
      await apiRequest(`/api/v1/schedule/tasks/${task.id}`, {
        method: "PUT",
        body: JSON.stringify({
          scheduleVersion: schedule.scheduleVersion,
          rowVersion: task.rowVersion,
          parentId: task.parentId,
          sortOrder: task.sortOrder,
          kind: task.kind,
          name: name.trim(),
          isMilestone: isPhase ? false : milestone,
          visibility,
          ...(isPhase
            ? { ...lockedStart, planStart: customer.start || null }
            : datesLocked
              ? lockedStart
              : ownOnly
                ? { ...lockedStart, planStart: task.startMode === "manual" ? start.planStart : (task.storedPlanStart ?? null) }
                : startBody(start, task.storedPlanStart ?? null)),
          planDays: isPhase ? (customer.start && customer.finish ? periodDays(customer.start, customer.finish) : 1) : milestone && !datesLocked ? 1 : datesLocked ? task.planDays : calendarDays(),
          picUserIds: isPhase ? [] : picUserIds,
          picExternal: isPhase ? "" : picExternal.trim(),
          planManDays: isPhase ? 0 : planManDays,
          // Members may not change it (the API compares only their own fields); a plan owner sends what is chosen.
          ...(isPhase || ownOnly ? {} : { discipline }),
        }),
      });
      await onSaved();
      onClose();
    } catch (requestError) {
      if (isConcurrencyConflict(requestError)) {
        try {
          await onConflict();
          onClose();
        } catch (reloadError) {
          setError(toError(reloadError));
        }
        return;
      }
      setError(toError(requestError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Schedule.editRow"
      subtitle={`${schedule.projectNo} · ${task.wbs} · ${task.name}`}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <span style={{ marginRight: "auto" }} title={deleteReason ? t(deleteReason) : undefined}>
            <button
              className="btn danger ghost"
              type="button"
              data-guide="plan.delete"
              disabled={busy || Boolean(deleteReason)}
              title={deleteReason ? t(deleteReason) : undefined}
              onClick={() => {
                void remove();
              }}
            >
              {t("Plan.deleteRow")}
            </button>
          </span>
          <button className="btn ghost" type="button" onClick={onClose} disabled={busy}>
            <LocalizedText text={"Cancel"} />
          </button>
          <button
            aria-busy={busy}
            className="btn primary"
            type="button"
            disabled={busy || !name.trim() || (!datesLocked && (!startReady(start) || planDays < 1)) || planManDays < 0 || (isPhase && !customerPeriodReady(customer))}
            onClick={() => {
              void submit();
            }}
          >
            <Icon name="check" />
            {busy ? <LocalizedText text={"Saving…"} /> : t("Schedule.saveRow")}
          </button>
        </>
      }
    >
      {error ? (
        <LoadError
          message={t(error)}
          retry={() => {
            void (failedAction === "delete" ? remove() : submit());
          }}
        />
      ) : null}
      <div className="form-grid two">
        <label className="field span-2">
          <span>
            <LocalizedText text={"Name *"} />
          </span>
          <input maxLength={500} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        {!ownOnly ? (
          <label className="field">
            <span>
              <LocalizedText text={"Visibility *"} />
            </span>
            <select value={visibility} onChange={(event) => setVisibility(event.target.value)}>
              <option value={"Internal"}>
                <LocalizedText text={"Internal"} />
              </option>
              <option value={"Customer"}>
                <LocalizedText text={"Customer"} />
              </option>
            </select>
          </label>
        ) : null}
        {isPhase ? (
          <CustomerPeriodFields value={customer} onChange={setCustomer} />
        ) : (
          <>
            {!ownOnly ? (
              <label className="field">
                <span>
                  <LocalizedText text={"Plan man-days"} />
                </span>
                <input
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.25"
                  value={planManDays}
                  disabled={Boolean(task.peopleByDay?.length)}
                  onChange={(event) => setPlanManDays(Number(event.target.value))}
                />
                {task.peopleByDay?.length ? <small>{t("Plan.mhFromPeople")}</small> : null}
                {budgetLeft !== null ? (
                  <small className={budgetLeft < 0 ? "plan-manhours-over" : undefined} data-guide="plan.manhoursRow">
                    {t(budgetLeft < 0 ? "Plan.mhOver" : "Plan.mhRowLeft")} {number(Math.abs(budgetLeft))} {t("MD")}
                  </small>
                ) : null}
              </label>
            ) : null}
            {datesLocked ? (
              <label className="field">
                <span>
                  <LocalizedText text={"Plan start *"} />
                </span>
                <DateInput value={task.planStart ?? ""} disabled />
              </label>
            ) : ownOnly ? (
              <label className="field">
                <span>
                  <LocalizedText text={"Plan start *"} />
                </span>
                <DateInput value={start.planStart} disabled={task.startMode !== "manual"} onChange={(event) => setStart((value) => ({ ...value, planStart: event.target.value }))} />
              </label>
            ) : (
              <PlanStartFields schedule={schedule} taskId={task.id} parentId={task.parentId} value={start} onChange={setStart} />
            )}
            <label className="field" data-guide="plan.workDays">
              <span>
                <LocalizedText text={"Plan days *"} />
              </span>
              <input
                type="number"
                min="1"
                max="3650"
                value={datesLocked ? storedWorkDays : milestone ? 1 : planDays}
                disabled={datesLocked || milestone}
                onChange={(event) => setPlanDays(Number(event.target.value))}
              />
              <small className="muted">{t("Plan.workDaysHint")}</small>
            </label>
            {datesLocked ? (
              <p className="muted span-2">{t("Schedule.datesDerived")}</p>
            ) : !ownOnly ? (
              <label className="checkbox-row span-2">
                <input type="checkbox" checked={milestone} onChange={(event) => setMilestone(event.target.checked)} />
                <LocalizedText text={"Milestone (1 day)"} />
              </label>
            ) : null}
            <PicFieldsWithLoad
              bootstrap={planTeam}
              span={datesLocked ? { from: task.planStart, to: task.planFinish } : draftSpan(schedule, start, planDays, milestone)}
              taskId={task.id}
              value={picUserIds}
              onChange={setPicUserIds}
              manDays={planManDays}
            />
            {!ownOnly && task.kind === "task" ? (
              <label className="field span-2" data-guide="plan.discipline">
                <span>{t("Plan.discipline")}</span>
                <select value={discipline ?? ""} onChange={(event) => setDiscipline(isPlanDiscipline(event.target.value) ? event.target.value : null)}>
                  <option value="">{t("Plan.disciplineNone")}</option>
                  {PLAN_DISCIPLINES.map((value) => (
                    <option key={value} value={value}>
                      {t(disciplineLabel(value))}
                    </option>
                  ))}
                </select>
                <small className="muted">{t("Plan.disciplineHint")}</small>
              </label>
            ) : null}
            {!ownOnly ? (
              <label className="field span-2">
                <span>
                  <LocalizedText text={"External PIC"} />
                </span>
                <input maxLength={300} value={picExternal} onChange={(event) => setPicExternal(event.target.value)} />
              </label>
            ) : null}
          </>
        )}
      </div>
    </Modal>
  );
}

function BaselineModal({ schedule, onClose, onCreated, onConflict }: { schedule: ProjectSchedule; onClose: () => void; onCreated: () => Promise<void>; onConflict?: () => Promise<void> }) {
  const [label, setLabel] = useState(`Baseline ${schedule.baselines.length + 1}`);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/api/v1/projects/${schedule.projectId}/schedule/baseline`, {
        method: "POST",
        body: JSON.stringify({ scheduleVersion: schedule.scheduleVersion, label: label.trim(), reason: reason.trim() }),
      });
      await onCreated();
      onClose();
    } catch (requestError) {
      if (isConcurrencyConflict(requestError) && onConflict) {
        try {
          await onConflict();
          onClose();
        } catch (reloadError) {
          setError(toError(reloadError));
        }
        return;
      }
      setError(toError(requestError));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Create schedule baseline"
      subtitle="Freeze วันที่แผนปัจจุบันเป็น revision ใหม่ใน SQL Server"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" type="button" onClick={onClose} disabled={busy}>
            <LocalizedText text={"Cancel"} />
          </button>
          <button
            aria-busy={busy}
            className="btn primary"
            type="button"
            onClick={() => {
              void submit();
            }}
            disabled={busy || !label.trim() || !reason.trim()}
          >
            <Icon name="check" />
            {busy ? <LocalizedText text={"Saving…"} /> : "Create baseline"}
          </button>
        </>
      }
    >
      {error ? (
        <LoadError
          message={error}
          retry={() => {
            void submit();
          }}
        />
      ) : null}
      <div className="form-grid two">
        <label className="field span-2">
          <span>
            <LocalizedText text={"Label *"} />
          </span>
          <input maxLength={200} value={label} onChange={(event) => setLabel(event.target.value)} />
        </label>
        <label className="field span-2">
          <span>
            <LocalizedText text={"Reason *"} />
          </span>
          <textarea maxLength={20000} value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
      </div>
    </Modal>
  );
}

function ScheduleDayRequestAnswerModal({
  request,
  schedule,
  task,
  onClose,
  onAnswered,
}: {
  request: ScheduleUpdate;
  schedule: ProjectSchedule;
  task: ScheduleTask | null;
  onClose: () => void;
  onAnswered: (answer: "Accepted" | "Rejected") => Promise<void>;
}) {
  const localizeCopy = useStaticCopy();
  const [answer, setAnswer] = useState<"Accepted" | "Rejected">("Accepted");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    if (!task) {
      setError("The requested task is no longer available. Reload the schedule.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/api/v1/schedule/day-requests/${request.id}/answer`, {
        method: "POST",
        body: JSON.stringify({
          scheduleVersion: schedule.scheduleVersion,
          rowVersion: task.rowVersion,
          answer,
          note: note.trim(),
        }),
      });
      await onAnswered(answer);
      onClose();
    } catch (requestError) {
      setError(toError(requestError));
    } finally {
      setBusy(false);
    }
  };
  const taskLabel = task ? `${task.wbs} ${task.name}` : `Task ${request.taskId ?? "—"}`;
  return (
    <Modal
      title="Review request for more days"
      subtitle={`${schedule.projectNo} · ${taskLabel}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn default" type="button" disabled={busy} onClick={onClose}>
            <LocalizedText text={"Cancel"} />
          </button>
          <button
            aria-busy={busy}
            className={answer === "Accepted" ? "btn success" : "btn danger"}
            type="button"
            disabled={busy || !task || !note.trim()}
            onClick={() => {
              void submit();
            }}
          >
            <Icon name={answer === "Accepted" ? "check" : "x"} />
            {busy ? <LocalizedText text={"Saving…"} /> : answer}
          </button>
        </>
      }
    >
      {error ? (
        <LoadError
          message={error}
          retry={() => {
            void submit();
          }}
        />
      ) : null}
      <div className="request-impact">
        <Icon name="clock" />
        <span>
          {request.requestDays} <LocalizedText text={"calendar day"} />
          {request.requestDays === 1 ? "" : "s"} <LocalizedText text={"requested. Accepting extends the task duration and recalculates the project schedule."} />
        </span>
      </div>
      <div className="form-grid two">
        <Field label="Decision">
          <select value={answer} onChange={(event) => setAnswer(event.target.value as "Accepted" | "Rejected")}>
            <option value={"Accepted"}>
              <LocalizedText text={"Accepted"} />
            </option>
            <option value={"Rejected"}>
              <LocalizedText text={"Rejected"} />
            </option>
          </select>
        </Field>
        <Field label="PM note (required)" span={2}>
          <textarea maxLength={20000} rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder={localizeCopy("Explain the decision for the team and audit trail")} />
        </Field>
      </div>
    </Modal>
  );
}

const planProjectStorageKey = (userId: number) => `tomas-tech-plan-project:${userId}`;
/** Whether this person last left the plan expanded (the Expand button), per person on this browser. */
const planExpandedStorageKey = (userId: number) => `tomas-tech-plan-expanded:${userId}`;
function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStored(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* storage blocked: the choice lasts for this visit only */
  }
}
// The plan's link: "#/projects/plan/<project>/task/<task>?level=member&zoom=quarter" (screen-link.tsx).
const PLAN_ZOOM_LINK = choiceLink<GanttZoomChoice>(["fit", "week", "month", "quarter", "half", "year"]);
const LEGEND_KEY = "tomas-tech-plan-legend";
function readLegendOpen(): boolean {
  try {
    return window.localStorage.getItem(LEGEND_KEY) === "1";
  } catch {
    return false;
  }
}
function saveLegendOpen(open: boolean) {
  try {
    window.localStorage.setItem(LEGEND_KEY, open ? "1" : "0");
  } catch {
    /* storage blocked: the choice lasts for this visit only */
  }
}
/**
 * The Sheet, where the plan is edited (PlanSheet.tsx); the plan by who does it; or people per day (PlanPeopleGrid.tsx). An
 * old link to the Team or Master Plan view names a level this list no longer has, so it opens the Sheet.
 */
type PlanLevel = "sheet" | "member" | "people";
type PlanViewFocus = { projectId: number; taskId: number; day: string | null; memberId: number | null };
const PLAN_LEVEL_LINK = choiceLink<PlanLevel>(["sheet", "member", "people"]);
const PLAN_LEVEL_LABEL: Record<PlanLevel, string> = { sheet: "Sheet.view", member: "Plan.levelMember", people: "Plan.levelDays" };

/**
 * The plan's own work the way the team board counts it (backend-node/src/resource-workload.ts): each row with nothing
 * under it, once per person on it, its man-days shared, with the task under its heading as its piece of work.
 */
function planCommitments(schedule: ProjectSchedule): Commitment[] {
  const rows = flattenTasks(schedule.tasks),
    byId = new Map(rows.map((row) => [row.id, row]));
  const groupOf = (row: ScheduleTask) => {
    let top = row;
    for (let parent = top.parentId === null ? undefined : byId.get(top.parentId); parent && parent.kind !== "phase"; parent = top.parentId === null ? undefined : byId.get(top.parentId)) top = parent;
    return `Project-${top.id}`;
  };
  return rows
    .filter((row) => row.kind !== "phase" && !row.children.length)
    .flatMap((row) => {
      const owners = row.pics.filter((pic) => pic.active !== false).map((pic) => pic.id);
      // As backend-node/src/resource-workload.ts builds them: people typed per day load each PIC with their share of each
      // day, and outsourced manpower is the supplier's, so its row carries no man-days for its PIC.
      const outsourced = row.laborSource === "Outsourced",
        people = row.peopleByDay ?? [];
      const byDay = !outsourced && people.length && row.planStart ? peopleShares(row.planStart, people, owners.length || 1) : null;
      return (owners.length ? owners : [null]).map((ownerId): Commitment => ({
        key: `Project-${row.id}-${ownerId ?? "none"}`,
        workKey: `Project-${row.id}`,
        group: groupOf(row),
        type: "Project",
        entityId: schedule.projectId,
        ownerId,
        reference: `${schedule.projectNo} · ${row.wbs}`,
        title: row.name,
        customer: "",
        start: row.planStart,
        end: row.planFinish,
        manDays: outsourced ? null : byDay ? sharesTotal(byDay) : Number(row.planManDays) / (owners.length || 1),
        progress: Number(row.percentComplete),
        status: row.status,
        ...(byDay ? { byDay } : {}),
      }));
    });
}
/** The dates the by-member view reads everyone's other work for: the plan's own, at most the 400 days the board allows. */
function memberWindowOf(schedule: ProjectSchedule, today: string, focusDay?: string | null) {
  const from = schedule.summary.planStart ?? today,
    finish = schedule.summary.planFinish ?? from;
  const to = finish < from ? from : finish > ganttShift(from, 399) ? ganttShift(from, 399) : finish;
  if (focusDay && (focusDay < from || focusDay > to)) {
    const week = ganttWindow("week", focusDay);
    return { from: week.start, to: week.end };
  }
  return { from, to };
}
/** A member's bar colour by its tone: on plan blue, done green, late red (outlined too), not started slate. */
const MEMBER_FILL: Record<string, string> = { blue: "var(--blue)", green: "var(--green)", red: "var(--red)", amber: "var(--amber)", violet: "var(--violet)", slate: "var(--n-400)" };
/**
 * A row on a person's line (owner 2026-12-09): "row · % · used/plan days", the days used from the hours confirmed in My
 * Work (8 hours = 1 day), the plan's man-days shared between the row's people as the board counts them.
 */
export function workText(item: { reference: string; title: string; progress: number; manDays: number | null }, task: { actualHours?: number } | undefined, t: (key: string) => string): string {
  const wbs = item.reference.split(" · ").pop() ?? "";
  const used = Math.round(((task?.actualHours ?? 0) / 8) * 10) / 10;
  const plan = item.manDays === null ? 0 : Math.round(item.manDays * 10) / 10;
  return `${wbs ? `${wbs} ` : ""}${item.title} · ${Math.round(item.progress)}%${plan ? ` · ${used}/${plan} ${t("days")}` : ""}`;
}
/** Project numbers in natural order: PJ26009 before PJ26010. */
const byProjectNumber = (a: { number: string }, b: { number: string }) => a.number.localeCompare(b.number, "en", { numeric: true, sensitivity: "base" });
const isLeafTask = (task: ScheduleTask) => task.kind !== "phase" && task.children.length === 0;

/**
 * The plan by member (owner request 2026-11-04): one row per person on the plan, with what they are on now or next, their
 * rows here and their other work in the plan's dates (grey), and the days their work overlaps (amber) or is more than
 * they have (red) marked under their bars. `board` is the team board's read of everyone's work; this project's own work
 * comes from the plan on screen, which may be newer. Rows nobody is on come last.
 */
function memberGanttRows({
  schedule,
  board,
  span,
  today,
  opened,
  selectedTaskId,
  selectedMemberId,
  t,
  onOpenTask,
  onToggle,
}: {
  schedule: ProjectSchedule;
  board: TeamBoardData | null;
  span: { from: string; to: string };
  today: string;
  /** The people (and "none") opened to their rows; the rest show everything on their one line. */
  opened: ReadonlySet<string>;
  selectedTaskId: number | null;
  selectedMemberId: number | null;
  t: (key: string) => string;
  onOpenTask: (taskId: number) => void;
  onToggle: (key: string) => void;
}): GanttRowSpec[] {
  const out: GanttRowSpec[] = [];
  const rows = flattenTasks(schedule.tasks);
  const byId = new Map(rows.map((task) => [task.id, task]));
  const holidays = schedule.holidays ?? [];
  const planWork = planCommitments(schedule);
  // This project's work comes from the plan on screen, which may be newer than the board's read.
  const otherWork = (board?.items ?? []).filter((item) => !(item.type === "Project" && item.entityId === schedule.projectId));
  const meetings = outlookLoad(board?.outlook ?? []);
  const spanDays = boardDays(span.from, Math.ceil((dayNumber(span.to) - dayNumber(span.from)) / 7) + 2, holidays, today).filter((day) => day.date >= span.from && day.date <= span.to);
  const people = new Map<number, string>();
  for (const task of rows) if (task.kind !== "phase") for (const pic of task.pics) if (pic.active !== false && !people.has(pic.id)) people.set(pic.id, pic.name);
  const overlapTitle = (day: Overlap) =>
    `${date(day.date)} · ${day.work.map((item) => (item.hidden ? t("TeamBoard.hiddenWork") : [item.reference, item.title].filter(Boolean).join(" "))).join(" · ")}`;
  const taskRows = (owned: ScheduleTask[], person: string) => {
    const depthOf = new Map<number, number>();
    return owned.map((task): GanttRowSpec => {
      const depth = task.parentId !== null && depthOf.has(task.parentId) ? depthOf.get(task.parentId)! + 1 : 1;
      depthOf.set(task.id, depth);
      return {
        key: `member:${person}:task:${task.id}`,
        depth,
        kind: task.children.length ? "phase" : "task",
        label: (
          <>
            <span className="mono">{task.wbs}</span> {task.name}
          </>
        ),
        meta: [t(task.status), `${Math.round(Number(task.percentComplete))}%`].join(" · "),
        onOpen: () => onOpenTask(task.id),
        start: task.planStart,
        finish: task.planFinish,
        progress: Number(task.percentComplete),
        tone: scheduleTone(task, today),
        selected: selectedTaskId === task.id && (selectedMemberId === null || String(selectedMemberId) === person),
        title: `${task.wbs} ${task.name} · ${task.planStart ?? "—"} → ${task.planFinish ?? "—"} · ${Math.round(Number(task.percentComplete))}%`,
      };
    });
  };
  const otherLabel = (item: Commitment) =>
    t(
      item.type === "Project"
        ? "Plan.memberOtherProject"
        : item.type === "Inquiry"
          ? "TeamBoard.listRfq"
          : item.type === "Estimate"
            ? "TeamBoard.listEst"
            : item.taskKind === "Appointment"
              ? "TeamBoard.listAppointment"
              : "TeamBoard.kindTask",
    );
  for (const [personId, name] of [...people].sort((a, b) => a[1].localeCompare(b[1]))) {
    const key = String(personId);
    const owned = rows.filter((task) => task.kind !== "phase" && task.pics.some((pic) => pic.id === personId && pic.active !== false));
    const mine = planWork.filter((item) => item.ownerId === personId);
    const others = otherWork
      .filter((item) => item.ownerId === personId && item.start && (item.end ?? item.start) >= span.from && item.start <= span.to)
      .sort((a, b) => (a.start ?? "").localeCompare(b.start ?? ""));
    const all = [...mine, ...others];
    const overlaps = overlapDays(all, span.from, span.to, holidays);
    const capacity = weeklyCapacity(board?.capacities.find((entry) => entry.userId === personId)?.daysPerWeek);
    const overDates = withOutlook(dailyLoad(all, spanDays, capacity, holidays), (day) => meetings.get(`${personId}|${day}`) ?? 0)
      .filter((day) => day.available > 0 && (day.utilisation ?? 0) > 100)
      .map((day) => day.date);
    // What they are on today, else what comes next.
    const open = owned.filter((task) => !task.children.length && task.status !== "Done" && Number(task.percentComplete) < 100 && task.planStart && task.planFinish);
    const now = open.filter((task) => task.planStart! <= today && task.planFinish! >= today);
    const next = open.filter((task) => task.planStart! > today).sort((a, b) => a.planStart!.localeCompare(b.planStart!))[0];
    const doing = now.length
      ? `${t("Plan.memberNow")} ${now
          .slice(0, 2)
          .map((task) => `${task.wbs} ${task.name}`)
          .join(", ")}${now.length > 2 ? ` +${now.length - 2}` : ""}`
      : next
        ? `${t("Plan.memberNext")} ${next.wbs} ${next.name} (${date(next.planStart)})`
        : t("Plan.memberIdle");
    const alerts: GanttAlert[] = [
      ...dateRuns(
        overlaps.map((day) => day.date),
        holidays,
      ).map((run) => ({
        key: `overlap-${run.start}`,
        ...run,
        tone: "amber" as const,
        title: overlaps
          .filter((day) => day.date >= run.start && day.date <= run.finish)
          .map(overlapTitle)
          .join("\n"),
      })),
      ...dateRuns(overDates, holidays).map((run) => ({
        key: `over-${run.start}`,
        ...run,
        tone: "red" as const,
        title: `${t("Plan.memberOverTitle")} · ${date(run.start)}${run.finish !== run.start ? ` – ${date(run.finish)}` : ""}`,
      })),
    ];
    const expanded = opened.has(key);
    out.push({
      key: `member:${key}`,
      depth: 0,
      kind: "project",
      label: name,
      expandable: true,
      expanded,
      onToggle: () => onToggle(key),
      meta: [
        doing,
        t("Plan.memberTasks").replace("{n}", String(open.length)),
        ...(overlaps.length ? [t("Plan.memberOverlapDays").replace("{n}", String(overlaps.length))] : []),
        ...(overDates.length ? [t("Plan.memberOverDays").replace("{n}", String(overDates.length))] : []),
      ].join(" · "),
      ...(overlaps.length || overDates.length ? { status: <Badge tone={overDates.length ? "red" : "amber"}>{t(overDates.length ? "Plan.memberOverBadge" : "Plan.memberOverlapBadge")}</Badge> } : {}),
      start: null,
      finish: null,
      tone: "slate",
      title: `${name} · ${doing}`,
      segments: [
        ...mine.map((item) => {
          const tone = scheduleTone({ status: item.status, planFinish: item.end, percentComplete: item.progress }, today);
          const text = workText(item, byId.get(Number(item.workKey.slice("Project-".length))), t);
          return {
            key: item.key,
            start: item.start,
            finish: item.end,
            tone,
            label: text,
            color: MEMBER_FILL[tone] ?? "var(--blue)",
            ink: "var(--surface)",
            late: tone === "red",
            title: `${text} · ${date(item.start)} – ${date(item.end)}`,
          };
        }),
        ...others.map((item) => {
          const text = item.hidden ? t("TeamBoard.hiddenWork") : [item.reference, item.title].filter(Boolean).join(" · ");
          return {
            key: item.key,
            start: item.start,
            finish: item.end,
            tone: "slate" as const,
            label: text,
            color: "var(--n-200)",
            ink: "var(--ink-soft)",
            title: item.hidden ? text : `${otherLabel(item)} · ${text}`,
          };
        }),
      ],
      ...(alerts.length ? { alerts } : {}),
    });
    if (!expanded) continue;
    out.push(...taskRows(owned, key));
    for (const item of others)
      out.push({
        key: `member:${key}:other:${item.key}`,
        depth: 1,
        kind: "task",
        tone: "slate",
        start: item.start,
        finish: item.end,
        label: (
          <>
            <span className="plan-member-other">{otherLabel(item)}</span> {item.hidden ? t("TeamBoard.hiddenWork") : [item.reference, item.title].filter(Boolean).join(" ")}
          </>
        ),
        ...(item.customer ? { meta: item.customer } : {}),
        title: `${item.hidden ? t("TeamBoard.hiddenWork") : `${item.reference} ${item.title}`} · ${item.start ?? "—"} → ${item.end ?? "—"}`,
      });
  }
  // Rows nobody is on yet, so they are not missed.
  const unassigned = rows.filter((task) => task.kind !== "phase" && !task.children.length && !task.pics.some((pic) => pic.active !== false));
  if (unassigned.length) {
    const expanded = opened.has("none");
    out.push({
      key: "member:none",
      depth: 0,
      kind: "project",
      label: t("Plan.memberUnassigned"),
      meta: t("Plan.memberTasks").replace("{n}", String(unassigned.length)),
      expandable: true,
      expanded,
      onToggle: () => onToggle("none"),
      start: null,
      finish: null,
      tone: "slate",
      title: t("Plan.memberUnassigned"),
      // Nobody's yet: pale amber, each named, so a head sees what to hand out (owner 2026-12-09).
      segments: unassigned.map((task) => ({
        key: `none:${task.id}`,
        start: task.planStart,
        finish: task.planFinish,
        tone: "amber" as const,
        label: `${task.wbs} ${task.name}`,
        color: "var(--amber-soft)",
        ink: "var(--amber-text)",
        title: `${task.wbs} ${task.name} · ${date(task.planStart)} – ${date(task.planFinish)}`,
      })),
    });
    if (expanded) out.push(...taskRows(unassigned, "none"));
  }
  return out;
}

/**
 * Projects > Plan: a project's schedule, edited on the Sheet (PlanSheet.tsx), or read by member or as people per day. A
 * row opens the task drawer, where the PIC, the PM or an Admin updates progress (canProgress) and the plan owner edits
 * the row. Reloads keep the plan on screen instead of blanking it.
 */
export function ProductionProjectSchedule({ bootstrap, notify, preferredProjectId, preferredTaskId, onPreferredConsumed, lockedProject = false }: ProductionPlanningProps) {
  const uiText = useUiText();
  const changeWords = useChangeWords(bootstrap.team);
  useActivitySubView("projects-schedule");
  const allowed = bootstrap.permissions.includes("schedule.read");
  const storageKey = planProjectStorageKey(bootstrap.user.id);
  const today = isoToday();
  const [projects, setProjects] = useState<ProjectOverviewItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [schedule, setSchedule] = useState<ProjectSchedule | null>(null);
  const [loadingProjects, setLoadingProjects] = useState(allowed);
  const [loadingSchedule, setLoadingSchedule] = useState(false);
  const [error, setError] = useState("");
  // A link names the project and the task open in the drawer; a plan opened from elsewhere names them in the props.
  const [opened, place] = useScreenPlace();
  const linkedProjectId = opened[0] === "plan" ? placeId(opened, 1) : null;
  const linkedTaskId = opened[0] === "plan" && opened[2] === "task" ? placeId(opened, 3) : null;
  const [zoom, setZoom] = useLinkedState<GanttZoomChoice>("zoom", "fit", PLAN_ZOOM_LINK);
  const [anchor, setAnchor] = useState(today);
  // The plan is edited in one place, the Sheet, typed like the team's Excel Gantt (PlanSheet.tsx, owner 2026-11-24); its
  // Headings only view is the Master Plan.
  const [level, setLevel] = useLinkedState<PlanLevel>("level", "sheet", PLAN_LEVEL_LINK);
  const [viewFocus, setViewFocus] = useState<PlanViewFocus | null>(null);
  const focus = viewFocus?.projectId === selectedId ? viewFocus : null;
  const changeLevel = (next: PlanLevel) => {
    setViewFocus(null);
    setDailyPeople(false);
    setLevel(next);
  };
  const sheetView = level === "sheet";
  // The People table: the same rows against the days, people per day typed like a spreadsheet (PlanPeopleGrid.tsx).
  const peopleView = level === "people";
  // Person-days cards first (owner 2026-12-09); the day-by-day table behind a button, for this visit.
  const [dailyPeople, setDailyPeople] = useState(false);
  // The page's own overlay rather than the browser's full screen, so the task drawer, dialogs and toasts still open over it.
  const { ref: fullscreenRef, active: fullscreenActive, toggle: toggleFullscreen } = useFullscreen<HTMLDivElement>({ overlayOnly: true });
  // The colour key is closed until asked for, and stays the way the reader left it.
  const [legendOpen, setLegendOpen] = useState(() => typeof window !== "undefined" && readLegendOpen());
  const toggleLegend = () =>
    setLegendOpen((open) => {
      saveLegendOpen(!open);
      return !open;
    });
  const [drawerTaskId, setDrawerTaskId] = useState<number | null>(preferredTaskId ?? linkedTaskId);
  const [baselineOpen, setBaselineOpen] = useState(false);
  // Dialogs keep the row they opened on, so a background reload never swaps in a newer version unseen.
  const [progressTask, setProgressTask] = useState<ScheduleTask | null>(null);
  const [editTask, setEditTask] = useState<ScheduleTask | null>(null);
  const [drawerError, setDrawerError] = useState("");
  const [drawingTask, setDrawingTask] = useState<{ projectId: number; taskId: number } | null>(null);
  const [answerRequest, setAnswerRequest] = useState<ScheduleUpdate | null>(null);
  const [saving, setSaving] = useState(false);
  const scheduleRequestId = useRef(0);
  // The plan as last read, handed to the Sheet so it saves its next edit on that read without waiting for a redraw.
  const lastLoaded = useRef<ProjectSchedule | null>(null);
  const loadProjects = useCallback(async () => {
    if (!allowed) return;
    setLoadingProjects(true);
    setError("");
    try {
      const loaded = [...(await listProjectOverview({ includeClosed: true })).items].sort(byProjectNumber);
      setProjects(loaded);
      // The current pick wins, so Refresh never snaps back; a deep link only seeds the first pick.
      setSelectedId((current) => {
        if (current && loaded.some((project) => project.id === current)) return current;
        const linked = preferredProjectId ?? linkedProjectId;
        if (linked && loaded.some((project) => project.id === linked)) {
          try {
            window.localStorage.setItem(storageKey, String(linked));
          } catch {
            /* Remembering the project is a convenience. */
          }
          return linked;
        }
        let remembered: number | null = null;
        try {
          remembered = Number(window.localStorage.getItem(storageKey)) || null;
        } catch {
          remembered = null;
        }
        if (remembered && loaded.some((project) => project.id === remembered)) return remembered;
        return loaded.find((project) => project.status !== "Closed")?.id ?? loaded[0]?.id ?? null;
      });
      // Used once: a later visit to the Plan opens the remembered project, not this link's drawer again.
      if (preferredProjectId || preferredTaskId) onPreferredConsumed?.();
    } catch (requestError) {
      setError(toError(requestError));
    } finally {
      setLoadingProjects(false);
    }
  }, [allowed, preferredProjectId, preferredTaskId, linkedProjectId, onPreferredConsumed, storageKey]);
  // A reload keeps the current plan on screen; only switching projects clears it.
  const loadSchedule = useCallback(async () => {
    const requestId = ++scheduleRequestId.current;
    if (!selectedId) {
      setSchedule(null);
      setLoadingSchedule(false);
      return;
    }
    setLoadingSchedule(true);
    setError("");
    try {
      const loaded = await apiRequest<ProjectSchedule>(`/api/v1/projects/${selectedId}/schedule`);
      if (scheduleRequestId.current === requestId && loaded.projectId === selectedId) {
        setSchedule(loaded);
        lastLoaded.current = loaded;
      }
    } catch (requestError) {
      if (scheduleRequestId.current === requestId) setError(toError(requestError));
    } finally {
      if (scheduleRequestId.current === requestId) setLoadingSchedule(false);
    }
  }, [selectedId]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadProjects();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProjects]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadSchedule();
    }, 0);
    return () => {
      window.clearTimeout(timer);
      scheduleRequestId.current += 1;
    };
  }, [loadSchedule]);
  // The address names the open project and task, so it is a link to them.
  useEffect(() => {
    if (selectedId) place(["plan", selectedId, ...(drawerTaskId ? ["task", drawerTaskId] : [])], "replace");
  }, [selectedId, drawerTaskId, place]);
  // By member: everyone's other work over the plan's dates comes from the team board, read when the view opens.
  const [memberWork, setMemberWork] = useState<{ key: string; data: TeamBoardData | null; error: string } | null>(null);
  // People start folded, everything of theirs on one line (owner 2026-12-09); this holds the ones opened.
  const [memberOpen, setMemberOpen] = useState<Set<string>>(() => new Set());
  const memberFocus = level === "member" && focus?.memberId != null ? focus : null;
  const memberSpan = schedule && level === "member" ? memberWindowOf(schedule, today, memberFocus?.day) : null;
  const memberKey = schedule && memberSpan ? `${schedule.projectId}|${memberSpan.from}|${memberSpan.to}` : "";
  useEffect(() => {
    if (!memberKey) return;
    const [, from, to] = memberKey.split("|");
    let current = true;
    const timer = window.setTimeout(() => {
      loadTeamBoard(from!, to!)
        .then((data) => {
          if (current) setMemberWork({ key: memberKey, data, error: "" });
        })
        .catch((failure: unknown) => {
          if (current) setMemberWork({ key: memberKey, data: null, error: toError(failure) });
        });
    }, 0);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [memberKey]);
  const selectProject = (nextId: number | null) => {
    scheduleRequestId.current += 1;
    setViewFocus(null);
    setSchedule(null);
    setDrawerTaskId(null);
    setZoom("fit");
    setBaselineOpen(false);
    setProgressTask(null);
    setEditTask(null);
    setAnswerRequest(null);
    setDrawerError("");
    setLoadingSchedule(Boolean(nextId));
    setSelectedId(nextId);
    try {
      if (nextId) window.localStorage.setItem(storageKey, String(nextId));
    } catch {
      /* Remembering the project is a convenience. */
    }
  };
  const planTeam = usePlanTeam(bootstrap, schedule?.projectId === selectedId ? schedule : null);
  /*
   * Expand (owner 2026-12-09, "จะได้เห็นแผนงานได้กว้างๆ"): the same overlay, from a button on the plan's top line, and
   * remembered per person, so a planner who works expanded opens the next plan expanded. Esc or Collapse leaves it.
   */
  const expandedKey = planExpandedStorageKey(bootstrap.user.id);
  const expandRestored = useRef(false);
  // Drawn when the plan of the chosen project has loaded with something to show (the overlay needs its element).
  const loadedPlan = schedule?.projectId === selectedId ? schedule : null;
  const planDrawn = Boolean(allowed && loadedPlan?.summary && (loadedPlan.tasks.length || sheetView));
  useEffect(() => {
    if (expandRestored.current || !planDrawn) return;
    expandRestored.current = true;
    if (readStored(expandedKey) === "1" && !fullscreenActive) void toggleFullscreen();
  }, [planDrawn, expandedKey, fullscreenActive, toggleFullscreen]);
  useEffect(() => {
    if (expandRestored.current) writeStored(expandedKey, fullscreenActive ? "1" : "0");
  }, [fullscreenActive, expandedKey]);
  // Create baseline asked for from Project actions (plan-baseline-request.ts), taken once this project's plan is loaded.
  const mayBaseline = Boolean(loadedPlan?.canBaseline && loadedPlan.tasks.length);
  useEffect(() => {
    const take = () => {
      if (!loadedPlan || !takePlanBaseline(loadedPlan.projectId)) return;
      if (mayBaseline) setBaselineOpen(true);
      else notify(uiText("Plan.baselineNotAllowed"));
    };
    take();
    return onPlanBaselineRequest(take);
  }, [loadedPlan, mayBaseline, notify, uiText]);
  if (!allowed)
    return (
      <>
        <PageHeader eyebrow="PROJECT CONTROL" title={uiText("Plan.title")} subtitle="Plan.subtitle" />
        <PermissionNotice permission="schedule.read" message="ผู้ดูแลระบบต้องเพิ่มสิทธิ์ Schedule Read ให้บทบาทนี้" />
      </>
    );
  const activeSchedule = schedule?.projectId === selectedId ? schedule : null;
  const selectedProject = projects.find((project) => project.id === selectedId) ?? null;
  const rows = activeSchedule ? flattenTasks(activeSchedule.tasks) : [];
  const taskById = new Map(rows.map((task) => [task.id, task] as const));
  const openRowView = (taskId: number, day: string | null, memberId: number | null) => {
    const task = taskById.get(taskId);
    if (!activeSchedule || !task || task.kind === "phase") return;
    if (memberId !== null && !task.pics.some((pic) => pic.id === memberId && pic.active !== false)) return;
    setViewFocus({ projectId: activeSchedule.projectId, taskId, day, memberId });
    if (memberId !== null) {
      setMemberOpen((current) => new Set(current).add(String(memberId)));
      if (day) {
        setAnchor(day);
        setZoom("week");
      }
    }
    setLevel(memberId === null ? "people" : "member");
    // A row shown "by day" opens the day-by-day People table, where that row is revealed.
    if (memberId === null) setDailyPeople(true);
  };
  const canPlan = Boolean(activeSchedule?.canPlan);
  const canAnswerRequests = activeSchedule ? canAnswerDayRequests(activeSchedule, bootstrap.permissions.includes("schedule.plan")) : false;
  const pendingDayRequests = activeSchedule?.recentUpdates.filter((update) => update.field === "request" && update.requestDays > 0 && !update.answer) ?? [];
  const pendingTaskIds = new Set(pendingDayRequests.map((request) => request.taskId));
  const target = selectedProject?.targetDelivery ?? null;
  const range =
    zoom === "fit" ? ganttFitWindow([activeSchedule?.summary.planStart, activeSchedule?.summary.planFinish, target, ...rows.map((task) => task.forecastFinish)], today) : ganttWindow(zoom, anchor);
  /**
   * The bin on a row the plan owner may delete, with the rows under it: none has started, holds a member's own task or
   * waits on a day request. A Resource Plan row is deleted where it was made; the server also refuses a row other work
   * refers to, and says so. A row that cannot be deleted keeps a dimmed bin that says why (SUP-2026-00014), for anyone
   * who may change the plan; readers see no bin.
   */
  // Whoever may add or change any row of this plan sees bins; a reader does not.
  const changesPlan = canPlan || Boolean(activeSchedule && flattenTasks(activeSchedule.tasks).some((row) => row.canEditOwn));
  const deleteBlock = (task: ScheduleTask): string => {
    const removing = flattenTasks([task]);
    if (removing.some((row) => !canPlan && !row.canEditOwn)) return "Plan.deleteOthers";
    if (removing.some((row) => row.status !== "Not Started" || Number(row.percentComplete) > 0 || row.actualStart || row.actualFinish || Number(row.actualManDays) > 0)) return "Plan.deleteProgress";
    if (removing.some((row) => row.kind === "detail")) return "Plan.deleteDetail";
    if (removing.some((row) => pendingTaskIds.has(row.id))) return "Plan.deletePending";
    if (removing.some((row) => row.managedByResourcePlan)) return "Plan.deleteResourcePlan";
    return "";
  };
  const binFor = (task: ScheduleTask): GanttRowSpec["remove"] => {
    if (!changesPlan || saving) return undefined;
    const block = deleteBlock(task);
    if (block) {
      const reason = uiText(block);
      return { label: uiText("Plan.deleteRow"), reason, onRemove: () => notify(`${task.wbs} ${task.name} · ${reason}`) };
    }
    const removing = flattenTasks([task]);
    return {
      label: uiText("Plan.deleteRow"),
      onRemove: () => {
        void deleteRow(
          task,
          removing.map((row) => row.id),
        );
      },
    };
  };
  const deleteRow = async (task: ScheduleTask, removing: number[]) => {
    if (!activeSchedule) return;
    const confirmation = uiText("Plan.deleteConfirm").replace("{name}", task.name) + (removing.length > 1 ? `\n${uiText("Plan.deleteChildren").replace("{count}", String(removing.length - 1))}` : "");
    if (!(await confirmDialog(confirmation, { danger: true }))) return;
    setSaving(true);
    setError("");
    try {
      await apiRequest(`/api/v1/schedule/tasks/${task.id}`, { method: "DELETE", body: JSON.stringify({ scheduleVersion: activeSchedule.scheduleVersion, rowVersion: task.rowVersion }) });
      notify(`${activeSchedule.projectNo} · ${task.name} ${uiText("Plan.rowDeleted")}`);
      // The drawer does not stay on a row that is gone.
      if (drawerTaskId !== null && removing.includes(drawerTaskId)) setDrawerTaskId(null);
    } catch (failure) {
      if (isConcurrencyConflict(failure)) notify(`${activeSchedule.projectNo} · ${task.wbs} ${uiText("Plan.changedReloaded")}`);
      else {
        setError(toError(failure));
        notify(`${activeSchedule.projectNo} · ${task.wbs} ${uiText("Plan.saveFailed")}`);
      }
    } finally {
      await loadSchedule();
      setSaving(false);
    }
  };
  // By member (owner request 2026-11-04): one row per person on the plan with their rows here, their other work faint,
  // and the days it overlaps (amber) or is more than they have (red) marked under their bars.
  const memberView = level === "member";
  const memberBoard = memberWork && memberWork.key === memberKey ? memberWork : null;
  const memberRows =
    memberView && activeSchedule && memberSpan
      ? memberGanttRows({
          schedule: activeSchedule,
          board: memberBoard?.data ?? null,
          span: memberSpan,
          today,
          opened: memberOpen,
          selectedTaskId: drawerTaskId ?? memberFocus?.taskId ?? null,
          selectedMemberId: drawerTaskId ? null : (memberFocus?.memberId ?? null),
          t: uiText,
          onOpenTask: setDrawerTaskId,
          onToggle: (key) =>
            setMemberOpen((current) => {
              const next = new Set(current);
              if (next.has(key)) next.delete(key);
              else next.add(key);
              return next;
            }),
        })
      : [];
  // Expand all / Collapse all open or close every member at once.
  const memberKeys = memberRows.filter((row) => row.expandable && row.depth === 0).map((row) => row.key.slice("member:".length));
  const anyFolded = memberKeys.some((key) => !memberOpen.has(key));
  const expandAll = () => setMemberOpen(new Set(memberKeys));
  const collapseAll = () => setMemberOpen(new Set());
  const drawerTask = drawerTaskId === null ? null : (taskById.get(drawerTaskId) ?? null);
  const saveTaskProgress = async (task: ScheduleTask, patch: Partial<MyWorkProgressInput>, message: string) => {
    if (!activeSchedule) return;
    setSaving(true);
    setDrawerError("");
    try {
      await apiRequest(`/api/v1/schedule/tasks/${task.id}/updates`, {
        method: "POST",
        body: JSON.stringify({
          scheduleVersion: activeSchedule.scheduleVersion,
          rowVersion: task.rowVersion,
          percentComplete: Number(task.percentComplete),
          status: task.status,
          actualStart: task.actualStart,
          actualFinish: task.actualFinish,
          forecastFinish: task.forecastFinish,
          remark: task.remark ?? "",
          ...patch,
        }),
      });
      notify(`${activeSchedule.projectNo} · ${message}`);
      await loadSchedule();
    } catch (failure) {
      if (isConcurrencyConflict(failure)) {
        notify(`${activeSchedule.projectNo} · ${task.wbs} ${uiText("Plan.changedReloaded")}`);
        await loadSchedule();
      } else {
        // Shown in the drawer, where the user is; the page-level error sits behind its backdrop.
        setDrawerError(toError(failure));
        notify(`${activeSchedule.projectNo} · ${task.wbs} ${uiText("Plan.saveFailed")}`);
        await loadSchedule();
      }
    } finally {
      setSaving(false);
    }
  };
  // Create baseline is in Project actions on the project's page (plan-baseline-request.ts); elsewhere a button on the line.
  const canBaseline = Boolean(activeSchedule?.canBaseline && rows.length);
  const baselineLabel = activeSchedule?.latestBaseline ? `${uiText("Create baseline")} · R${activeSchedule.latestBaseline.revision}` : uiText("Create baseline");
  const summary = activeSchedule?.summary;
  const planned = summary?.plannedProgress === null || summary?.plannedProgress === undefined ? null : Math.round(summary.plannedProgress);
  const slip = summary?.slipDays ?? selectedProject?.slipDays ?? null;
  const levelSwitch = (
    <div className="seg-control plan-level" role="group" aria-label={uiText("Plan.levelLabel")} data-guide="plan.level">
      {(["sheet", "member", "people"] as const).map((value) => (
        <button key={value} type="button" className={level === value ? "on" : ""} aria-pressed={level === value} onClick={() => changeLevel(value)}>
          {uiText(PLAN_LEVEL_LABEL[value])}
        </button>
      ))}
    </div>
  );
  /* The row under the panel's top edge held the view switch and the Gantt's own controls. The Sheet and Daily
     staffing have no Gantt controls, so once the switch moves up to the plan's line that row is empty: the rows of
     the plan take its height instead. */
  const showGanttControls = fullscreenActive || (!sheetView && !peopleView);
  return (
    <>
      <Toolbar>
        {/* One box to find and pick the project: typed search over number, name and customer. */}
        <div className="plan-project-picker" data-guide="plan.project" style={lockedProject ? { display: "none" } : undefined}>
          <SearchSelect
            value={selectedId === null ? "" : String(selectedId)}
            label={uiText("Project")}
            placeholder={uiText("Plan.findProject")}
            options={projects.map((project) => ({
              value: String(project.id),
              label: `${project.number} · ${project.name}${project.status === "Closed" ? ` (${uiText("Closed")})` : ""}`,
              detail: project.customerName,
            }))}
            onChange={(value) => selectProject(value ? Number(value) : null)}
            noMatchText={uiText("CRM.noMatch")}
            clearLabel={uiText("CRM.clearChoice")}
            showLabel={uiText("CRM.showOptions")}
            moreText={uiText("CRM.listCut")}
          />
        </div>
        {/* The plan in brief, beside the project it belongs to. Late and blocked counts are on the quick filters below. */}
        {activeSchedule && summary ? (
          <span className="plan-brief" aria-label={uiText("Plan.summary")}>
            {lockedProject ? null : <HealthBadge health={summary.health ?? selectedProject?.health ?? "No plan"} />}
            <strong title={`${uiText("Progress")}${planned !== null ? ` · ${uiText("Portfolio.plannedToday")} ${planned}%` : ""}`}>{number(Number(summary.percentComplete), 0)}%</strong>
            <span className="muted" title={uiText("Plan period")}>
              {summary.planStart ? `${date(summary.planStart)} – ${date(summary.planFinish)}` : uiText("Not planned")}
            </span>
            <span>
              {uiText("Target delivery")} <strong>{target ? date(target) : "—"}</strong>
              {slip !== null ? <em className={slip > 0 ? "late" : undefined}>{uiText("Portfolio.slipDays").replace("{n}", slip > 0 ? `+${slip}` : String(slip))}</em> : null}
            </span>
            {loadingSchedule ? (
              <span className="plan-brief-loading" role="status">
                <span className="spinner" />
                {uiText("Plan.refreshing")}
              </span>
            ) : null}
          </span>
        ) : null}
        {/* Man-hours ride in this toolbar on a slim line of their own (CSS order), not a boxed band under it (owner 2026-12-09). */}
        {activeSchedule?.manHours && summary ? <PlanManHours projectId={activeSchedule.projectId} data={activeSchedule.manHours} onChanged={loadSchedule} /> : null}
        {/* The view switch and Expand are one group: on a narrow window they move to the next line together, and the
            brief beside them takes the room that is left before either of them moves (owner 2026-12-09, 16:9 notebook). */}
        <span className="plan-top-actions">
          {activeSchedule && summary && !fullscreenActive ? levelSwitch : null}
          {planDrawn && !fullscreenActive ? (
            <button type="button" className="btn default" data-guide="plan.expand" title={uiText("Plan.expandHint")} onClick={() => void toggleFullscreen()}>
              <Icon name="maximize" />
              {uiText("Plan.expand")}
            </button>
          ) : null}
          {canBaseline && !lockedProject && !fullscreenActive ? (
            <button type="button" className="btn default" data-guide="plan.baseline" onClick={() => setBaselineOpen(true)}>
              <Icon name="gitBranch" />
              {baselineLabel}
            </button>
          ) : null}
        </span>
      </Toolbar>
      {error ? (
        <LoadError
          message={error}
          retry={() => {
            void (selectedId ? loadSchedule() : loadProjects());
          }}
        />
      ) : null}
      {activeSchedule && summary ? (
        <>
          <Panel flush>
            {rows.length || sheetView ? (
              <div ref={fullscreenRef} className={`plan-gantt${fullscreenActive ? " is-fullscreen" : ""}`} data-guide="plan.gantt">
                {fullscreenActive ? (
                  <div className="plan-gantt-title">
                    <strong>
                      {activeSchedule.projectNo} · {activeSchedule.projectName}
                    </strong>
                    <HealthBadge health={summary.health ?? selectedProject?.health ?? "No plan"} />
                  </div>
                ) : null}
                {!showGanttControls ? null : (
                  <div className="plan-gantt-controls">
                    {fullscreenActive ? levelSwitch : null}
                    {peopleView || sheetView ? null : (
                      <GanttToolbar
                        zoom={zoom}
                        allowFit
                        compact
                        onZoom={(next) => {
                          setZoom(next);
                          setAnchor(today);
                        }}
                        onShift={(direction) => {
                          if (zoom !== "fit") setAnchor((value) => shiftGanttAnchor(zoom, value, direction));
                        }}
                        onToday={() => {
                          if (zoom === "fit") setZoom("quarter");
                          setAnchor(today);
                        }}
                      />
                    )}
                    <div className="gantt-nav" data-guide="plan.view">
                      {/* One button that flips: expand while anything is folded, otherwise collapse. */}
                      {peopleView || sheetView ? null : (
                        <button type="button" className="btn ghost sm" onClick={anyFolded ? expandAll : collapseAll}>
                          <Icon name={anyFolded ? "plus" : "minus"} />
                          {uiText(anyFolded ? "Expand all" : "Gantt.collapseAll")}
                        </button>
                      )}
                      {peopleView || sheetView ? null : (
                        <button type="button" className="btn ghost sm" aria-expanded={legendOpen} onClick={toggleLegend}>
                          <Icon name="help" />
                          {uiText("Plan.legendToggle")}
                        </button>
                      )}
                      {/* Full screen opens from More; the way back stays here, where the Gantt covers the page. */}
                      {fullscreenActive ? (
                        <button
                          type="button"
                          className="btn ghost sm"
                          title={uiText("Plan.expandExit")}
                          onClick={() => {
                            void toggleFullscreen();
                          }}
                        >
                          <Icon name="minimize" />
                          {uiText("Plan.expandExit")}
                        </button>
                      ) : null}
                    </div>
                  </div>
                )}
                {peopleView || sheetView || !legendOpen ? null : <GanttLegend baseline={Boolean(activeSchedule.latestBaseline)} target={Boolean(target)} />}
                {memberView ? (
                  <div className="info-strip plan-member-note" role="note" data-guide="plan.memberLegend">
                    <i className="plan-member-key amber" aria-hidden="true" />
                    <span>{uiText("Plan.memberLegendOverlap")}</span>
                    <i className="plan-member-key red" aria-hidden="true" />
                    <span>{uiText("Plan.memberLegendOver")}</span>
                    <span className="muted">{memberBoard?.error ? uiText("Plan.memberBoardFailed") : !memberBoard ? uiText("Plan.memberBoardLoading") : uiText("Plan.memberLegendHint")}</span>
                  </div>
                ) : null}
                {sheetView ? (
                  <PlanSheet
                    schedule={activeSchedule}
                    progressActor={{
                      userId: bootstrap.user.id,
                      overseesProject: activeSchedule.managerId === bootstrap.user.id || hasRole(bootstrap.user, "Admin"),
                      hasProgressPermission: bootstrap.permissions.includes("schedule.progress"),
                    }}
                    team={planTeam.team}
                    today={today}
                    lockedIds={pendingTaskIds}
                    notify={notify}
                    onReload={async () => {
                      await loadSchedule();
                      return lastLoaded.current;
                    }}
                    onOpenTask={setDrawerTaskId}
                    onOpenRowView={openRowView}
                    removeFor={binFor}
                    ensureMembers={(userIds) => ensureScheduleMembers(activeSchedule.projectId, activeSchedule.managerId, userIds)}
                    canAddSub={(task) => canTakeSubTasks(task, rows)}
                    project={
                      selectedProject
                        ? {
                            customerName: selectedProject.endUserName || selectedProject.customerName,
                            purchaseOrderNumber: selectedProject.purchaseOrderNumber,
                            leadEngineerName: selectedProject.leadEngineerName,
                            startDate: selectedProject.startDate || null,
                          }
                        : null
                    }
                  />
                ) : peopleView && !dailyPeople ? (
                  <PlanPersonDays
                    schedule={activeSchedule}
                    canEdit={canPlan}
                    meId={bootstrap.user.id}
                    today={today}
                    notify={notify}
                    onReload={loadSchedule}
                    onOpenTask={setDrawerTaskId}
                    onDaily={() => setDailyPeople(true)}
                    ensureMembers={(userIds) => ensureScheduleMembers(activeSchedule.projectId, activeSchedule.managerId, userIds)}
                  />
                ) : peopleView ? (
                  <>
                    <div className="ppd-back">
                      <button type="button" className="btn ghost sm" onClick={() => setDailyPeople(false)}>
                        <Icon name="chevronLeft" />
                        {uiText("Plan.levelDays")}
                      </button>
                    </div>
                    <PlanPeopleGrid
                      projectId={activeSchedule.projectId}
                      scheduleVersion={activeSchedule.scheduleVersion}
                      tasks={activeSchedule.tasks}
                      planManDays={activeSchedule.manHours ? activeSchedule.manHours.plannedManDays + (activeSchedule.manHours.outsourcedManDays ?? 0) : null}
                      holidays={activeSchedule.holidays ?? []}
                      canEdit={canPlan}
                      lockedIds={pendingTaskIds}
                      today={today}
                      notify={notify}
                      onReload={loadSchedule}
                      onOpenTask={setDrawerTaskId}
                      reveal={focus?.memberId === null ? focus : null}
                    />
                  </>
                ) : memberRows.length ? (
                  <GanttChart
                    rows={memberRows}
                    range={range}
                    today={today}
                    sideHeader="Plan.memberColumn"
                    label="Gantt.planLabel"
                    deliveryTarget={target}
                    revealRow={memberFocus ? `member:${memberFocus.memberId}:task:${memberFocus.taskId}` : undefined}
                  />
                ) : (
                  <EmptyState
                    icon="users"
                    title="Plan.notBrokenDown"
                    message="Plan.startWithHeading"
                    action={
                      <button className="btn ghost sm" type="button" onClick={() => changeLevel("sheet")}>
                        <Icon name="table" />
                        {uiText("Sheet.view")}
                      </button>
                    }
                  />
                )}
              </div>
            ) : loadingSchedule ? (
              <LoadingBlock>
                <LocalizedText text={"Loading…"} />
              </LoadingBlock>
            ) : (
              <EmptyState
                icon="calendar"
                title={uiText("This project has no schedule yet")}
                message={canPlan ? "Plan.startWithHeading" : "Project Manager, Leader หรือ Engineering Manager เป็นผู้สร้างแผน"}
                action={
                  canPlan ? (
                    <button className="btn primary sm" type="button" onClick={() => changeLevel("sheet")}>
                      <Icon name="plus" />
                      {uiText("Plan.addHeading")}
                    </button>
                  ) : undefined
                }
              />
            )}
          </Panel>
          {(() => {
            const projectHistory = activeSchedule.recentUpdates.filter((update) => (update.taskId === null || !taskById.has(update.taskId)) && historyShown(update)).slice(0, 20);
            return projectHistory.length ? (
              <details className="plan-project-history">
                <summary>
                  {uiText("Plan.projectHistory")} ({projectHistory.length})
                </summary>
                <ul className="plan-history">
                  {projectHistory.map((update) => (
                    <li key={update.id}>
                      <span className="plan-history-when">
                        {dateTime(update.occurredAt)} · {update.actor.name}
                      </span>
                      <span>
                        <strong>{changeWords(update).label}</strong>
                        {changeWords(update).detail ? ` · ${changeWords(update).detail}` : ""}
                        {historyReason(update)}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null;
          })()}
          {canAnswerRequests && pendingDayRequests.length ? (
            <Panel title="Requests waiting for the PM" subtitle="Accepting extends the task plan; rejecting leaves the dates unchanged" flush>
              <div className="panel-body">
                {pendingDayRequests.map((request) => {
                  const requestedTask = request.taskId ? (taskById.get(request.taskId) ?? null) : null;
                  return (
                    <div className="request-row" key={`pending:${request.id}`}>
                      <div className="request-head">
                        <Badge tone="amber">
                          +{request.requestDays} {"days"}
                        </Badge>
                        <strong>{requestedTask ? `${requestedTask.wbs} · ${requestedTask.name}` : `Task ${request.taskId ?? "—"}`}</strong>
                        <span className="muted">
                          <LocalizedText text={"requested by"} /> {request.actor.name} <LocalizedText text={"·"} /> {dateTime(request.occurredAt)}
                        </span>
                      </div>
                      <p className="muted">{request.comment || "No reason provided"}</p>
                      <button className="btn primary sm" type="button" disabled={!requestedTask} onClick={() => setAnswerRequest(request)}>
                        <Icon name="checkCircle" />
                        <LocalizedText text={"Review request"} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </Panel>
          ) : null}
        </>
      ) : loadingProjects || loadingSchedule ? (
        <Panel>
          <LoadingBlock>
            <LocalizedText text={"Loading schedule…"} />
          </LoadingBlock>
        </Panel>
      ) : (
        <Panel>
          <EmptyState icon="folder" title="No accessible project" message="สร้าง Project หรือขอสิทธิ์เข้าถึงโครงการก่อนเปิด Schedule" />
        </Panel>
      )}
      {drawerTask && activeSchedule ? (
        <PlanTaskDrawer
          task={drawerTask}
          schedule={activeSchedule}
          bootstrap={bootstrap}
          canPlan={canPlan}
          canAnswerRequests={canAnswerRequests}
          saving={saving || loadingSchedule}
          error={drawerError}
          notify={notify}
          onClose={() => {
            setDrawerTaskId(null);
            setDrawerError("");
          }}
          onPatch={(patch, message) => {
            void saveTaskProgress(drawerTask, patch, message);
          }}
          onDetails={() => setProgressTask(drawerTask)}
          onEditPlan={() => setEditTask(drawerTask)}
          onImportDrawing={() => setDrawingTask({ projectId: activeSchedule.projectId, taskId: drawerTask.id })}
          onReview={setAnswerRequest}
        />
      ) : null}
      {editTask && activeSchedule ? (
        <EditScheduleTaskModal
          bootstrap={bootstrap}
          schedule={activeSchedule}
          task={editTask}
          onClose={() => setEditTask(null)}
          onSaved={async () => {
            notify(`${activeSchedule.projectNo} · ${editTask.wbs} ${uiText("Schedule.rowSaved")}`);
            await loadSchedule();
          }}
          onDeleted={async () => {
            notify(`${activeSchedule.projectNo} · ${editTask.name} ${uiText("Plan.rowDeleted")}`);
            setDrawerTaskId(null);
            await loadSchedule();
          }}
          onConflict={async () => {
            notify(`${activeSchedule.projectNo} schedule changed by another user; reloaded latest data`);
            await loadSchedule();
          }}
        />
      ) : null}
      {drawingTask ? (
        <CreateSignableDocumentModal
          initialProjectId={drawingTask.projectId}
          initialTaskId={drawingTask.taskId}
          onClose={() => setDrawingTask(null)}
          onCreated={(message) => {
            setDrawingTask(null);
            notify(`${message} · Open Signed Documents to request approval`);
          }}
        />
      ) : null}
      {baselineOpen && activeSchedule ? (
        <BaselineModal
          schedule={activeSchedule}
          onClose={() => setBaselineOpen(false)}
          onCreated={async () => {
            notify(`${activeSchedule.projectNo} baseline created`);
            await loadSchedule();
          }}
          onConflict={async () => {
            notify(`${activeSchedule.projectNo} schedule changed by another user; reloaded latest data`);
            await loadSchedule();
          }}
        />
      ) : null}
      {progressTask && activeSchedule ? (
        <ProgressModal
          target={{
            taskId: progressTask.id,
            projectNo: activeSchedule.projectNo,
            wbs: progressTask.wbs,
            name: progressTask.name,
            percentComplete: Number(progressTask.percentComplete),
            status: progressTask.status,
            actualStart: progressTask.actualStart,
            actualFinish: progressTask.actualFinish,
            forecastFinish: progressTask.forecastFinish,
            remark: workUserNote(progressTask.remark),
            originalRemark: progressTask.remark,
            rowVersion: progressTask.rowVersion,
          }}
          latestRowVersion={taskById.get(progressTask.id)?.rowVersion}
          onClose={() => setProgressTask(null)}
          onSubmit={async (input, rowVersion) => {
            await apiRequest(`/api/v1/schedule/tasks/${progressTask.id}/updates`, { method: "POST", body: JSON.stringify({ scheduleVersion: activeSchedule.scheduleVersion, rowVersion, ...input }) });
            notify(`${activeSchedule.projectNo} · ${progressTask.wbs} progress updated`);
            await loadSchedule();
          }}
          onConflict={loadSchedule}
        />
      ) : null}
      {answerRequest && activeSchedule ? (
        <ScheduleDayRequestAnswerModal
          request={answerRequest}
          schedule={activeSchedule}
          task={answerRequest.taskId ? (taskById.get(answerRequest.taskId) ?? null) : null}
          onClose={() => setAnswerRequest(null)}
          onAnswered={async (answer) => {
            notify(`${activeSchedule.projectNo} day request ${answer.toLowerCase()}`);
            await loadSchedule();
          }}
        />
      ) : null}
    </>
  );
}

/** One task of the plan: its dates, the quick progress control, the plan owner's edit, and its history. */
function PlanTaskDrawer({
  task,
  schedule: activeSchedule,
  bootstrap,
  canPlan,
  canAnswerRequests,
  saving,
  error,
  notify,
  onClose,
  onPatch,
  onDetails,
  onEditPlan,
  onImportDrawing,
  onReview,
}: {
  task: ScheduleTask;
  schedule: ProjectSchedule;
  bootstrap: BootstrapData;
  canPlan: boolean;
  canAnswerRequests: boolean;
  /** A save or a reload is running; the actions wait for the latest row. */
  saving: boolean;
  error: string;
  notify: (message: string) => void;
  onClose: () => void;
  onPatch: (patch: Partial<MyWorkProgressInput>, message: string) => void;
  onDetails: () => void;
  onEditPlan: () => void;
  onImportDrawing: () => void;
  onReview: (request: ScheduleUpdate) => void;
}) {
  const uiText = useUiText();
  const changeWords = useChangeWords(bootstrap.team);
  const canProgress = canProgressScheduleRow(task, {
    scheduleAllowsProgress: activeSchedule.canUpdateProgress,
    hasProgressPermission: bootstrap.permissions.includes("schedule.progress"),
    userId: bootstrap.user.id,
    overseesProject: activeSchedule.managerId === bootstrap.user.id || hasRole(bootstrap.user, "Admin"),
  });
  const managed = Boolean(task.managedByResourcePlan);
  const canImportDrawing = canImportDrawingRow(task, {
    scheduleAllowsProgress: activeSchedule.canUpdateProgress,
    hasSigningRequest: bootstrap.permissions.includes("signing.request"),
    userId: bootstrap.user.id,
  });
  const leaf = isLeafTask(task);
  const predecessor = task.startMode === "linked" && task.predecessorId !== null ? (flattenTasks(activeSchedule.tasks).find((row) => row.id === task.predecessorId) ?? null) : null;
  const history = activeSchedule.recentUpdates.filter((update) => update.taskId === task.id && historyShown(update));
  const pic = task.pics.map((person) => (person.active === false ? `${person.name} (${uiText("Plan.picLeft")})` : person.name)).join(", ") || task.picExternal || "—";
  return (
    <Drawer title={`${task.wbs} · ${task.name}`} subtitle={activeSchedule.projectNo} onClose={onClose} width={560}>
      {error ? (
        <div className="callout danger" role="alert">
          <Icon name="alertTriangle" />
          <span>{error}</span>
        </div>
      ) : null}
      {managed ? (
        <div className="info-strip">
          <ResourcePlanLock />
          <span>{uiText("Plan.managedHint")}</span>
        </div>
      ) : null}
      <dl className="plan-facts">
        <div>
          <dt>{uiText("Plan")}</dt>
          <dd>
            {date(task.planStart)} – {date(task.planFinish)} · {task.workDays} {uiText("work days")}
          </dd>
        </div>
        {predecessor ? (
          <div>
            <dt>{uiText("Schedule.predecessor")}</dt>
            <dd>
              {predecessor.wbs} · {predecessor.name}
              {task.lagDays ? ` · ${task.lagDays > 0 ? "+" : ""}${task.lagDays} ${uiText("Schedule.workDaysShort")}` : ""}
            </dd>
          </div>
        ) : null}
        {task.baselineFinish ? (
          <div>
            <dt>{uiText("Baseline")}</dt>
            <dd>
              {date(task.baselineStart)} – {date(task.baselineFinish)}
            </dd>
          </div>
        ) : null}
        {task.forecastFinish ? (
          <div>
            <dt>{uiText("Forecast")}</dt>
            <dd>{date(task.forecastFinish)}</dd>
          </div>
        ) : null}
        {task.actualStart ? (
          <div>
            <dt>{uiText("Plan.actualDates")}</dt>
            <dd>
              {date(task.actualStart)} → {task.actualFinish ? date(task.actualFinish) : "…"}
            </dd>
          </div>
        ) : null}
        <div>
          <dt>{uiText("PIC")}</dt>
          <dd>{pic}</dd>
        </div>
        {task.planManDays > 0 ? (
          <div>
            <dt>{uiText("Plan man-days")}</dt>
            <dd>
              {number(Number(task.planManDays))} <LocalizedText text={"MD"} />
            </dd>
          </div>
        ) : null}
        <div>
          <dt>{uiText("Status")}</dt>
          <dd>
            <Badge tone={scheduleTone(task, isoToday())}>{uiText(task.status)}</Badge> <ProgressCell value={Number(task.percentComplete)} />
          </dd>
        </div>
      </dl>
      {leaf && canProgress ? (
        <section className="plan-drawer-section">
          <h3>{uiText("Plan.updateProgress")}</h3>
          <QuickProgressControls
            target={{
              key: String(task.id),
              wbs: task.wbs,
              percentComplete: Number(task.percentComplete),
              status: task.status,
              actualStart: task.actualStart,
              actualFinish: task.actualFinish,
              forecastFinish: task.forecastFinish,
              planFinish: task.planFinish,
              remark: task.remark,
              updatedAt: String(task.updatedAt),
            }}
            editable={!saving}
            notify={notify}
            onPatch={onPatch}
          />
        </section>
      ) : null}
      <div className="row-actions plan-drawer-actions">
        {leaf && canProgress ? (
          <button className="btn sm default" type="button" disabled={saving} onClick={onDetails}>
            <Icon name="edit" />
            <LocalizedText text={"Update details"} />
          </button>
        ) : null}
        {(canPlan || task.canEditOwn) && activeSchedule.projectStatus !== "Closed" && !managed ? (
          <button className="btn sm ghost" type="button" disabled={saving} aria-label={`${uiText("Schedule.editRow")} ${task.wbs}`} onClick={onEditPlan}>
            <Icon name="settings" />
            {uiText("Schedule.edit")}
          </button>
        ) : null}
        {canImportDrawing ? (
          <button className="btn sm default" type="button" disabled={saving} onClick={onImportDrawing}>
            <Icon name="upload" />
            <LocalizedText text={"Import Drawing"} />
          </button>
        ) : null}
        <CopyLinkButton notify={notify} />
      </div>
      <section className="plan-drawer-section">
        <h3>{uiText("Plan.history")}</h3>
        {history.length ? (
          <ul className="plan-history">
            {history.map((update) => {
              const requestedTask = update.taskId === task.id ? task : null;
              const pendingRequest = update.field === "request" && update.requestDays > 0 && !update.answer;
              return (
                <li key={update.id}>
                  <span className="plan-history-when">
                    {dateTime(update.occurredAt)} · {update.actor.name}
                  </span>
                  <span>
                    <strong>{changeWords(update).label}</strong>
                    {update.requestDays > 0 ? ` · +${update.requestDays} ${uiText("days")}` : changeWords(update).detail ? ` · ${changeWords(update).detail}` : ""}
                    {historyReason(update)}
                  </span>
                  {pendingRequest && requestedTask && canAnswerRequests ? (
                    <button className="btn sm primary" type="button" onClick={() => onReview(update)}>
                      <Icon name="checkCircle" />
                      <LocalizedText text={"Review"} />
                    </button>
                  ) : update.answer ? (
                    <span>
                      <Badge tone={update.answer === "Accepted" ? "green" : "red"}>{update.answer}</Badge> {update.answerBy?.name ?? "PM"}
                      {update.answerNote ? ` · ${update.answerNote}` : ""}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted">{uiText("Plan.noHistory")}</p>
        )}
      </section>
    </Drawer>
  );
}

export function ProductionPriceLibrary({ bootstrap, notify }: ProductionPlanningProps) {
  const uiText = useUiText();
  const allowed = bootstrap.permissions.includes("estimate.read");
  /* The library itself is derived and has nothing to write to. Adding a price means
     recording the quotation it came from — done here so nobody has to know that. */
  const canAdd = bootstrap.permissions.includes("estimate.write");
  const { records, estimateCount, historicalCount, quotationLineCount, skippedWorkspaces, loading, error, load } = usePrices(allowed);
  const [showAdd, setShowAdd] = useState(false);
  const [showLink, setShowLink] = useState(false);
  if (!allowed)
    return (
      <>
        <PageHeader eyebrow="COST KNOWLEDGE" title={uiText("Price Library")} subtitle="ราคาที่ใช้งานจริงจาก Estimate cost items" />
        <PermissionNotice permission="estimate.read" message="ผู้ดูแลระบบต้องเพิ่มสิทธิ์ Estimate Read ให้บทบาทนี้" />
      </>
    );
  return (
    <>
      <Suspense fallback={null}>
        <KitPriceLibrary
          records={records}
          estimateCount={estimateCount}
          historicalCount={historicalCount}
          quotationLineCount={quotationLineCount}
          skippedWorkspaces={skippedWorkspaces}
          loading={loading}
          error={error}
          onReload={() => void load()}
          canAdd={canAdd}
          onUpload={() => setShowAdd(true)}
          onAddPrice={() => setShowLink(true)}
        />
      </Suspense>
      {showAdd ? (
        <SupplierQuotationUploadModal
          bootstrap={bootstrap}
          onClose={() => setShowAdd(false)}
          onCreated={async (quotationNumber, lineCount) => {
            setShowAdd(false);
            notify(lineCount ? `${quotationNumber} · เพิ่ม ${lineCount} ราคาเข้าคลังแล้ว` : `${quotationNumber} · บันทึกเอกสารแล้วแต่ยังไม่มีรายการราคา`);
            await load();
          }}
        />
      ) : null}
      {showLink ? (
        <ReferencePriceModal
          bootstrap={bootstrap}
          onClose={() => setShowLink(false)}
          onCreated={async (quotationNumber, lineCount) => {
            setShowLink(false);
            notify(`${quotationNumber} · เพิ่ม ${lineCount} ราคาอ้างอิงเข้าคลังแล้ว`);
            await load();
          }}
        />
      ) : null}
    </>
  );
}

const supplierQuotationCurrency = (value: number, currency: SupplierQuotationRecord["currency"]) =>
  new Intl.NumberFormat(currentLocale(), { style: "currency", currency, maximumFractionDigits: currency === "JPY" ? 0 : 2 }).format(value);

export const addIsoDays = (value: string, days: number) => {
  const parsed = new Date(value + "T00:00:00Z");
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
};

export const blankQuotationLine = (lineNo: number, currency: string): QuotationLineItem => ({
  lineNo,
  itemCode: "",
  description: "",
  brand: "",
  model: "",
  qty: 1,
  unit: "EA",
  unitPrice: 0,
  currency,
  remark: "",
});

export const quotationLinesTotal = (lines: QuotationLineItem[]) => lines.reduce((sum, line) => sum + (Number(line.qty) || 0) * (Number(line.unitPrice) || 0), 0);

/* A cost line has no currency, so a JPY, USD or EUR quotation needs its baht rate before any of
   its lines can reach an estimate. It is asked for here, from whoever holds the document. */
export const thbRateInvalid = (currency: SupplierQuotationRecord["currency"], value: string) => {
  if (currency === "THB") return false;
  const rate = Number(value);
  return !value.trim() || !Number.isFinite(rate) || rate <= 0 || rate > 100_000;
};

export const thbRateOf = (currency: SupplierQuotationRecord["currency"], value: string) => (currency === "THB" ? null : Number(value));

export type QuotationInquiry = { id: number; number: string; projectName: string; customerName: string };

/*
 * What the company already knows about the parts on a quotation.
 *
 * Importing a document only files it away; matching each line against the price
 * catalogue imports the knowledge with it. The catalogue supplies the brand and model
 * nobody ever types, and it puts what the part cost last time beside what it costs
 * now — so a rise is seen while the quotation is being entered rather than months
 * later at approval. It is also the only memory this flow has: every correction
 * someone made to an earlier line is what the next one is matched against.
 */
const CATALOGUE_MATCH_LIMIT = 20;
const CATALOGUE_DEBOUNCE_MS = 400;

/** "code:PLC-01" or "desc:Media converter" — a part number identifies far better. */
export function catalogueKeyOf(line: QuotationLineItem): string | null {
  const code = line.itemCode.trim();
  if (code.length >= COST_ITEM_LOOKUP_MIN_CHARS) return `code:${code}`;
  const description = line.description.trim();
  return description.length >= COST_ITEM_LOOKUP_MIN_CHARS ? `desc:${description}` : null;
}

export function useCatalogueMatches(lines: QuotationLineItem[]): Record<string, CostItemLookupRecord> {
  const [matches, setMatches] = useState<Record<string, CostItemLookupRecord>>({});
  const searched = useRef(new Set<string>());
  /* The effect depends on this one string rather than the array, and reads the keys
     back out of it, so the lookups re-run exactly when the set of parts changes. */
  const signature = lines.map(catalogueKeyOf).filter(Boolean).join("\n");

  useEffect(() => {
    const keys = Array.from(new Set(signature.split("\n").filter(Boolean)));
    const pending = keys.filter((key) => !searched.current.has(key)).slice(0, CATALOGUE_MATCH_LIMIT);
    if (!pending.length) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        /* Marked before the call, not after: a part the catalogue does not know, and a
           lookup that fails, both stop here rather than being asked again on every
           keystroke. This panel is help, not something to retry at the user's expense. */
        for (const key of pending) searched.current.add(key);
        const results = await mapSettledLimited(pending, 4, async (key) => {
          const field: CostItemLookupField = key.startsWith("code:") ? "itemCode" : "description";
          const { items } = await lookupCostItems({ q: key.slice(key.indexOf(":") + 1), field, limit: 1 });
          return { key, record: items[0] };
        });
        if (!active) return;
        const found: Record<string, CostItemLookupRecord> = {};
        for (const result of results) {
          if (result.ok && result.value.record) found[result.value.key] = result.value.record;
        }
        if (Object.keys(found).length) setMatches((previous) => ({ ...previous, ...found }));
      })();
    }, CATALOGUE_DEBOUNCE_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [signature]);

  return matches;
}

/** Percentage this line moved against the catalogue, or null when there is nothing to compare. */
export function priceChange(line: QuotationLineItem, match: CostItemLookupRecord): number | null {
  if (!(match.unitCost > 0) || !(line.unitPrice > 0)) return null;
  return ((line.unitPrice - match.unitCost) / match.unitCost) * 100;
}

type CatalogueRow = {
  line: QuotationLineItem;
  index: number;
  match: CostItemLookupRecord;
  change: number | null;
};

/*
 * The catalogue's answer, shown while the lines are still being typed: what each part
 * cost last time, and what this quotation is asking for it. The rise is the reason to
 * look — finding it here is worth more than finding it after the estimate is approved.
 */
function CatalogueComparison({
  lines,
  matches,
  disabled,
  onChange,
}: {
  lines: QuotationLineItem[];
  matches: Record<string, CostItemLookupRecord>;
  disabled: boolean;
  onChange: (lines: QuotationLineItem[]) => void;
}) {
  const rows = lines.flatMap<CatalogueRow>((line, index) => {
    /* Cost lines are held in baht, so a foreign-currency line has nothing comparable. */
    if (line.currency !== "THB") return [];
    const key = catalogueKeyOf(line);
    const match = key ? matches[key] : undefined;
    return match ? [{ line, index, match, change: priceChange(line, match) }] : [];
  });
  if (!rows.length) return null;

  const missing = (value: string, known: string) => !value.trim() && Boolean(known);
  const fillable = rows.filter(({ line, match }) => missing(line.itemCode, match.itemCode) || missing(line.brand, match.brand) || missing(line.model, match.model));
  /* Only the blanks are filled: whatever the supplier actually wrote stays as written. */
  const fill = () =>
    onChange(
      lines.map((line, index) => {
        const row = rows.find((candidate) => candidate.index === index);
        if (!row) return line;
        return {
          ...line,
          itemCode: line.itemCode.trim() || row.match.itemCode,
          brand: line.brand.trim() || row.match.brand,
          model: line.model.trim() || row.match.model,
        };
      }),
    );

  return (
    <div className="catalogue-match">
      <div className="catalogue-match-head">
        <div>
          <strong>{`เคยซื้อแล้ว ${rows.length} จาก ${lines.length} รายการ`}</strong>
          <span>เทียบกับราคาล่าสุดที่บริษัทเคยจ่าย</span>
        </div>
        {fillable.length && !disabled ? (
          <button className="btn ghost sm" type="button" onClick={fill}>
            <Icon name="check" />
            {`เติมรหัส/ยี่ห้อ/รุ่นที่ว่าง ${fillable.length} รายการ`}
          </button>
        ) : null}
      </div>
      <div className="table-wrap">
        <table style={{ minWidth: 760 }}>
          <thead>
            <tr>
              <th>
                <LocalizedText text={"Item"} />
              </th>
              <th>
                <LocalizedText text={"Previous price"} />
              </th>
              <th>
                <LocalizedText text={"This quotation"} />
              </th>
              <th>
                <LocalizedText text={"Change"} />
              </th>
              <th>
                <LocalizedText text={"Source / Reference"} />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ line, match, change }) => (
              <tr key={line.lineNo}>
                <td>
                  <div className="cell-primary">
                    <strong className="mono">{match.itemCode || line.itemCode || "—"}</strong>
                    <span>{line.description || match.description}</span>
                  </div>
                </td>
                <td className="num">
                  {money(match.unitCost)}
                  <small className="muted"> / {match.unit}</small>
                </td>
                <td className="num">
                  {money(line.unitPrice)}
                  <small className="muted"> / {line.unit}</small>
                </td>
                <td className="num">{change === null ? "—" : <Badge tone={change > 1 ? "red" : change < -1 ? "green" : "slate"}>{`${change > 0 ? "+" : ""}${number(change, 1)}%`}</Badge>}</td>
                <td>
                  <div className="cell-primary">
                    <strong>{match.priceSource}</strong>
                    <span className="mono">
                      {match.sourceNumber} <LocalizedText text={"·"} /> {date(match.priceDate)}
                    </span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/*
 * The price lines are the only part of a supplier quotation the Price Library reads.
 * The document is the evidence; these rows are the prices. They therefore get a real
 * entry grid — one row per price, the arithmetic on the right, a running total under
 * it — instead of the footnote they used to be beneath the header form.
 */
function QuotationLinesEditor({
  lines,
  currency,
  minWidth = 920,
  disabled = false,
  emptyHint,
  onChange,
}: {
  lines: QuotationLineItem[];
  currency: string;
  minWidth?: number;
  disabled?: boolean;
  emptyHint?: string;
  onChange: (lines: QuotationLineItem[]) => void;
}) {
  const renumber = (next: QuotationLineItem[]) => next.map((line, index) => ({ ...line, lineNo: index + 1 }));
  const update = (index: number, patch: Partial<QuotationLineItem>) => onChange(lines.map((line, position) => (position === index ? { ...line, ...patch } : line)));
  const remove = (index: number) => onChange(renumber(lines.filter((_, position) => position !== index)));
  const add = () => onChange([...lines, blankQuotationLine(lines.length + 1, currency)]);
  /* A row with no name or no price is stored but reaches the library as nothing useful. */
  const incomplete = lines.filter((line) => !line.description.trim() || !(line.unitPrice > 0)).length;
  const matches = useCatalogueMatches(lines);

  return (
    <div className="quotation-lines" data-guide="quote.lines">
      <div className="quotation-lines-head">
        <div>
          <strong>
            <LocalizedText text={"Price lines"} />
          </strong>
          <span>{lines.length ? `${lines.length} รายการ · เข้าคลังราคาทันทีที่บันทึก` : "ยังไม่มีรายการ — ใบนี้จะไม่เพิ่มราคาเข้าคลัง"}</span>
        </div>
        {lines.length ? (
          <button className="btn ghost sm" type="button" disabled={disabled} onClick={add}>
            <Icon name="plus" />
            <LocalizedText text={"Add line"} />
          </button>
        ) : null}
      </div>
      {lines.length ? (
        <div className="quotation-lines-grid">
          <div className="table-wrap">
            <table className="sheet" style={{ minWidth }}>
              <thead>
                <tr>
                  <th style={{ width: 34 }}>#</th>
                  <th style={{ width: 124 }}>
                    <LocalizedText text={"Item code"} />
                  </th>
                  <th>
                    <LocalizedText text={"Description"} />
                  </th>
                  <th style={{ width: 118 }}>
                    <LocalizedText text={"Brand"} />
                  </th>
                  <th style={{ width: 66 }}>
                    <LocalizedText text={"Qty"} />
                  </th>
                  <th style={{ width: 70 }}>
                    <LocalizedText text={"Unit"} />
                  </th>
                  <th style={{ width: 112 }}>
                    <LocalizedText text={"Unit price"} />
                  </th>
                  <th style={{ width: 112 }}>
                    <LocalizedText text={"Line total"} />
                  </th>
                  <th style={{ width: 74 }}>
                    <LocalizedText text={"Currency"} />
                  </th>
                  <th style={{ width: 36 }} />
                </tr>
              </thead>
              <tbody>
                {lines.map((line, index) => (
                  <tr key={index}>
                    <td className="computed" style={{ fontWeight: 400, color: "var(--muted)", textAlign: "center" }}>
                      {line.lineNo}
                    </td>
                    <td>
                      <input value={line.itemCode} disabled={disabled} maxLength={200} placeholder="—" onChange={(event) => update(index, { itemCode: event.target.value })} />
                    </td>
                    <td>
                      <input value={line.description} disabled={disabled} maxLength={500} placeholder="ชื่อรายการ" onChange={(event) => update(index, { description: event.target.value })} />
                    </td>
                    <td>
                      <input value={line.brand} disabled={disabled} maxLength={100} placeholder="—" onChange={(event) => update(index, { brand: event.target.value })} />
                    </td>
                    <td>
                      <input className="num" type="number" min="0.0001" step="1" value={line.qty} disabled={disabled} onChange={(event) => update(index, { qty: Number(event.target.value) })} />
                    </td>
                    <td>
                      <input value={line.unit} disabled={disabled} maxLength={50} onChange={(event) => update(index, { unit: event.target.value })} />
                    </td>
                    <td>
                      <input
                        className="num"
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.unitPrice}
                        disabled={disabled}
                        onChange={(event) => update(index, { unitPrice: Number(event.target.value) })}
                      />
                    </td>
                    <td className="computed">{number((Number(line.qty) || 0) * (Number(line.unitPrice) || 0), 2)}</td>
                    <td>
                      <select value={line.currency} disabled={disabled} onChange={(event) => update(index, { currency: event.target.value })}>
                        <option value="THB">THB</option>
                        <option value="JPY">JPY</option>
                        <option value="USD">USD</option>
                        <option value="EUR">EUR</option>
                      </select>
                    </td>
                    <td>
                      <button className="btn ghost sm" type="button" disabled={disabled} title="Remove line" style={{ padding: "2px 6px" }} onClick={() => remove(index)}>
                        <Icon name="x" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="quotation-lines-foot">
            {incomplete ? (
              <span className="warn">
                <Icon name="alertTriangle" /> {incomplete} รายการยังไม่มีชื่อหรือราคา
              </span>
            ) : (
              <span />
            )}
            <span>
              <LocalizedText text={"Lines total"} /> <strong>{number(quotationLinesTotal(lines), 2)}</strong> {currency}
            </span>
          </div>
        </div>
      ) : (
        <button className="quotation-lines-empty" type="button" disabled={disabled} onClick={add}>
          <Icon name="plus" />
          <span>
            <strong>
              <LocalizedText text={"Add the first price line"} />
            </strong>
            <small>{emptyHint ?? "กรอกชื่อรายการกับราคาต่อหน่วย แล้วราคาจะเข้าคลังราคาทันทีที่บันทึก"}</small>
          </span>
        </button>
      )}
      <CatalogueComparison lines={lines} matches={matches} disabled={disabled} onChange={onChange} />
    </div>
  );
}

/* Upload and edit are drawn on @tomas-tc/ui (owner follow-up 2026-11-28, tomas-ui/SupplierQuotationDialogs.tsx); the requests stay here. */
const KitQuotationUpload = lazy(() => import("../tomas-ui/SupplierQuotationDialogs").then((module) => ({ default: module.QuotationUploadDialog })));
const KitQuotationEdit = lazy(() => import("../tomas-ui/SupplierQuotationDialogs").then((module) => ({ default: module.QuotationEditDialog })));

export function SupplierQuotationUploadModal({
  bootstrap,
  defaultInquiry,
  onClose,
  onCreated,
}: {
  bootstrap: BootstrapData;
  /** Estimate Cost files the quotation against its own RFQ, which may be older than the RFQs the list loads. */
  defaultInquiry?: QuotationInquiry;
  onClose: () => void;
  onCreated: (quotationNumber: string, lineCount: number, quotationId: number) => Promise<void>;
}) {
  const save = async (file: File, header: QuotationHeader) => {
    // The supplier chosen, or a typed name found or created in Master Data.
    let resolvedSupplierId = header.supplierId;
    if (!resolvedSupplierId) {
      const found = await findOrCreateSupplier({ name: header.newSupplierName.trim(), taxId: "" });
      resolvedSupplierId = found.id;
    }
    /* Lines travel with the document: the backend commits both or neither, so an
       upload can no longer succeed while the prices it carried vanish unreported. */
    const created = await createSupplierQuotation({
      file,
      supplierId: resolvedSupplierId,
      supplierReference: header.supplierReference.trim(),
      receivedDate: header.receivedDate,
      validUntil: header.validUntil,
      inquiryId: header.inquiryId ?? undefined,
      currency: header.currency,
      amount: header.amount,
      thbRate: header.thbRate,
      lines: header.lines,
    });
    await onCreated(created.quotationNumber, created.lineCount, created.id);
  };
  return (
    <Suspense fallback={null}>
      <KitQuotationUpload suppliers={bootstrap.suppliers} defaultInquiry={defaultInquiry} onSave={save} onClose={onClose} />
    </Suspense>
  );
}

function EditQuotationModal({ record, bootstrap, onClose, onSaved }: { record: SupplierQuotationRecord; bootstrap: BootstrapData; onClose: () => void; onSaved: () => void }) {
  const [loadedLines, setLoadedLines] = useState<QuotationLineItem[]>([]);
  /* Until the existing lines are in hand, saving must not touch them: a write replaces
     them wholesale, so saving an unloaded list would erase the prices already stored. */
  const [linesLoaded, setLinesLoaded] = useState(false);
  const [linesError, setLinesError] = useState("");
  useEffect(() => {
    let active = true;
    void listQuotationLines(record.id)
      .then((loaded) => {
        if (active) {
          setLoadedLines(loaded);
          setLinesLoaded(true);
        }
      })
      .catch((loadError) => {
        if (active) setLinesError(toError(loadError));
      });
    return () => {
      active = false;
    };
  }, [record.id]);
  const save = async (header: QuotationHeader) => {
    const lines = header.lines;
    await updateSupplierQuotation(record.id, {
      supplierId: header.supplierId,
      supplierReference: header.supplierReference.trim(),
      receivedDate: header.receivedDate,
      validUntil: header.validUntil,
      currency: header.currency,
      amount: header.amount,
      thbRate: header.thbRate,
      inquiryId: header.inquiryId,
      ...(record.sourceKind === "WebReference" ? { sourceUrl: header.sourceUrl } : {}),
      rowVersion: record.rowVersion,
    });
    if (linesLoaded) await saveQuotationLines(record.id, lines);
    onSaved();
  };
  return (
    <Suspense fallback={null}>
      <KitQuotationEdit record={record} suppliers={bootstrap.suppliers} lines={loadedLines} linesLoaded={linesLoaded} linesError={linesError} onSave={save} onClose={onClose} />
    </Suspense>
  );
}

/*
 * A price read off a vendor's public page. Deliberately small next to the upload
 * dialog: a supplier, the link, the day it was read, and the prices. There is no
 * file to attach because there is no document — the link and the date are what make
 * the number checkable months later, and the row is stored saying exactly that, so
 * it can never be read back as a price the supplier quoted.
 */
function ReferencePriceModal({ bootstrap, onClose, onCreated }: { bootstrap: BootstrapData; onClose: () => void; onCreated: (quotationNumber: string, lineCount: number) => Promise<void> }) {
  const [supplierId, setSupplierId] = useState("");
  const [newSupplierName, setNewSupplierName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [supplierReference, setSupplierReference] = useState("");
  const [capturedDate, setCapturedDate] = useState(isoToday());
  const [validUntil, setValidUntil] = useState(addIsoDays(isoToday(), 30));
  const [currency, setCurrency] = useState<SupplierQuotationRecord["currency"]>("THB");
  const [thbRate, setThbRate] = useState("");
  /* One empty row, so the first thing on screen is a box to type a price into. */
  const [lines, setLines] = useState<QuotationLineItem[]>([blankQuotationLine(1, "THB")]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const trimmedUrl = sourceUrl.trim();
  const urlLooksOpenable = /^https?:\/\/[^\s<>"']+$/i.test(trimmedUrl);
  const hasSupplier = !!supplierId || !!newSupplierName.trim();
  const priced = lines.filter((line) => line.description.trim() && line.unitPrice > 0).length;
  /* The lines are the whole price here: a web page has no separate stated total. */
  const linesTotal = quotationLinesTotal(lines);
  const invalid = !hasSupplier || !urlLooksOpenable || !capturedDate || !validUntil || validUntil < capturedDate || !priced || linesTotal <= 0 || thbRateInvalid(currency, thbRate);

  const submit = async () => {
    if (invalid) return;
    setBusy(true);
    setError("");
    try {
      let resolvedSupplierId = supplierId ? Number(supplierId) : 0;
      if (!resolvedSupplierId) {
        const found = await findOrCreateSupplier({ name: newSupplierName.trim(), taxId: "" });
        resolvedSupplierId = found.id;
        setSupplierId(String(found.id));
      }
      const created = await createReferencePrice({
        supplierId: resolvedSupplierId,
        sourceUrl: trimmedUrl,
        supplierReference: supplierReference.trim(),
        receivedDate: capturedDate,
        validUntil,
        currency,
        amount: linesTotal,
        thbRate: thbRateOf(currency, thbRate),
        lines: lines.filter((line) => line.description.trim()),
      });
      await onCreated(created.quotationNumber, created.lineCount);
    } catch (requestError) {
      setError(toError(requestError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Add price from a link"
      subtitle="ราคาที่อ่านจากหน้าเว็บผู้ขาย — ไม่ต้องแนบไฟล์ แต่ต้องมีลิงก์และวันที่อ่าน"
      size="xl"
      onClose={onClose}
      footer={
        <>
          <button className="btn default" type="button" disabled={busy} onClick={onClose}>
            <LocalizedText text={"Cancel"} />
          </button>
          <button
            className="btn primary"
            type="button"
            disabled={busy || invalid}
            onClick={() => {
              void submit();
            }}
          >
            <Icon name="check" />
            {busy ? "กำลังบันทึก…" : `บันทึก ${priced} ราคาเข้าคลัง`}
          </button>
        </>
      }
    >
      {error ? (
        <div className="callout danger" role="alert">
          <Icon name="alertTriangle" />
          <span>{error}</span>
        </div>
      ) : null}
      <div className="callout">
        <Icon name="globe" />
        <span>
          <strong>ราคาอ้างอิง ไม่ใช่ราคายืนยันจากผู้ขาย</strong>
          ในคลังราคาจะติดป้าย <em>Web reference</em> แยกจากใบเสนอราคาจริง และราคาหน้าเว็บเปลี่ยนได้ตลอด — วันที่อ่านคือสิ่งเดียวที่บอกว่าราคานี้เก่าแค่ไหน
        </span>
      </div>

      <div className="form-grid two">
        <Field label="Supplier *">
          <select
            value={supplierId}
            onChange={(event) => {
              setSupplierId(event.target.value);
              setNewSupplierName("");
            }}
          >
            <option value="">— เลือก Supplier (หรือกรอกชื่อใหม่ด้านล่าง) —</option>
            {bootstrap.suppliers.map((supplier) => (
              <option key={supplier.id} value={supplier.id}>
                {supplier.code} · {supplier.name}
              </option>
            ))}
          </select>
          {!supplierId ? (
            <div style={{ marginTop: 6 }}>
              <input placeholder="ชื่อ Supplier ใหม่..." value={newSupplierName} maxLength={200} style={{ width: "100%" }} onChange={(event) => setNewSupplierName(event.target.value)} />
            </div>
          ) : null}
        </Field>
        <Field label="Source link *" hint={trimmedUrl && !urlLooksOpenable ? "ต้องขึ้นต้นด้วย http:// หรือ https://" : "วาง URL ของหน้าที่เห็นราคา"}>
          <input value={sourceUrl} maxLength={1000} placeholder="https://..." inputMode="url" onChange={(event) => setSourceUrl(event.target.value)} />
        </Field>
        <Field label="Captured date *" hint="วันที่เปิดหน้านั้นและเห็นราคานี้">
          <DateInput
            value={capturedDate}
            onChange={(event) => {
              setCapturedDate(event.target.value);
              if (event.target.value && validUntil < event.target.value) setValidUntil(addIsoDays(event.target.value, 30));
            }}
          />
        </Field>
        <Field label="Treat as current until *" hint="พ้นวันนี้แล้วคลังราคาจะเตือนให้เช็กใหม่">
          <DateInput min={capturedDate || undefined} value={validUntil} onChange={(event) => setValidUntil(event.target.value)} />
        </Field>
        <Field label="Currency *">
          <select value={currency} onChange={(event) => setCurrency(event.target.value as SupplierQuotationRecord["currency"])}>
            <option value="THB">THB</option>
            <option value="JPY">JPY</option>
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
          </select>
        </Field>
        <ThbRateField currency={currency} date={capturedDate} value={thbRate} onChange={setThbRate} />
        <Field label="Page or catalogue reference" hint="เช่น รหัสหน้า, ชื่อแคตตาล็อก (ไม่บังคับ)">
          <input maxLength={200} value={supplierReference} onChange={(event) => setSupplierReference(event.target.value)} placeholder="—" />
        </Field>
      </div>

      <QuotationLinesEditor lines={lines} currency={currency} disabled={busy} emptyHint="กรอกชื่อรายการกับราคาต่อหน่วยที่เห็นบนหน้าเว็บ" onChange={setLines} />
    </Modal>
  );
}

export function ProductionSupplierQuotations({ bootstrap, notify }: ProductionPlanningProps) {
  const allowed = bootstrap.permissions.includes("estimate.read");
  const canUpload = bootstrap.permissions.includes("estimate.write");
  const [result, setResult] = useState<{ items: SupplierQuotationRecord[]; page: number; pageSize: number; total: number }>({
    items: [],
    page: 1,
    pageSize: 50,
    total: 0,
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [search, setSearch] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [status, setStatus] = useState("All statuses");
  const [loading, setLoading] = useState(allowed);
  const [error, setError] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [showLink, setShowLink] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SupplierQuotationRecord | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!allowed) return;
    void refreshKey;
    setLoading(true);
    setError("");
    try {
      setResult(
        await listSupplierQuotations({
          page,
          pageSize,
          search: search.trim() || undefined,
          supplierId: supplierId ? Number(supplierId) : undefined,
          status: status === "All statuses" ? undefined : status,
        }),
      );
    } catch (requestError) {
      setError(toError(requestError));
    } finally {
      setLoading(false);
    }
  }, [allowed, page, pageSize, refreshKey, search, status, supplierId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [load]);

  if (!allowed)
    return (
      <>
        <PageHeader eyebrow="SUPPLIER SOURCING" title="Supplier Quotations" subtitle="ทะเบียนใบเสนอราคาผู้ขาย" />
        <PermissionNotice permission="estimate.read" message="ผู้ดูแลระบบต้องเพิ่มสิทธิ์ Estimate Read ให้บทบาทนี้" />
      </>
    );

  const download = async (record: SupplierQuotationRecord) => {
    setDownloadingId(record.id);
    try {
      const downloaded = await downloadSupplierQuotation(record.id);
      const href = URL.createObjectURL(downloaded.blob);
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.download = downloaded.fileName || record.fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(href);
    } catch (requestError) {
      notify("Download failed: " + toError(requestError));
    } finally {
      setDownloadingId(null);
    }
  };

  const deleteQuotation = async (record: SupplierQuotationRecord) => {
    if (!(await confirmDialog(`ลบ ${record.quotationNumber} (${record.supplierName}) ใช่หรือไม่?\nการลบไม่สามารถย้อนกลับได้`, { danger: true }))) return;
    setDeletingId(record.id);
    try {
      await deleteSupplierQuotation(record.id);
      setRefreshKey((v) => v + 1);
      notify(`ลบ ${record.quotationNumber} แล้ว`);
    } catch (e) {
      notify("ลบไม่สำเร็จ: " + toError(e));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
      <Suspense fallback={null}>
        <KitSupplierQuotations
          items={result.items}
          total={result.total}
          paging={{ page, perPage: pageSize, total: result.total, onPage: setPage, onPerPage: (value) => (setPageSize(value), setPage(1)) }}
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
          supplierId={supplierId}
          onSupplier={(value) => {
            setSupplierId(value);
            setPage(1);
          }}
          suppliers={bootstrap.suppliers}
          loading={loading}
          error={error}
          onReload={() => setRefreshKey((value) => value + 1)}
          canUpload={canUpload}
          onUpload={() => setShowUpload(true)}
          onAddPrice={() => setShowLink(true)}
          onDownload={(record) => void download(record)}
          onEdit={setEditingRecord}
          onDelete={(record) => void deleteQuotation(record)}
          busyId={downloadingId ?? deletingId}
          amountText={(record) => supplierQuotationCurrency(record.amount, record.currency)}
        />
      </Suspense>
      {showUpload ? (
        <SupplierQuotationUploadModal
          bootstrap={bootstrap}
          onClose={() => setShowUpload(false)}
          onCreated={async (quotationNumber, lineCount) => {
            setShowUpload(false);
            setPage(1);
            setRefreshKey((value) => value + 1);
            notify(lineCount ? `${quotationNumber} อัปโหลดแล้ว · ${lineCount} ราคาเข้าคลังราคา` : `${quotationNumber} อัปโหลดแล้ว · ยังไม่มีรายการราคา กด Add price เพื่อเพิ่ม`);
          }}
        />
      ) : null}
      {showLink ? (
        <ReferencePriceModal
          bootstrap={bootstrap}
          onClose={() => setShowLink(false)}
          onCreated={async (quotationNumber, lineCount) => {
            setShowLink(false);
            setPage(1);
            setRefreshKey((value) => value + 1);
            notify(`${quotationNumber} · เพิ่ม ${lineCount} ราคาอ้างอิงเข้าคลังแล้ว`);
          }}
        />
      ) : null}
      {editingRecord ? (
        <EditQuotationModal
          record={editingRecord}
          bootstrap={bootstrap}
          onClose={() => setEditingRecord(null)}
          onSaved={() => {
            setEditingRecord(null);
            setRefreshKey((v) => v + 1);
            notify("Quotation updated");
          }}
        />
      ) : null}
    </>
  );
}

/* The follow-up queue reads its lines in one request (owner 2026-12-09: the page hung while it opened every estimate's
   workspace and the whole price history to keep a few lines). */
function useWaitingSupplierPrices(enabled: boolean) {
  const [records, setRecords] = useState<PriceRecord[]>([]);
  const [estimateCount, setEstimateCount] = useState(0);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError("");
    try {
      const result = await listWaitingSupplierPrices();
      setEstimateCount(result.estimateCount);
      setRecords(result.items.map(estimateLineRecord));
    } catch (requestError) {
      setError(toError(requestError));
    } finally {
      setLoading(false);
    }
  }, [enabled]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);
  return { records, estimateCount, skippedWorkspaces: 0, loading, error, load };
}

export function ProductionWaitingSupplierPrice({ bootstrap, openEstimate }: ProductionPlanningProps) {
  const uiText = useUiText();
  const allowed = bootstrap.permissions.includes("estimate.read");
  const { records, estimateCount, skippedWorkspaces, loading, error, load } = useWaitingSupplierPrices(allowed);
  if (!allowed)
    return (
      <>
        <PageHeader eyebrow="PRICE FOLLOW-UP" title={uiText("Waiting Supplier Price")} subtitle="รายการราคาผู้ขายที่ต้องติดตาม" />
        <PermissionNotice permission="estimate.read" message="ผู้ดูแลระบบต้องเพิ่มสิทธิ์ Estimate Read ให้บทบาทนี้" />
      </>
    );
  return (
    <Suspense fallback={null}>
      <KitWaitingSupplierPrice
        records={records}
        estimateCount={estimateCount}
        skippedWorkspaces={skippedWorkspaces}
        loading={loading}
        error={error}
        onReload={() => void load()}
        openEstimate={openEstimate}
      />
    </Suspense>
  );
}
