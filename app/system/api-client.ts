"use client";

import { API_BASE_URL } from "./api-origin";
import { acquireApiToken } from "./auth-client";
import { getTeamTestSession, IS_TEAM_TEST_MODE } from "./team-test-client";
import { IS_TMT_ID_MODE } from "./tmt-id.constants";
import { isTrustedWebProtocol } from "./network-origin";
import type { BusinessCardExtraction } from "../../lib/business-card";
import type { ErpGroup } from "../../lib/erp-estimate-groups";
import type { RecordViewer, SyncBeat } from "../../lib/record-live-sync";
import type { EstimateDiscipline } from "../../lib/estimate-disciplines";

export const IS_API_CONFIGURED = (() => {
  try {
    const url = new URL(API_BASE_URL);
    const trustedProtocol = isTrustedWebProtocol(url, IS_TEAM_TEST_MODE);
    const placeholderHost = url.hostname.endsWith(".invalid") || url.hostname === "example.tomastc.com" || url.hostname.endsWith(".example.tomastc.com");
    return trustedProtocol && !placeholderHost && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash;
  } catch {
    return false;
  }
})();

export type ApiUser = {
  id: number;
  entraObjectId: string;
  email: string;
  name: string;
  /** The primary role. Use `roles` for any decision a second role should satisfy. */
  role: string;
  roles: string[];
  department: string;
  isActive: boolean;
};

export type AccessRole = {
  id: number;
  code: string;
  name: string;
  description: string;
};

/** One additional role held alongside the account's primary role. */
export type UserAdditionalRole = {
  code: string;
  name: string;
  description: string;
  grantedAt: string;
  grantedByName: string;
  reason: string;
};

export type UserRoleAssignment = {
  primaryRole: string;
  rowVersion: string;
  additional: UserAdditionalRole[];
};

export type BootstrapData = {
  user: ApiUser;
  employment?: {
    employeeId: number;
    employeeNo: number;
    nickname: string;
    level: string;
  } | null;
  /** The signed-in person's own start date only, from master data when it is connected; nobody else's is sent. */
  startWorkDate: string | null;
  counts: { inquiries: number; estimates: number; activeProjects: number; approvals: number };
  /** Named approvers, who decide without the approve permission (see approvers.ts). An older API build omits it. */
  approverOf?: { purchases: boolean; estimates: boolean };
  customers: {
    id: number;
    code: string;
    name: string;
    nameTh: string;
    nameEn: string;
    nameJa: string;
    /** The customer's short name (CRM), searched by the customer pickers. An older API build omits it. */
    shortName?: string;
    industry: string;
    contact: string;
    contactNameTh: string;
    contactNameEn: string;
    contactNameJa: string;
    contactTitleTh?: string;
    contactTitleEn?: string;
    contactTitleJa?: string;
    department?: string;
    position?: string;
    email: string;
    phone: string;
    site: string;
    inquiries: number;
    openEstimates: number;
    /** The Pegasus ERP customer this record is linked to (migration 099); its name and address come from the ERP. */
    erpCode?: string | null;
    rowVersion: string;
  }[];
  /** erpCode: the Pegasus ERP supplier this record is linked to (migration 099); its name comes from the ERP. */
  suppliers: { id: number; code: string; name: string; category: string; erpCode?: string | null }[];
  team: {
    id: number;
    name: string;
    email: string;
    role: string;
    department: string;
    level: string;
    employeeId: number;
    employeeNo: number;
    nickname: string;
    canSignIn: boolean;
    /** Primary and additional roles (dbo.user_effective_roles); older API builds omit it. */
    roles?: string[];
    rowVersion: string;
  }[];
  permissions: string[];
  /** The menu entries the person starred, in the order starred (migration 104); an older API build omits it. */
  menuFavorites?: string[];
  /** Menu exclusions computed from the signed-in account's team and employee Level. */
  restrictedMenuViews?: string[];
  /** TMT ID can no longer hand this app a token for the person, so copilot scans and ERP sends fail until they sign in again. */
  needsTmtIdSignIn?: boolean;
};

export type PerformanceCycle = {
  id: number;
  code: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  reviewDueDate: string;
  status: "OPEN" | "CALIBRATION" | "CLOSED";
  rowVersion: string;
};

export type PerformanceAssessment = {
  overallScore?: number | null;
  activity?: { mode: string; weight: number; eligible: boolean; eligibleDays: number; automatic: number | null; total: number | null; rating: number | null; frozen: boolean };
  id: number;
  employeeId: number;
  userId: number;
  name: string;
  department: string;
  level: string;
  role: string;
  frameworkCode: "ENGINEERING" | "SALES";
  areaCodes: string[];
  status: "NOT_STARTED" | "SELF_REVIEW" | "MANAGER_REVIEW" | "CALIBRATION" | "COMPLETED";
  selfScores: Array<number | null>;
  managerScores: Array<number | null>;
  displayScores: Array<number | null>;
  evidence: string[];
  selfEvidence: string[];
  managerEvidence: string[];
  selfSummary: string;
  managerSummary: string;
  developmentGoal: string;
  updatedAt: string | null;
  rowVersion: string | null;
};

export type PerformanceOverview = {
  cycles: PerformanceCycle[];
  selectedCycle: PerformanceCycle;
  canManage: boolean;
  assessments: PerformanceAssessment[];
};

export type PerformanceInsight = {
  reasonCode: string;
  kind: "STRENGTH" | "ATTENTION" | "NEXT" | "CONTEXT";
  areaCode: string;
  confidence: "LOW" | "MEDIUM" | "HIGH";
  priority: number;
  facts: Record<string, number | string | boolean | null>;
  source: { type: "PROJECT" | "INQUIRY" | "TASK"; id: number; label: string } | null;
};

export type PerformanceEvidence = {
  frameworkCode: "ENGINEERING" | "SALES";
  employeeId: number;
  employeeName: string;
  cycleId: number;
  cycleCode: string;
  periodStart: string;
  periodEnd: string;
  asOf: string;
  confidence: "LOW" | "MEDIUM" | "HIGH";
  methodology: string;
  insights: PerformanceInsight[];
  sources: Array<{ key: "PROJECT" | "INQUIRY" | "TASK" | "MEETING" | "ESTIMATE"; label: string; count: number; connected: boolean }>;
  metrics: {
    projectCount: number;
    inquiryCount: number;
    assignedTaskCount: number;
    completedTaskCount: number;
    dueTaskCount: number;
    onTimeTaskCount: number;
    overdueTaskCount: number;
    issueTaskCount: number;
    closedIssueCount: number;
    meetingCount?: number;
    estimateCount?: number;
    approvedEstimateCount?: number;
    handoverCount?: number;
  };
  areas: Array<{
    areaCode: string;
    suggestedScore: number | null;
    evidenceText: string;
    signals: Array<{
      id: string;
      areaCode: string;
      sourceType: "PROJECT" | "INQUIRY" | "TASK";
      sourceId: number;
      sourceLabel: string;
      title: string;
      detail: string;
      occurredAt: string | null;
      tone: "green" | "blue" | "violet" | "amber" | "slate";
    }>;
  }>;
};

export type PagedResult<T> = { items: T[]; page: number; pageSize: number; total: number };

export type SalesMaterialCatalogPayload = {
  sourceUrl: string;
  sourceFile: string;
  groups: Array<{
    id: string;
    title: string;
    materials: Array<{ row: number; title: string; language: string; format: string; filename: string; url: string | null }>;
  }>;
  updatedAt?: string;
  updatedBy?: string;
};

export type SupplierPriceHistoryRecord = {
  id: number;
  sourceKey: string;
  projectNumber: string;
  projectName: string;
  customerName: string;
  lineNumber: number;
  categoryCode: string;
  category: string;
  module: string;
  itemCode: string;
  description: string;
  brand: string;
  supplierId: number | null;
  supplierName: string;
  quantity: number;
  unit: string;
  quoteUnitPrice: number;
  actualUnitCost: number;
  actualLineCost: number;
  leadTimeDays: number;
  quotationNumber: string;
  quotationDate: string | null;
  purchaseOrderNumber: string;
  purchaseOrderStatus: string;
  remark: string;
  sourceWorkbook: string;
  sourceQuotationFile: string | null;
  importBatch: string;
  importedAt: string;
};

export type SupplierQuotationRecord = {
  id: number;
  quotationNumber: string;
  supplierReference: string;
  supplierId: number;
  supplierName: string;
  receivedDate: string;
  validUntil: string;
  inquiryId: number | null;
  inquiryNumber: string | null;
  projectName: string | null;
  currency: "THB" | "JPY" | "USD" | "EUR";
  amount: number;
  /** Baht per one unit of a foreign quotation's currency; null on THB, and on a foreign one nobody has rated yet. */
  thbRate: number | null;
  status: "Valid" | "Expiring" | "Expired" | "Superseded";
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedByName: string;
  uploadedAt: string;
  rowVersion: string;
  /** Price lines stored against the document. Zero means it adds nothing to the Price Library. */
  lineCount: number;
  /** `WebReference` cites a public page instead of storing a document; it has no file. */
  sourceKind: "Document" | "WebReference";
  sourceUrl: string;
};

export type InquirySummary = {
  estimateStatus?: string | null;
  id: number;
  number: string;
  inquiryDate: string;
  customerId: number;
  customerCode?: string;
  customerName: string;
  endUserCustomerId?: number | null;
  endUserName?: string | null;
  endUserCode?: string | null;
  projectName: string;
  projectType: string;
  siteLocation?: string;
  targetDelivery?: string | null;
  salesOwner: string | null;
  estimateOwnerId: number;
  estimateOwnerName: string;
  dueDate: string;
  priority: string;
  projectProbability: number;
  customerInterestGrade: string;
  status: string;
  progress: number;
  revision: number;
  estimateId: number | null;
  opportunityId?: number | null;
  opportunityNo?: string | null;
  hasOpportunity?: boolean;
  opportunityStage?: string | null;
  proposalSentOn?: string | null;
  wonOn?: string | null;
  hasProject?: boolean;
  updatedAt: string;
  rowVersion: string;
};

export type InquiryMeeting = {
  id: number;
  meetingDate: string;
  meetingType: string;
  participants: string[];
  requirement: string;
  technical: string;
  decision: string;
  openPoint: string;
  actionItem: string;
  ownerId: number | null;
  ownerName: string | null;
  dueDate: string | null;
  attachmentId: number | null;
  attachmentName: string | null;
  createdByName: string;
  createdAt: string;
  rowVersion: string;
};

export type InquiryAttachment = {
  id: number;
  fileName: string;
  category: string;
  contentType: string;
  sizeBytes: number;
  uploadedByName: string;
  uploadedAt: string;
  rowVersion: string;
};

export type InquiryActivity = {
  id: number;
  entityType: string;
  entityNumber: string;
  action: string;
  actorName: string;
  beforeJson: string | null;
  afterJson: string | null;
  reason: string | null;
  occurredAt: string;
};

export type InquiryEstimate = {
  id: number;
  number: string;
  revision: number;
  ownerId: number;
  ownerName: string;
  createdDate: string;
  dueDate: string;
  status: string;
  progress: number;
  materialTotal: number;
  engineeringTotal: number;
  outsourceTotal: number;
  otherTotal: number;
  overheadState: "Missing" | "Applied" | "Zero" | null;
  overheadTotal: number | null;
  total: number;
  rowVersion: string;
};

export type InquiryDetail = InquirySummary & {
  archived?: boolean;
  deletedEstimateId?: number | null;
  customerCode: string;
  contact: string;
  rfqNo: string | null;
  salesOwner: string | null;
  qualificationNote: string;
  requirement: string;
  background: string;
  scopeSummary: string;
  technical: string;
  targetDelivery: string | null;
  siteLocation: string;
  standard: string;
  special: string;
  remark: string;
  createdAt: string;
  estimate: InquiryEstimate | null;
  meetings: InquiryMeeting[];
  attachments: InquiryAttachment[];
  activity: InquiryActivity[];
};

export type EstimateSummary = {
  id: number;
  number: string;
  inquiryNumber: string;
  customerId: number;
  customerName: string;
  projectName: string;
  projectType: string;
  siteLocation?: string;
  targetDelivery?: string | null;
  ownerId: number;
  ownerName: string;
  revision: number;
  createdDate: string;
  dueDate: string;
  status: string;
  progress: number;
  materialTotal: number;
  engineeringTotal: number;
  outsourceTotal: number;
  transportationTotal: number;
  accommodationTotal: number;
  otherTotal: number;
  contingencyTotal: number;
  total: number;
  updatedAt: string;
  /** The old Excel file's name when the estimate was imported afterwards (historical import); null otherwise. */
  historicalSource?: string | null;
  rowVersion: string;
};

export type ProjectSummary = {
  id: number;
  number: string;
  name: string;
  customerId?: number;
  customerName: string;
  endUserCustomerId?: number | null;
  endUserName?: string | null;
  endUserCode?: string | null;
  status: string;
  projectType: string;
  managerName: string;
  managerId: number;
  leadEngineerId: number;
  leadEngineerName: string;
  purchaseOrderNumber: string;
  purchaseOrderDate: string | null;
  startDate: string;
  targetDelivery: string;
  actualDelivery: string | null;
  site: string;
  remark: string;
  progress: number;
  updatedAt: string;
  rowVersion: string;
  /** Department the project belongs to; a label, not a permission. */
  team?: string | null;
  /** Worked out from the schedule by the API, never typed. */
  health?: ProjectHealth;
  paymentsReceived?: PaymentMilestone[];
  contactIds?: number[];
};

export type ProjectHealth = "On Track" | "At Risk" | "Delayed" | "No plan" | "On Hold" | "Completed";
/** Customer payment stages; only whether each was received is kept, never an amount. */
export type PaymentMilestone = "AFTER_PO" | "AFTER_DESIGN" | "AFTER_INSTALL" | "GO_LIVE";
export type ProjectContactOption = { id: number; name: string; position: string; department: string; phone: string; email: string; siteName: string };

export type ProjectDocument = {
  id: number;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  folderCode: string;
  folderName: string;
  documentType: string;
  remark: string | null;
  uploadedByName: string;
  uploadedAt: string;
  sha256: string | null;
  rowVersion: string;
  /** The signed-in user may withdraw it: uploader, project manager, EM or Admin, and signing does not use it. */
  canWithdraw?: boolean;
};

export type ItemBalance = {
  itemId: number;
  itemCode: string;
  partNumber: string;
  description: string;
  brand: string;
  unit: string;
  location: string;
  usable: number;
  quarantine: number;
  reserved: number;
  available: number;
  onOrder: number;
  averageUnitCost: number;
  reorderLevel: number;
};

export type CreateInquiryInput = {
  opportunityId?: number;
  opportunityRowVersion?: string;
  endUserCustomerId?: number | null;
  customerId: number;
  contact: string;
  projectName: string;
  projectType: string;
  rfqNo?: string;
  salesOwner?: string;
  estimateOwnerId: number;
  dueDate: string;
  priority: string;
  projectProbability: number;
  customerInterestGrade: string;
  qualificationNote?: string;
  requirement?: string;
  background?: string;
  scopeSummary?: string;
  technical?: string;
  targetDelivery?: string;
  siteLocation?: string;
  standard?: string;
  special?: string;
  remark?: string;
};

/** "Start from a previous estimate": the ledgers to carry into the new R00 (all unless turned off). */
export type EstimateStartFrom = {
  sourceEstimateId: number;
  includeCostItems?: boolean;
  includeManhour?: boolean;
  includeExpenses?: boolean;
  includeOtherCosts?: boolean;
};

export type CreateEstimateInput = {
  inquiryId: number;
  ownerId: number;
  dueDate: string;
  contingencyRate: number;
  copyFrom?: EstimateStartFrom;
};

/*
 * A project's plan (owner, 2026-11-03): the Master Plan lists the main headings with the customer's dates; the
 * Team Plan breaks each heading into tasks, each with a member, and each task into the functions to build.
 * id names the schedule row an edit changes; a row without one is new.
 */
/** A function may leave out its member and its dates (both or neither): it then has its task's. */
export type ProjectPlanFunction = { id?: number; name: string; userId?: number | null; start?: string; finish?: string };
export type ProjectPlanTask = { id?: number; name: string; userId: number; start: string; finish: string; planManDays: number; functions?: ProjectPlanFunction[] };
export type ProjectPlanHeading = { id?: number; name: string; start: string; finish: string; tasks?: ProjectPlanTask[] };

export type CreateProjectInput = {
  endUserCustomerId?: number | null;
  /** The project number issued by the ERP. */
  projectNumber: string;
  /** The approved estimate the project comes from; left out when withoutEstimate is set. */
  estimateId?: number;
  /** Application team, PM or Admin: the project names its own customer, name and type. */
  withoutEstimate?: boolean;
  customerId?: number;
  projectName?: string;
  projectType?: string;
  purchaseOrderNumber: string;
  purchaseOrderDate: string;
  managerId: number;
  leadEngineerId: number;
  startDate: string;
  targetDelivery: string;
  site: string;
  remark?: string;
  /** The headings with their tasks and functions; with rows, the API sets the project dates from the first start to the last finish. */
  masterPlan?: ProjectPlanHeading[];
  department?: string | null;
  paymentsReceived?: PaymentMilestone[];
  contactIds?: number[];
};

export type CreateCustomerInput = {
  code: string;
  name: string;
  nameTh?: string;
  nameEn?: string;
  nameJa?: string;
  contact?: string;
  contactNameTh?: string;
  contactNameEn?: string;
  contactNameJa?: string;
  contactTitleTh?: string;
  contactTitleEn?: string;
  contactTitleJa?: string;
  department?: string;
  position?: string;
  email?: string;
  phone?: string;
  industry?: string;
  site?: string;
};

export type CreateSupplierInput = {
  code: string;
  name: string;
  category: string;
  contact?: string;
  email?: string;
  phone?: string;
  brands?: string[];
};

export type CreateInventoryItemInput = {
  itemCode: string;
  partNumber?: string;
  description: string;
  brand?: string;
  unit: string;
  location?: string;
  reorderLevel: number;
  averageUnitCost: number;
  leadTimeDays: number;
  preferredSupplierId?: number;
};

export type CreatedMasterRecord = {
  id: number;
  code: string;
  name: string;
  rowVersion: string;
};

export type EmployeeRecord = {
  id: number;
  employeeNo: number;
  nameEn: string;
  nameTh: string;
  department: string;
  jobTitle: string;
  mobile: string;
  email: string;
  nickname: string;
  birthDate: string | null;
  uniformSize: string;
  shoeSize: string;
  /** Linked to tmt-master-data (migration 120): names and nickname follow master, and leaving master marks the row inactive. */
  masterLinked: boolean;
  /** Start and end dates are private like the birth date: only master.write readers get them. */
  startWorkDate: string | null;
  endWorkDate: string | null;
  position: string;
  isActive: boolean;
  userId: number | null;
  applicationRole: string | null;
  accountActive: boolean | null;
  dailyRate: number | null;
  updatedAt: string;
  rowVersion: string;
};

export type EmployeeInput = {
  employeeNo: number;
  nameEn: string;
  nameTh?: string;
  department: string;
  jobTitle: string;
  mobile?: string;
  email: string;
  nickname?: string;
  birthDate?: string;
  uniformSize?: string;
  shoeSize?: string;
  startWorkDate: string;
  endWorkDate?: string;
  position: string;
  isActive: boolean;
};

export type EstimateCostItem = {
  priceSetKey?: string | null;
  isPriceSet?: boolean;
  quantityPerSet?: number | null;
  id: number;
  categoryCode: string;
  category: string;
  subcategory: string;
  module: string;
  itemCode: string;
  description: string;
  brand: string;
  model: string;
  specification: string | null;
  supplierId: number | null;
  supplierName: string | null;
  quantity: number;
  unit: string;
  unitCost: number;
  lineTotal: number;
  priceSource: string;
  referenceNumber: string | null;
  referenceProject: string | null;
  priceDate: string | null;
  remark: string | null;
  ownerId: number;
  ownerName: string;
  status: string;
  updatedAt: string;
  canEdit: boolean;
  rowVersion: string;
};

export type EstimateManhourLine = {
  id: number;
  package: string;
  activity: string;
  department: string;
  level: string;
  costType: "Engineering" | "Installation";
  /** Null for a line written before disciplines existed that no rule could place. */
  discipline: EstimateDiscipline | null;
  /** True when no discipline is stored yet and the one shown is read from the work package or activity name. */
  disciplineInferred?: boolean;
  provider: "Internal" | "Supplier";
  supplierId: number | null;
  supplierName: string | null;
  quotationNumber: string | null;
  priceDate: string | null;
  engineers: number;
  manDays: number;
  hoursPerDay: number;
  dailyRate: number;
  manHours: number;
  lineCost: number;
  ownerId: number;
  ownerName: string;
  remark: string | null;
  updatedAt: string;
  canEdit: boolean;
  rowVersion: string;
};

export type EstimateExpenseLine = {
  id: number;
  package: string;
  expenseType: string;
  description: string;
  costType: "Engineering" | "Installation";
  discipline: EstimateDiscipline | null;
  disciplineInferred?: boolean;
  supplierId: number | null;
  supplierName: string | null;
  referenceNumber: string | null;
  quantity: number;
  unit: string;
  unitCost: number;
  lineTotal: number;
  ownerId: number;
  ownerName: string;
  remark: string | null;
  updatedAt: string;
  canEdit: boolean;
  rowVersion: string;
};

export type EstimateOtherCostLine = {
  id: number;
  category: "Outsource" | "Transportation" | "Accommodation" | "Other Cost";
  description: string;
  quantity: number;
  unit: string;
  unitCost: number;
  lineTotal: number;
  remark: string | null;
  canEdit: boolean;
  rowVersion: string;
};

export type EstimateAssignment = {
  id: number;
  section: string;
  ownerId: number;
  ownerName: string;
  supportId: number | null;
  supportName: string | null;
  dueDate: string;
  status: string;
  progress: number;
  comment: string | null;
  rowVersion: string;
  canEdit: boolean;
};

export type EstimateRevision = {
  id: number;
  revision: number;
  code: string;
  reason: string;
  description: string;
  createdById: number;
  createdByName: string;
  createdAt: string;
  reviewedById: number | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  status: string;
  total: number;
};

export type EstimateValidationIssue = {
  code: string;
  message: string;
  entityType: string;
  entityId: number;
  severity: "Error" | "Warning" | string;
};

export type EstimateWorkspaceCapabilities = {
  canEdit: boolean;
  canEditAllSections: boolean;
  editableSections: string[];
  canSubmit: boolean;
  canApprove: boolean;
  canRequestRevision: boolean;
  canCreateRevision: boolean;
  /** May open a new revision from an earlier one: owner or manager, while approved or being edited. */
  canRestoreRevision?: boolean;
  canManageAssignments: boolean;
  canUpdateContingency: boolean;
  canEditCostItems: boolean;
  canEditManhour: boolean;
  canEditExpenses: boolean;
  canEditOtherCosts: boolean;
};

export type EstimateCostWorkspace = {
  header: {
    overhead?: EstimateOverhead;
    id: number;
    number: string;
    inquiryId: number;
    inquiryNumber: string;
    customerId: number;
    customerCode: string;
    customerName: string;
    projectName: string;
    projectType: string;
    ownerId: number;
    ownerName: string;
    revision: number;
    createdDate: string;
    dueDate: string;
    status: string;
    progress: number;
    contingencyRate: number;
    archived?: boolean;
    lockedAt: string | null;
    lockedBy: number | null;
    lockedByName: string | null;
    createdAt: string;
    updatedAt: string;
    rowVersion: string;
    /** POST /sync counts changes from here; see lib/record-live-sync.ts. */
    syncCursor: string;
    totals: {
      overhead?: number | null;
      material: number;
      engineering: number;
      outsource: number;
      transportation: number;
      accommodation: number;
      other: number;
      subtotal: number;
      contingency: number;
      total: number;
    };
  };
  capabilities: EstimateWorkspaceCapabilities;
  costItems: EstimateCostItem[];
  manhourLines: EstimateManhourLine[];
  expenseLines: EstimateExpenseLine[];
  otherCostLines: EstimateOtherCostLine[];
  assignments: EstimateAssignment[];
  revisionHistory: EstimateRevision[];
  /** Revisions opened by going back to an earlier one, and which one each was copied from. */
  revisionSources?: Array<{ revision: number; fromRevision: number; note?: string | null }>;
  validationIssues: EstimateValidationIssue[];
  /** Who may decide the estimate and what has happened to its current revision (owner 2026-11-06). */
  review?: EstimateReview;
};

export type EstimateReview = {
  /** The listed approvers; one of them decides, never on their own estimate. */
  approvers: Array<{ id: number; name: string; isOwner: boolean }>;
  submittedBy: string | null;
  submittedAt: string | null;
  /** The latest decision on this revision, while nothing newer has happened. */
  decision: "Approved" | "Revision requested" | null;
  decidedBy: string | null;
  decidedAt: string | null;
  /** The decision's comment or reason, else the submission's comment. */
  note: string | null;
};

export type EstimateErpCategory = "Hardware" | "Software" | "Service" | "Installation" | "License" | "Maintenance" | "Training";
export type EstimateErpSourceType = "CostItem" | "ManhourLine" | "ExpenseLine" | "OtherCostLine" | "Contingency";

export type EstimateErpSummary = {
  estimateId: number;
  revision: number;
  estimateRowVersion: string;
  categories: Array<{ category: EstimateErpCategory; amount: number; lineCount: number }>;
  unmapped: { amount: number; lineCount: number };
  overhead: { state: "Missing" | "Applied" | "Zero"; amount: number };
  classifiedTotal: number;
  canonicalTotal: number;
  difference: number;
  reconciled: boolean;
  capabilities: { canEditMappings: boolean; canExport: boolean };
  lines: Array<{
    sourceType: EstimateErpSourceType;
    sourceId: number | null;
    description: string;
    internalCategory: string;
    amount: number;
    erpCategory: EstimateErpCategory | "Unmapped";
    mappingRowVersion: string | null;
    copiedFromRevision: number | null;
    /** True when a person chose this category instead of letting the labour rule derive it. */
    manualOverride: boolean;
    item?: string | number | null;
    modelPartNumber?: string | null;
    supplier?: string | null;
    brand?: string | null;
    leadTime?: string | null;
    quoteRevision?: string | null;
    unitPrice?: number | null;
    quantity?: number | null;
    unit?: string | null;
    remark?: string | null;
  }>;
  /** Cost lines that are written as one row on the ERP sheet; the lines themselves are untouched. */
  groups: ErpGroup[];
  /** The Cost Sheet in the Pegasus ERP; `enabled` is false when this server has no ERP connection. */
  erp?: { enabled: boolean; link: EstimateErpLink | null; sheets?: EstimateErpSheetRef[] };
};

/** One approved revision's own Cost Sheet in the Pegasus ERP; the ERP keeps the earlier ones (owner 2026-11-21, migration 119). */
export type EstimateErpSheetRef = { revision: number; costSheetNo: string | null; status: string | null; url: string | null; sentAt: string | null };

export type EstimateErpLink = {
  ref: string;
  costSheetNo: string | null;
  /** CONFIRMED, or LINKED once a sales quotation in the ERP uses the sheet. */
  status: string | null;
  /** The estimate revision of the newest Cost Sheet the ERP accepted; a later approved revision is still to be sent, as a new sheet. */
  revision: number | null;
  total: number | null;
  url: string | null;
  sentAt: string | null;
  syncedAt: string | null;
  /** Why the current revision's send failed; cleared once one succeeds. */
  error: string | null;
};

export type EstimateErpOutcome = { sent: boolean; result?: string | null; costSheetNo?: string | null; status?: string | null; message?: string };

/** A row of the ERP summary sheet as the _ERP_ workbook writes it: what the ERP gets as one Cost Sheet line. */
export type EstimateErpSheetRow = {
  sourceType: string;
  description: string;
  internalCategory: string;
  erpCategory: string;
  amount: number;
  supplier?: string;
  brand?: string;
  leadTime?: string;
  quoteRevision?: string;
  unitPrice?: number;
  quantity?: number;
  unit?: string;
};

/** Sends the sheet's rows; `resend` writes the revision again, for a Cost Sheet deleted in the ERP. */
export const sendEstimateToErp = (id: number, lines: EstimateErpSheetRow[], resend = false) =>
  apiRequest<EstimateErpOutcome>(`/api/v1/estimates/${id}/erp-send`, { method: "POST", body: JSON.stringify({ lines, resend }) });

export const refreshEstimateErp = (id: number) => apiRequest<EstimateErpOutcome>(`/api/v1/estimates/${id}/erp-refresh`, { method: "POST", body: "{}" });

export type EstimateErpMappingInput = {
  sourceType: EstimateErpSourceType;
  sourceId: number | null;
  erpCategory: EstimateErpCategory | "Unmapped";
  mappingRowVersion: string | null;
};

export type EstimateOverhead = {
  state: "Missing" | "Applied" | "Zero";
  policyId: number | null;
  policyVersion: number | null;
  hourlyRate: number | null;
  eligibleDirectHours: number | null;
  amount: number | null;
};

export type CostItemInput = {
  estimateRowVersion: string;
  lineRowVersion?: string;
  categoryCode: string;
  category: string;
  subcategory?: string;
  module: string;
  itemCode: string;
  description: string;
  brand?: string;
  model?: string;
  specification?: string;
  supplierId?: number;
  quantity: number;
  unit: string;
  unitCost: number;
  priceSource: string;
  referenceNumber?: string;
  referenceProject?: string;
  priceDate?: string;
  remark?: string;
  ownerId: number;
};

export type EstimateManhourInput = {
  estimateRowVersion: string;
  lineRowVersion?: string;
  package: string;
  activity: string;
  department: string;
  level: string;
  costType: "Engineering" | "Installation";
  discipline?: EstimateDiscipline;
  provider: "Internal" | "Supplier";
  supplierId?: number;
  quotationNumber?: string;
  priceDate?: string;
  engineers: number;
  manDays: number;
  hoursPerDay: number;
  dailyRate: number;
  ownerId: number;
  remark?: string;
};

export type EstimateExpenseInput = {
  estimateRowVersion: string;
  lineRowVersion?: string;
  package: string;
  expenseType: string;
  description: string;
  costType: "Engineering" | "Installation";
  discipline?: EstimateDiscipline;
  supplierId?: number;
  referenceNumber?: string;
  quantity: number;
  unit: string;
  unitCost: number;
  ownerId: number;
  remark?: string;
};

export type EstimateOtherCostInput = {
  estimateRowVersion: string;
  lineRowVersion?: string;
  category: "Outsource" | "Transportation" | "Accommodation" | "Other Cost";
  description: string;
  quantity: number;
  unit: string;
  unitCost: number;
  remark?: string;
};

export type EstimateAssignmentInput = {
  estimateRowVersion: string;
  lineRowVersion: string;
  ownerId: number;
  supportId?: number;
  dueDate: string;
  status: string;
  progress: number;
  comment?: string;
};

export type EstimateAssignmentCreateInput = {
  estimateRowVersion: string;
  section: string;
  ownerId: number;
  supportId?: number;
  dueDate: string;
  comment?: string;
};

export type AssignmentNotificationResult = {
  status: "sent" | "disabled" | "failed" | "not_required";
  recipients: string[];
};

export const assignmentDeliveryNote = (notification: AssignmentNotificationResult): string => {
  if (notification.status === "sent") return ` · แจ้งทางอีเมลแล้ว (${notification.recipients.length})`;
  if (notification.status === "failed") return " · ส่งอีเมลไม่สำเร็จ กรุณาแจ้งผู้รับผิดชอบเอง (แจ้งเตือนในระบบแล้ว)";
  if (notification.status === "disabled") return " · แจ้งเตือนในระบบแล้ว (อีเมลยังไม่เปิดใช้งาน)";
  return "";
};

export type EstimateAssignmentMutationResult = {
  id: number;
  rowVersion: string;
  estimateRowVersion: string;
  notification: AssignmentNotificationResult;
};

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

async function authorizedFetch(path: string, init?: RequestInit, timeoutMs = 30_000) {
  if (!IS_API_CONFIGURED) throw new Error("NEXT_PUBLIC_API_BASE_URL is missing or invalid.");
  const headers = new Headers(init?.headers);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (IS_TEAM_TEST_MODE) {
    const session = getTeamTestSession();
    if (!session) throw new Error("Team test session is missing. Please sign in again.");
    headers.set("X-Team-Test-Email", session.email);
    headers.set("X-Team-Test-Code", session.accessCode);
  } else if (!IS_TMT_ID_MODE) {
    const token = await acquireApiToken();
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (typeof init?.body === "string" && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const response = await fetch(`${API_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`, {
    ...init,
    headers,
    signal,
    // TMT ID keeps the session in a cookie the API origin owns; a split-origin
    // deployment only sends it when the request opts into credentials.
    credentials: IS_TMT_ID_MODE ? "include" : "same-origin",
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => ({ code: "http_error", message: response.statusText }))) as { code?: string; message?: string };
    const code = response.status === 401 ? "session_expired" : (error.code ?? "http_error");
    const message = response.status === 401 ? "Your session is no longer valid. Please sign in again." : (error.message ?? "The request failed.");
    throw new ApiClientError(response.status, code, message);
  }
  return response;
}

export async function apiRequest<T>(path: string, init?: RequestInit, timeoutMs = 30_000): Promise<T> {
  const response = await authorizedFetch(path, init, timeoutMs);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function uploadCrmDocument(file: File, customerId: number, opportunityId?: number, activityId?: number) {
  const body = new FormData();
  body.set("file", file);
  body.set("customerId", String(customerId));
  if (opportunityId) body.set("opportunityId", String(opportunityId));
  if (activityId) body.set("activityId", String(activityId));
  return (await authorizedFetch("/api/v1/crm/documents", { method: "POST", body }, 120_000)).json();
}
export async function downloadCrmDocument(id: number): Promise<Blob> {
  return (await authorizedFetch(`/api/v1/crm/documents/${id}/content`, { headers: { Accept: "application/octet-stream" } }, 120_000)).blob();
}

export type ReportEvidenceAttachment = {
  attachmentId: number;
  attachmentName: string;
  attachmentContentType: "image/jpeg" | "image/png";
  attachmentSizeBytes: number;
  attachmentSha256: string;
};

/** Downscale camera/library photos before upload so iPad users do not wait on full-resolution images. */
export async function prepareReportEvidenceImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") && !/\.(heic|heif|jpe?g|png)$/i.test(file.name)) throw new Error("Choose an image from the camera or photo library.");
  if (file.size > 30 * 1024 * 1024) throw new Error("The selected image is too large. Choose an image under 30 MB.");
  const source = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("This image format cannot be opened. Choose a JPEG or PNG image."));
      image.src = source;
    });
    const maximum = 2400,
      scale = Math.min(1, maximum / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot prepare the image.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => (value ? resolve(value) : reject(new Error("The image could not be prepared."))), "image/jpeg", 0.86));
    const stem =
      (file.name || "evidence")
        .replace(/\.[^.]+$/, "")
        .replace(/[^\p{L}\p{N}._ -]+/gu, "-")
        .slice(0, 120) || "evidence";
    return new File([blob], `${stem}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
  } finally {
    URL.revokeObjectURL(source);
  }
}

export async function uploadReportEvidence(reportId: number, file: File): Promise<ReportEvidenceAttachment> {
  const body = new FormData();
  body.set("file", await prepareReportEvidenceImage(file));
  return (await authorizedFetch(`/api/v1/reports/workspace/${reportId}/evidence`, { method: "POST", body }, 120_000)).json() as Promise<ReportEvidenceAttachment>;
}

export async function downloadReportEvidence(reportId: number, attachmentId: number): Promise<Blob> {
  return (await authorizedFetch(`/api/v1/reports/workspace/${reportId}/evidence/${attachmentId}/content`, { headers: { Accept: "image/*" } }, 120_000)).blob();
}

/** A screenshot for a customer issue (Projects > Punchlist): downscaled to JPEG like report evidence. */
export async function uploadIssueImage<T>(itemId: number, file: File): Promise<T> {
  const body = new FormData();
  body.set("file", await prepareReportEvidenceImage(file));
  return (await authorizedFetch(`/api/v1/issue-items/${itemId}/images`, { method: "POST", body }, 120_000)).json() as Promise<T>;
}

export async function downloadIssueImage(itemId: number, imageId: number): Promise<Blob> {
  return (await authorizedFetch(`/api/v1/issue-items/${itemId}/images/${imageId}/content`, { headers: { Accept: "image/*" } }, 60_000)).blob();
}

export type ReportExportRecord = {
  id: number;
  revision: number;
  format: "pdf" | "pptx";
  fileName: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
};

/** Archive a generated PDF/PPTX export to NAS-backed document storage so every export is retained. */
export async function uploadReportExport(reportId: number, format: "pdf" | "pptx", bytes: Uint8Array, fileName: string): Promise<ReportExportRecord> {
  const contentType = format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  const body = new FormData();
  body.set("file", new File([bytes as BlobPart], fileName, { type: contentType }));
  return (await authorizedFetch(`/api/v1/reports/workspace/${reportId}/exports`, { method: "POST", body }, 120_000)).json() as Promise<ReportExportRecord>;
}

export const loadBootstrap = () => apiRequest<BootstrapData>("/api/v1/bootstrap");

/** Master data's baht rate in force on a date; null rate when master has none for the currency. */
export type MasterThbRate = { currency: string; rate: number; effectiveFrom: string };
export const fetchMasterThbRate = (currency: string, date: string) => apiRequest<{ rate: MasterThbRate | null }>(`/api/v1/exchange-rates/thb?${new URLSearchParams({ currency, date })}`);

/** Replaces the person's starred menu entries (at most eight, in the order starred) and returns the saved list. */
export const saveMenuFavorites = (views: readonly string[]) =>
  apiRequest<{ views: string[] }>("/api/v1/me/menu-favorites", {
    method: "PUT",
    body: JSON.stringify({ views }),
  });

export async function downloadSupportAttachment(ticketId: number, attachmentId: number) {
  return (await authorizedFetch(`/api/v1/support/tickets/${ticketId}/attachments/${attachmentId}/content`, { headers: { Accept: "application/octet-stream" } }, 120_000)).blob();
}

export async function uploadSupportAttachment(ticketId: number, file: File, requestKey: string, internal = false) {
  const body = new FormData();
  body.append("file", file);
  body.append("requestKey", requestKey);
  body.append("internal", String(internal));
  return (await authorizedFetch(`/api/v1/support/tickets/${ticketId}/attachments`, { method: "POST", body }, 120_000)).json() as Promise<{ id: number }>;
}

export async function downloadHistoricalPrSource(id: number): Promise<Blob> {
  const response = await authorizedFetch(`/api/v1/historical-pr/${id}/source`, { headers: { Accept: "application/octet-stream" } });
  return response.blob();
}

export const loadPerformanceOverview = (cycleId?: number) => apiRequest<PerformanceOverview>(`/api/v1/performance/overview${cycleId ? `?cycleId=${cycleId}` : ""}`);

export const loadPerformanceEvidence = (employeeId: number, cycleId: number) => apiRequest<PerformanceEvidence>(`/api/v1/performance/evidence/${employeeId}?cycleId=${cycleId}`);

export const updatePerformanceAssessment = (
  employeeId: number,
  input: {
    cycleId: number;
    scores: Array<{ areaCode: string; score: number; evidence?: string }>;
    summary: string;
    developmentGoal: string;
    submit: boolean;
    rowVersion?: string | null;
  },
) =>
  apiRequest<{ id: number; status: string; rowVersion: string }>(`/api/v1/performance/assessments/${employeeId}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export const completePerformanceAssessment = (
  employeeId: number,
  input: {
    cycleId: number;
    calibrationNote: string;
    rowVersion: string;
  },
) =>
  apiRequest<{ id: number; status: "COMPLETED"; rowVersion: string }>(`/api/v1/performance/assessments/${employeeId}/complete`, {
    method: "POST",
    body: JSON.stringify(input),
  });

const queryString = (values: Record<string, string | number | boolean | undefined>) => {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== "") params.set(key, String(value));
  });
  const result = params.toString();
  return result ? `?${result}` : "";
};

/** How many inquiries carry one status, over the list's other filters (GET /api/v1/inquiries?summary=true). */
export type InquiryStatusCount = { status: string; count: number };

export const listInquiries = (values: {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  customerId?: number;
  projectType?: string;
  ownerId?: number;
  priority?: string;
  interestGrade?: string;
  probabilityFrom?: number;
  probabilityTo?: number;
  inquiryFrom?: string;
  inquiryTo?: string;
  dueFrom?: string;
  dueTo?: string;
  /** The Sales V2 list's summary bar: adds statusSummary, one row per status over every filter but the status. */
  summary?: boolean;
}) => apiRequest<PagedResult<InquirySummary> & { statusSummary?: InquiryStatusCount[] }>(`/api/v1/inquiries/${queryString(values)}`);

export const createInquiry = (input: CreateInquiryInput) =>
  apiRequest<{ id: number; number: string; rowVersion: string; notification: AssignmentNotificationResult }>("/api/v1/inquiries/", { method: "POST", body: JSON.stringify(input) });

export const loadInquiry = (id: number) => apiRequest<InquiryDetail>(`/api/v1/inquiries/${id}`);

export const updateInquiryProjectType = (id: number, input: { projectType: string; rowVersion: string }) =>
  apiRequest<{ projectType: string; rowVersion: string }>(`/api/v1/inquiries/${id}/project-type`, { method: "PUT", body: JSON.stringify(input) });

export const assignInquiryOwner = (id: number, estimateOwnerId: number, rowVersion: string) =>
  apiRequest<{
    id: number;
    estimateOwnerId: number;
    estimateOwnerName: string;
    rowVersion: string;
    notification: AssignmentNotificationResult;
    /** The inquiry's estimate took the same owner (null when it had none or already had that owner). */
    estimateOwnerMoved: { estimateNumber: string; sectionsMoved: number } | null;
  }>(`/api/v1/inquiries/${id}/assignment`, {
    method: "PUT",
    body: JSON.stringify({ estimateOwnerId, rowVersion }),
  });

export type UpdateInquiryQualificationInput = {
  projectProbability: number;
  customerInterestGrade: string;
  qualificationNote?: string;
  rowVersion: string;
};

export const updateInquiryQualification = (id: number, input: UpdateInquiryQualificationInput) =>
  apiRequest<{ id: number; projectProbability: number; customerInterestGrade: string; qualificationNote: string | null; rowVersion: string }>(`/api/v1/inquiries/${id}/qualification`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export type CreateInquiryMeetingInput = {
  meetingDate: string;
  meetingType: string;
  participants: string[];
  requirement?: string;
  technical?: string;
  decision?: string;
  openPoint?: string;
  actionItem?: string;
  ownerId?: number;
  dueDate?: string;
  attachmentId?: number;
};

export const createInquiryMeeting = (id: number, input: CreateInquiryMeetingInput) =>
  apiRequest<{ id: number; rowVersion: string }>(`/api/v1/inquiries/${id}/meetings`, { method: "POST", body: JSON.stringify(input) });

export async function uploadInquiryAttachment(id: number, input: { file: File; category: string }) {
  const body = new FormData();
  body.set("file", input.file);
  body.set("category", input.category);
  const response = await authorizedFetch(`/api/v1/inquiries/${id}/attachments`, { method: "POST", body }, 120_000);
  return response.json() as Promise<InquiryAttachment>;
}

export async function downloadInquiryAttachment(id: number, attachmentId: number) {
  const response = await authorizedFetch(`/api/v1/inquiries/${id}/attachments/${attachmentId}/content`, { headers: { Accept: "application/octet-stream" } }, 120_000);
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const quotedName = disposition.match(/filename="([^"]+)"/i)?.[1];
  let fileName = quotedName;
  if (encodedName) {
    try {
      fileName = decodeURIComponent(encodedName);
    } catch {
      fileName = encodedName;
    }
  }
  return { blob: await response.blob(), fileName };
}

export const listEstimates = (values: {
  mine?: boolean;
  page?: number;
  pageSize?: number;
  search?: string;
  status?: string;
  customerId?: number;
  projectType?: string;
  ownerId?: number;
  department?: string;
  confidentiality?: string;
  language?: string;
  revision?: number;
  /** Only the estimates imported afterwards from an old Excel Estimate Cost. */
  historical?: boolean;
  /** The V2 list's summary bar: adds statusSummary, one row per status over every filter but the status. */
  summary?: boolean;
}) => apiRequest<PagedResult<EstimateSummary> & { statusSummary?: EstimateStatusCount[] }>(`/api/v1/estimates/${queryString(values)}`);

export type EstimateStatusCount = { status: string; count: number; total: number };

/** A project without an estimate that the signed-in person may import an old Excel Estimate Cost for. */
export type HistoricalImportProject = { id: number; projectNo: string; name: string; projectType: string; status: string; startDate: string; customerName: string; hasInquiry: boolean };
export type HistoricalImportResult = { id: number; number: string; inquiryNumber: string; inquiryCreated: boolean; projectId: number; projectNo: string; alreadyImported: boolean };
export const listHistoricalImportProjects = () => apiRequest<HistoricalImportProject[]>("/api/v1/estimates/historical-import/projects");
/** One old workbook becomes a Draft estimate linked to the project; the original file goes along and is checked on the server. */
export const importHistoricalEstimate = (payload: Record<string, unknown>, file: File) => {
  const body = new FormData();
  body.append("payload", JSON.stringify(payload));
  body.append("file", file);
  return apiRequest<HistoricalImportResult>("/api/v1/estimates/historical-import", { method: "POST", body }, 180_000);
};

export type CostItemLookupField = "itemCode" | "description" | "brand" | "supplier";
export type CostItemLookupRecord = {
  key: string;
  sourceKind: "Estimate" | "Historical Purchase" | "Supplier Quotation" | "Web Reference";
  sourceNumber: string;
  projectName: string;
  categoryCode: string;
  category: string;
  subcategory: string;
  module: string;
  itemCode: string;
  description: string;
  brand: string;
  model: string;
  specification: string | null;
  supplierId: number | null;
  supplierName: string | null;
  unit: string;
  unitCost: number;
  priceSource: string;
  referenceNumber: string | null;
  referenceProject: string | null;
  priceDate: string | null;
  uses: number;
};
/** Type-ahead over every current-revision cost line and the imported purchase history; one row per distinct part. */
export const lookupCostItems = (values: { q: string; field?: CostItemLookupField; limit?: number }, signal?: AbortSignal) =>
  apiRequest<{ items: CostItemLookupRecord[] }>(`/api/v1/estimates/cost-item-lookup${queryString(values)}`, signal ? { signal } : undefined);

/** Estimate lines with a supplier whose price is missing, undated or about 180 days old, in one request (2026-12-09). */
export type WaitingSupplierPriceLine = {
  id: number;
  estimateId: number;
  estimateNo: string;
  estimateStatus: string;
  projectName: string;
  customerName: string;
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
};

export const listWaitingSupplierPrices = () => apiRequest<{ items: WaitingSupplierPriceLine[]; estimateCount: number }>("/api/v1/pricing/waiting-supplier-prices");

/** Every priced line of the live estimates, for the Price Library, in one request (2026-12-09). */
export const listEstimatePriceLines = () => apiRequest<{ items: WaitingSupplierPriceLine[]; estimateCount: number }>("/api/v1/pricing/estimate-prices");

export const listSupplierPriceHistory = (values: { page?: number; pageSize?: number; search?: string; supplierId?: number } = {}) =>
  apiRequest<PagedResult<SupplierPriceHistoryRecord>>(`/api/v1/pricing/history${queryString(values)}`);

export const listSupplierQuotations = (values: { page?: number; pageSize?: number; search?: string; supplierId?: number; inquiryId?: number; status?: string } = {}) =>
  apiRequest<PagedResult<SupplierQuotationRecord>>(`/api/v1/supplier-quotations/${queryString(values)}`);

export async function createSupplierQuotation(input: {
  file: File;
  supplierId: number;
  supplierReference?: string;
  receivedDate: string;
  validUntil: string;
  inquiryId?: number;
  currency: SupplierQuotationRecord["currency"];
  amount: number;
  thbRate?: number | null;
  /** Sent with the document so the quotation and its price lines commit together. */
  lines?: QuotationLineItem[];
}) {
  const body = new FormData();
  body.set("file", input.file);
  body.set("supplierId", String(input.supplierId));
  body.set("supplierReference", input.supplierReference ?? "");
  body.set("receivedDate", input.receivedDate);
  body.set("validUntil", input.validUntil);
  if (input.inquiryId) body.set("inquiryId", String(input.inquiryId));
  body.set("currency", input.currency);
  body.set("amount", String(input.amount));
  if (input.thbRate) body.set("thbRate", String(input.thbRate));
  if (input.lines?.length) body.set("lines", JSON.stringify(input.lines));
  const response = await authorizedFetch("/api/v1/supplier-quotations/", { method: "POST", body }, 120_000);
  return response.json() as Promise<{ id: number; quotationNumber: string; rowVersion: string; lineCount: number }>;
}

export async function downloadSupplierQuotation(id: number) {
  const response = await authorizedFetch(`/api/v1/supplier-quotations/${id}/content`, { headers: { Accept: "application/octet-stream" } }, 120_000);
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const quotedName = disposition.match(/filename="([^"]+)"/i)?.[1];
  let fileName = quotedName;
  if (encodedName) {
    try {
      fileName = decodeURIComponent(encodedName);
    } catch {
      fileName = encodedName;
    }
  }
  return { blob: await response.blob(), fileName };
}

export type QuotationLineItem = {
  id?: number;
  lineNo: number;
  itemCode: string;
  description: string;
  brand: string;
  model: string;
  qty: number;
  unit: string;
  unitPrice: number;
  lineTotal?: number;
  currency: string;
  remark: string;
};

export type QuotationLineForPriceLibrary = QuotationLineItem & {
  quotationId: number;
  quotationNumber: string;
  supplierReference: string;
  receivedDate: string;
  validUntil: string;
  supplierId: number;
  supplierName: string;
  sourceKind: "Document" | "WebReference";
  sourceUrl: string;
};

/**
 * Records a price read off a vendor's public page. There is no document to upload —
 * the link and the date it was read are the evidence — so this is plain JSON and the
 * row is numbered RP- rather than SQ- to keep the two apart wherever they are read.
 */
export const createReferencePrice = (input: {
  supplierId: number;
  sourceUrl: string;
  supplierReference?: string;
  receivedDate: string;
  validUntil: string;
  currency: SupplierQuotationRecord["currency"];
  amount: number;
  thbRate?: number | null;
  inquiryId?: number | null;
  lines?: QuotationLineItem[];
}) => apiRequest<{ id: number; quotationNumber: string; rowVersion: string; lineCount: number }>("/api/v1/supplier-quotations/reference", { method: "POST", body: JSON.stringify(input) });

export const saveQuotationLines = (quotationId: number, lines: QuotationLineItem[]) =>
  apiRequest<void>(`/api/v1/supplier-quotations/${quotationId}/lines`, { method: "PUT", body: JSON.stringify({ lines }) });

export const listQuotationLines = (quotationId: number) => apiRequest<QuotationLineItem[]>(`/api/v1/supplier-quotations/${quotationId}/lines`);

export const listAllQuotationLinesForPriceLibrary = () => apiRequest<QuotationLineForPriceLibrary[]>("/api/v1/supplier-quotation-lines");

export const updateSupplierQuotation = (
  id: number,
  patch: {
    supplierId?: number;
    supplierReference?: string;
    receivedDate?: string;
    validUntil?: string;
    currency?: SupplierQuotationRecord["currency"];
    amount?: number;
    /** Left out, the rate stays while the currency does; null clears it. */
    thbRate?: number | null;
    inquiryId?: number | null;
    /** Accepted only on a `WebReference` row; a document-backed one keeps its file. */
    sourceUrl?: string;
    rowVersion: string;
  },
) =>
  apiRequest<{ rowVersion: string }>(`/api/v1/supplier-quotations/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });

export const deleteSupplierQuotation = (id: number) => apiRequest<void>(`/api/v1/supplier-quotations/${id}`, { method: "DELETE" });

export const updateSupplier = (id: number, input: { name: string; category: string; contact?: string; email?: string; phone?: string; brands?: string[] }) =>
  apiRequest<{ id: number }>(`/api/v1/master/suppliers/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export const deleteSupplier = (id: number) => apiRequest<void>(`/api/v1/master/suppliers/${id}`, { method: "DELETE" });

export const findOrCreateSupplier = (input: { name: string; taxId: string; category?: string }) =>
  apiRequest<{ id: number; name: string; created: boolean }>("/api/v1/master/suppliers/find-or-create", {
    method: "POST",
    body: JSON.stringify(input),
  });

// PDF quotation parsing — proxied through the Node backend to the Python pdf-parser service
export type ParsedQuotationResult = {
  supplierName: string;
  supplierTaxId: string;
  quotationNumber: string;
  receivedDate: string;
  validUntil: string;
  currency: "THB" | "JPY" | "USD" | "EUR";
  totalAmount: number;
  lines: QuotationLineItem[];
  rawText: string;
  requiresOcr: boolean;
  confidence: Record<string, "high" | "low" | "none">;
};

// Copilot reads documents on one shared GPU queue; the API gives up at 280 s, so the browser waits a little longer than that.
const COPILOT_SCAN_TIMEOUT_MS = 300_000;

export async function parsePdfViaBackend(file: File): Promise<ParsedQuotationResult> {
  const form = new FormData();
  form.append("file", file, file.name);
  const response = await authorizedFetch("/api/v1/supplier-quotations/parse-pdf", { method: "POST", body: form }, COPILOT_SCAN_TIMEOUT_MS);
  return response.json() as Promise<ParsedQuotationResult>;
}

export async function scanBusinessCardViaBackend(image: Blob, fileName: string): Promise<BusinessCardExtraction> {
  const form = new FormData();
  form.append("file", image, fileName);
  const response = await authorizedFetch("/api/v1/business-cards/scan", { method: "POST", body: form }, COPILOT_SCAN_TIMEOUT_MS);
  return response.json() as Promise<BusinessCardExtraction>;
}

export const createEstimate = (input: CreateEstimateInput) =>
  apiRequest<{ id: number; number: string; rowVersion: string; copied: Omit<EstimateCopyResult, "estimateRowVersion"> | null }>("/api/v1/estimates/", { method: "POST", body: JSON.stringify(input) });

export const estimateWorkflow = (id: number, action: "submit" | "approve" | "request-revision" | "create-revision", rowVersion: string, comment = "", erpLines: EstimateErpSheetRow[] | null = null) =>
  /* Approving also sends the ERP sheet's rows to the Pegasus ERP when the server is connected; `erp` says how that went. */
  apiRequest<{ id: number; status: string; rowVersion: string; erp?: EstimateErpOutcome }>(`/api/v1/estimates/${id}/${action}`, {
    method: "POST",
    body: JSON.stringify({ comment, rowVersion, ...(erpLines ? { erpLines } : {}) }),
  });

export const loadEstimateCostWorkspace = (id: number) => apiRequest<EstimateCostWorkspace>(`/api/v1/estimates/${id}/cost-workspace`);

/** The lines of one revision in the history, as they counted then. Read-only. */
export type EstimateRevisionDetail = {
  estimateId: number;
  revision: number;
  code: string;
  reason: string;
  status: string;
  total: number;
  createdAt: string;
  contingencyRate: number | null;
  /** Null for snapshots written before the breakdown was archived; `total` is always there. */
  totals: Record<"material" | "engineering" | "outsource" | "transportation" | "accommodation" | "other" | "subtotal" | "overhead" | "contingency" | "total", number | null> | null;
  costItems: Array<{
    id: number;
    categoryCode: string;
    category: string;
    module: string;
    itemCode: string;
    description: string;
    brand: string;
    model: string;
    supplierName: string | null;
    quantity: number;
    unit: string;
    unitCost: number;
    lineTotal: number;
    amount: number;
  }>;
  manhourLines: Array<{
    id: number;
    package: string;
    activity: string;
    discipline: string | null;
    provider: string;
    supplierName: string | null;
    engineers: number;
    manDays: number;
    hoursPerDay: number;
    dailyRate: number;
    lineCost: number;
  }>;
  expenseLines: Array<{ id: number; package: string; expenseType: string; description: string; quantity: number; unit: string; unitCost: number; lineTotal: number }>;
  otherCostLines: Array<{ id: number; category: string; description: string; quantity: number; unit: string; unitCost: number; lineTotal: number }>;
};

export const loadEstimateRevision = (id: number, revision: number) => apiRequest<EstimateRevisionDetail>(`/api/v1/estimates/${id}/revisions/${revision}`);

/** Opens a new revision holding a copy of an earlier one; the revision in hand stays in the history. */
export const restoreEstimateRevision = (id: number, fromRevision: number, rowVersion: string, comment = "") =>
  apiRequest<{ id: number; revision: number; fromRevision: number; status: string; rowVersion: string }>(`/api/v1/estimates/${id}/restore-revision`, {
    method: "POST",
    body: JSON.stringify({ fromRevision, rowVersion, ...(comment.trim() ? { comment: comment.trim() } : {}) }),
  });

/** One heartbeat of an open workspace: who else is here, and whether anything changed. */
export const syncEstimate = (id: number, since: string, editingKey: string | null) =>
  apiRequest<SyncBeat>(`/api/v1/estimates/${id}/sync`, { method: "POST", body: JSON.stringify({ since, editingKey }) });

export const pingInquiryPresence = (id: number) => apiRequest<{ viewers: RecordViewer[] }>(`/api/v1/inquiries/${id}/presence`, { method: "POST", body: "{}" });

/** Best effort: a record left without saying so drops out once its last beat goes stale. */
export const leaveRecord = (kind: "estimates" | "inquiries", id: number) => apiRequest<void>(`/api/v1/${kind}/${id}/presence`, { method: "DELETE" }).catch(() => undefined);

export const loadEstimateErpSummary = (id: number) => apiRequest<EstimateErpSummary>(`/api/v1/estimates/${id}/erp-summary`);

export const updateEstimateErpMappings = (id: number, estimateRowVersion: string, mappings: EstimateErpMappingInput[]) =>
  apiRequest<{ estimateRowVersion: string; erpSummary: EstimateErpSummary }>(`/api/v1/estimates/${id}/erp-mappings`, {
    method: "PUT",
    body: JSON.stringify({ estimateRowVersion, mappings }),
  });

export const createEstimateErpGroup = (
  id: number,
  estimateRowVersion: string,
  input: { title: string; quantity?: number; unit?: string; members: Array<{ sourceType: EstimateErpSourceType; sourceId: number }> },
) =>
  apiRequest<{ estimateRowVersion: string; erpSummary: EstimateErpSummary }>(`/api/v1/estimates/${id}/erp-groups`, {
    method: "POST",
    body: JSON.stringify({ estimateRowVersion, ...input }),
  });

export const updateEstimateErpGroup = (id: number, groupId: number, estimateRowVersion: string, groupRowVersion: string, input: { title: string; quantity: number; unit: string }) =>
  apiRequest<{ estimateRowVersion: string; erpSummary: EstimateErpSummary }>(`/api/v1/estimates/${id}/erp-groups/${groupId}`, {
    method: "PUT",
    body: JSON.stringify({ estimateRowVersion, groupRowVersion, ...input }),
  });

export const deleteEstimateErpGroup = (id: number, groupId: number, estimateRowVersion: string) =>
  apiRequest<{ estimateRowVersion: string; erpSummary: EstimateErpSummary }>(`/api/v1/estimates/${id}/erp-groups/${groupId}`, {
    method: "DELETE",
    body: JSON.stringify({ estimateRowVersion }),
  });

export const recordEstimateErpExport = (id: number, input: { estimateRowVersion: string; templateVersion: string; sha256: string; filename: string; fileBase64: string }) =>
  apiRequest<{ recorded: true }>(`/api/v1/estimates/${id}/erp-export-events`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const createCostItem = (estimateId: number, input: CostItemInput) =>
  apiRequest<{ id: number; rowVersion: string; estimateRowVersion: string }>(`/api/v1/estimates/${estimateId}/cost-items`, { method: "POST", body: JSON.stringify(input) });

export const updateCostItem = (estimateId: number, lineId: number, input: CostItemInput) =>
  apiRequest<{ id: number; rowVersion: string; estimateRowVersion: string }>(`/api/v1/estimates/${estimateId}/cost-items/${lineId}`, { method: "PUT", body: JSON.stringify(input) });

export const removeCostItem = (estimateId: number, lineId: number, estimateRowVersion: string, lineRowVersion: string, reason = "") =>
  apiRequest<{ id: number; estimateRowVersion: string }>(`/api/v1/estimates/${estimateId}/cost-items/${lineId}/remove`, {
    method: "POST",
    body: JSON.stringify({ estimateRowVersion, lineRowVersion, reason }),
  });

type EstimateLineMutationResult = { id: number; rowVersion: string; estimateRowVersion: string };
type EstimateLineRemoveResult = { id: number; estimateRowVersion: string };

export const createEstimateManhour = (estimateId: number, input: EstimateManhourInput) =>
  apiRequest<EstimateLineMutationResult>(`/api/v1/estimates/${estimateId}/manhour-lines`, { method: "POST", body: JSON.stringify(input) });

export const updateEstimateManhour = (estimateId: number, lineId: number, input: EstimateManhourInput) =>
  apiRequest<EstimateLineMutationResult>(`/api/v1/estimates/${estimateId}/manhour-lines/${lineId}`, { method: "PUT", body: JSON.stringify(input) });

export const removeEstimateManhour = (estimateId: number, lineId: number, estimateRowVersion: string, lineRowVersion: string, reason = "") =>
  apiRequest<EstimateLineRemoveResult>(`/api/v1/estimates/${estimateId}/manhour-lines/${lineId}/remove`, { method: "POST", body: JSON.stringify({ estimateRowVersion, lineRowVersion, reason }) });

export const createEstimateExpense = (estimateId: number, input: EstimateExpenseInput) =>
  apiRequest<EstimateLineMutationResult>(`/api/v1/estimates/${estimateId}/expense-lines`, { method: "POST", body: JSON.stringify(input) });

export const updateEstimateExpense = (estimateId: number, lineId: number, input: EstimateExpenseInput) =>
  apiRequest<EstimateLineMutationResult>(`/api/v1/estimates/${estimateId}/expense-lines/${lineId}`, { method: "PUT", body: JSON.stringify(input) });

export const removeEstimateExpense = (estimateId: number, lineId: number, estimateRowVersion: string, lineRowVersion: string, reason = "") =>
  apiRequest<EstimateLineRemoveResult>(`/api/v1/estimates/${estimateId}/expense-lines/${lineId}/remove`, { method: "POST", body: JSON.stringify({ estimateRowVersion, lineRowVersion, reason }) });

export const createEstimateOtherCost = (estimateId: number, input: EstimateOtherCostInput) =>
  apiRequest<EstimateLineMutationResult>(`/api/v1/estimates/${estimateId}/other-cost-lines`, { method: "POST", body: JSON.stringify(input) });

export const updateEstimateOtherCost = (estimateId: number, lineId: number, input: EstimateOtherCostInput) =>
  apiRequest<EstimateLineMutationResult>(`/api/v1/estimates/${estimateId}/other-cost-lines/${lineId}`, { method: "PUT", body: JSON.stringify(input) });

export const removeEstimateOtherCost = (estimateId: number, lineId: number, estimateRowVersion: string, lineRowVersion: string, reason = "") =>
  apiRequest<EstimateLineRemoveResult>(`/api/v1/estimates/${estimateId}/other-cost-lines/${lineId}/remove`, { method: "POST", body: JSON.stringify({ estimateRowVersion, lineRowVersion, reason }) });

export const updateEstimateAssignment = (estimateId: number, assignmentId: number, input: EstimateAssignmentInput) =>
  apiRequest<EstimateAssignmentMutationResult>(`/api/v1/estimates/${estimateId}/assignments/${assignmentId}`, { method: "PUT", body: JSON.stringify(input) });

export const createEstimateAssignment = (estimateId: number, input: EstimateAssignmentCreateInput) =>
  apiRequest<EstimateAssignmentMutationResult>(`/api/v1/estimates/${estimateId}/assignments`, { method: "POST", body: JSON.stringify(input) });

export type EstimateCopyInput = {
  estimateRowVersion: string;
  sourceEstimateId: number;
  ownerId: number;
  sections?: string[];
  includeCostItems?: boolean;
  includeManhour?: boolean;
  includeExpenses?: boolean;
  includeOtherCosts?: boolean;
  includeErpCategories?: boolean;
  /** Cost-item modules to copy per section ("" = lines with no module); a section not listed copies every module. */
  modules?: Record<string, string[]>;
};

export type EstimateCopyResult = {
  sourceEstimateId: number;
  sourceNumber: string;
  sourceRevision: number;
  sourceProjectName: string;
  sections: string[];
  costItems: number;
  manhourLines: number;
  expenseLines: number;
  otherCostLines: number;
  erpCategories: number;
  renamedItemCodes: Array<{ original: string; applied: string }>;
  droppedSuppliers: Array<{ line: string; supplierId: number }>;
  estimateRowVersion: string;
};

/** One transactional copy of another estimate's ledgers into this revision. */
export const copyEstimateContent = (estimateId: number, input: EstimateCopyInput) =>
  apiRequest<EstimateCopyResult>(`/api/v1/estimates/${estimateId}/copy-from`, { method: "POST", body: JSON.stringify(input) });

export type MyEstimateAssignment = {
  assignmentId: number;
  estimateId: number;
  estimateNumber: string;
  inquiryNumber: string;
  projectName: string;
  customerName: string;
  revision: number;
  estimateStatus: string;
  estimateDueDate: string | null;
  estimateOwnerId: number;
  estimateOwnerName: string;
  section: string;
  sectionCode: string;
  role: string;
  ownerId: number;
  ownerName: string;
  supportId: number | null;
  supportName: string | null;
  dueDate: string | null;
  status: string;
  progress: number;
  comment: string | null;
  costLineCount: number;
  updatedAt: string;
};

/** Estimate sections assigned to the signed-in engineer, started or not. */
export const listMyEstimateAssignments = (values: { includeClosed?: boolean } = {}) => apiRequest<MyEstimateAssignment[]>(`/api/v1/me/estimate-assignments${queryString(values)}`);

export const updateEstimateContingency = (estimateId: number, contingencyRate: number, rowVersion: string) =>
  apiRequest<{ id: number; contingencyRate: number; rowVersion: string }>(`/api/v1/estimates/${estimateId}/contingency`, {
    method: "PUT",
    body: JSON.stringify({ contingencyRate, rowVersion }),
  });

export const listProjects = (values: { page?: number; pageSize?: number; search?: string; status?: string }) => apiRequest<PagedResult<ProjectSummary>>(`/api/v1/projects/${queryString(values)}`);

export const createProject = (input: CreateProjectInput) =>
  apiRequest<{ id: number; number: string; rowVersion: string; notification: AssignmentNotificationResult }>("/api/v1/projects/", { method: "POST", body: JSON.stringify(input) });

/** Work recorded against a project that stops it being deleted, by source ("BOM", "Purchase order", ...). */
export type ProjectDeletionCheck = { id: number; canDelete: boolean; canForceDelete: boolean; blockers: { source: string; count: number }[] };
export const checkProjectDeletion = (projectId: number) => apiRequest<ProjectDeletionCheck>(`/api/v1/projects/${projectId}/deletion`);
export const deleteProject = (projectId: number, confirmation?: { force: true; confirmProjectNo: string }) =>
  apiRequest<{ id: number; number: string; deleted: true }>(`/api/v1/projects/${projectId}`, { method: "DELETE", ...(confirmation ? { body: JSON.stringify(confirmation) } : {}) });

/** A reusable Master Plan. Days count from the project start; a row without them carries only its name. */
export type ScheduleTemplateRow = { name: string; startOffsetDays: number | null; durationDays: number | null };
/** A row of a template's whole plan (task doc 4.1, migration 129). */
export type ScheduleTemplatePlanRow = { level: number; name: string; party: string; discipline: string | null; startWorkDay: number | null; workDays: number | null; planHours: number };
export type ScheduleTemplate = { id: number; name: string; updatedAt: string; updatedBy: string | null; rowVersion: string; rows: ScheduleTemplateRow[]; plan?: ScheduleTemplatePlanRow[] | null };
export type ScheduleTemplateInput = { name: string; rows: ScheduleTemplateRow[]; plan?: ScheduleTemplatePlanRow[] };
export const listScheduleTemplates = () => apiRequest<ScheduleTemplate[]>("/api/v1/schedule-templates");
export const createScheduleTemplate = (input: ScheduleTemplateInput) => apiRequest<{ id: number; rowVersion: string }>("/api/v1/schedule-templates", { method: "POST", body: JSON.stringify(input) });
export const updateScheduleTemplate = (id: number, input: ScheduleTemplateInput & { rowVersion: string }) =>
  apiRequest<{ id: number; rowVersion: string }>(`/api/v1/schedule-templates/${id}`, { method: "PUT", body: JSON.stringify(input) });
export const deleteScheduleTemplate = (id: number, rowVersion: string) =>
  apiRequest<{ id: number; deleted: true }>(`/api/v1/schedule-templates/${id}`, { method: "DELETE", body: JSON.stringify({ rowVersion }) });

export type UpdateProjectInput = {
  rowVersion: string;
  /** Only a project still on the placeholder (PJ000000) takes the ERP number. */
  projectNumber?: string;
  name?: string;
  projectType?: string;
  status?: string;
  progress?: number;
  managerId?: number;
  leadEngineerId?: number;
  purchaseOrderNumber?: string;
  purchaseOrderDate?: string;
  startDate?: string;
  targetDelivery?: string;
  actualDelivery?: string | null;
  site?: string;
  remark?: string;
  department?: string | null;
  paymentsReceived?: PaymentMilestone[];
  contactIds?: number[];
  /** The whole plan, sent with scheduleVersion: the rows it no longer lists are removed. */
  masterPlan?: ProjectPlanHeading[];
  scheduleVersion?: string | null;
};

export const listProjectContactOptions = (customerId: number) => apiRequest<ProjectContactOption[]>(`/api/v1/projects/contact-options?customerId=${customerId}`);

// Omitted fields keep their saved value, so a screen can send only what it changed.
export const updateProject = (projectId: number, input: UpdateProjectInput) =>
  apiRequest<ProjectSummary & { number: string }>(`/api/v1/projects/${projectId}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export const listProjectDocuments = (projectId: number) => apiRequest<ProjectDocument[]>(`/api/v1/projects/${projectId}/documents`);

/** Takes a mistaken upload out of the project. The row and the stored file stay as evidence. */
export const withdrawProjectDocument = (projectId: number, documentId: number, input: { rowVersion: string; reason: string }) =>
  apiRequest<{ id: number; withdrawn: true }>(`/api/v1/projects/${projectId}/documents/${documentId}`, { method: "DELETE", body: JSON.stringify(input) });

export type ProjectMember = {
  userId: number;
  name: string;
  email: string;
  department: string;
  systemRole: string;
  roleOnProject: string;
  isManager: boolean;
  isLeadEngineer: boolean;
  addedAt: string;
};

export const listProjectMembers = (projectId: number) => apiRequest<ProjectMember[]>(`/api/v1/projects/${projectId}/members`);

export const addProjectMember = (projectId: number, input: { userId: number; roleOnProject?: string }) =>
  apiRequest<{ userId: number; roleOnProject: string }>(`/api/v1/projects/${projectId}/members`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const removeProjectMember = (projectId: number, userId: number) => apiRequest<void>(`/api/v1/projects/${projectId}/members/${userId}`, { method: "DELETE" });

export type DrawingTask = { id: number; name: string; leaderId: number | null; managerId: number | null; leaderName: string | null; managerName: string | null };
export const listDrawingTasks = (projectId: number) => apiRequest<DrawingTask[]>(`/api/v1/projects/${projectId}/drawing-tasks`);

export async function uploadProjectDocument(projectId: number, input: { file: File; folderCode: string; documentType: string; remark?: string; taskId?: number }) {
  const body = new FormData();
  body.set("file", input.file);
  body.set("folderCode", input.folderCode);
  if (input.taskId) body.set("taskId", String(input.taskId));
  body.set("documentType", input.documentType);
  body.set("remark", input.remark ?? "");
  const response = await authorizedFetch(`/api/v1/projects/${projectId}/documents`, { method: "POST", body }, 120_000);
  return response.json() as Promise<ProjectDocument>;
}

export async function downloadProjectDocument(projectId: number, documentId: number) {
  const response = await authorizedFetch(`/api/v1/projects/${projectId}/documents/${documentId}/content`, { headers: { Accept: "application/octet-stream" } }, 120_000);
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const quotedName = disposition.match(/filename="([^"]+)"/i)?.[1];
  let fileName = quotedName;
  if (encodedName) {
    try {
      fileName = decodeURIComponent(encodedName);
    } catch {
      fileName = encodedName;
    }
  }
  return { blob: await response.blob(), fileName };
}

export const createCustomer = (input: CreateCustomerInput) => apiRequest<CreatedMasterRecord>("/api/v1/master/customers", { method: "POST", body: JSON.stringify(input) });

export const createSupplier = (input: CreateSupplierInput) => apiRequest<CreatedMasterRecord>("/api/v1/master/suppliers", { method: "POST", body: JSON.stringify(input) });

export const createInventoryItem = (input: CreateInventoryItemInput) => apiRequest<CreatedMasterRecord>("/api/v1/master/inventory-items", { method: "POST", body: JSON.stringify(input) });

export const listEmployees = (values: { search?: string; activeOnly?: boolean } = {}) => apiRequest<EmployeeRecord[]>(`/api/v1/master/employees${queryString(values)}`);

/** Someone who signed in with TMT ID but has no account yet (GET /api/v1/master/sign-in-requests). */
export type SignInRequest = {
  subject: string;
  email: string;
  name: string;
  username: string;
  attempts: number;
  firstAttemptAt: string;
  lastAttemptAt: string;
  /** new: add the employee; registered: they only need to sign in again; linkedElsewhere: the email's account uses another sign-in. */
  status: "new" | "registered" | "linkedElsewhere";
};

export const listSignInRequests = () => apiRequest<SignInRequest[]>("/api/v1/master/sign-in-requests");
export const dismissSignInRequest = (subject: string) => apiRequest<void>(`/api/v1/master/sign-in-requests/${encodeURIComponent(subject)}`, { method: "DELETE" });

/** An account that signs in but has no Employee Master record, so no department (GET /api/v1/master/unlinked-accounts). */
export type UnlinkedAccount = {
  userId: number;
  email: string;
  name: string;
  role: string;
  department: string;
  createdAt: string;
  lastUsedAt: string | null;
  /** An active employee already has this email but does not point at the account; saving that employee links it. */
  employeeId: number | null;
  employeeNo: number | null;
};

export const listUnlinkedAccounts = () => apiRequest<UnlinkedAccount[]>("/api/v1/master/unlinked-accounts");

export const createEmployee = (input: EmployeeInput) =>
  apiRequest<{ id: number; employeeNo: number; nameEn: string; rowVersion: string }>("/api/v1/master/employees", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const updateEmployee = (id: number, input: EmployeeInput & { rowVersion: string }) =>
  apiRequest<{ id: number; employeeNo: number; nameEn: string; rowVersion: string }>(`/api/v1/master/employees/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export const listAccessRoles = () => apiRequest<{ items: AccessRole[] }>("/api/v1/admin/roles");

export const listUserRoles = (id: number) => apiRequest<UserRoleAssignment>(`/api/v1/admin/users/${id}/roles`);

export const grantUserRole = (id: number, input: { roleCode: string; reason: string }) =>
  apiRequest<{ userId: number; roleCode: string }>(`/api/v1/admin/users/${id}/roles`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const revokeUserRole = (id: number, roleCode: string) => apiRequest<void>(`/api/v1/admin/users/${id}/roles/${encodeURIComponent(roleCode)}`, { method: "DELETE" });

export const updateUserRole = (id: number, input: { roleCode: string; rowVersion: string }) =>
  apiRequest<{ id: number; role: string; rowVersion: string }>(`/api/v1/admin/users/${id}/role`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export const listInventory = (values: { search?: string; reorderOnly?: boolean }) => apiRequest<ItemBalance[]>(`/api/v1/inventory/items${queryString(values)}`);

// ---------------------------------------------------------------------------
// Knowledge & Document Hub
// ---------------------------------------------------------------------------

export type KnowledgeCategory = {
  id: number;
  parentId: number | null;
  code: string;
  nameEn: string;
  nameTh: string;
  nameJa: string;
  defaultDocumentType: string | null;
  defaultConfidentiality: string;
  sortOrder: number;
  isActive: boolean;
  documentCount: number;
};

export type KnowledgeDocumentRow = {
  id: number;
  documentNumber: string;
  title: string;
  documentType: string;
  categoryId: number;
  categoryName: string;
  department: string;
  ownerId: number;
  ownerName: string;
  confidentiality: string;
  /** Display status: adds Review Due, Expired and Archived over the workflow status. */
  status: string;
  workflowStatus: string;
  language: string;
  tags: string;
  nextReviewDate: string | null;
  updatedAt: string;
  archivedAt: string | null;
  currentRevision: string | null;
  effectiveDate: string | null;
  expiryDate: string | null;
  currentVersionId: number | null;
  acknowledgementTotal: number;
  acknowledgementDone: number;
};

export type KnowledgeDocumentVersion = {
  id: number;
  revision: string;
  versionNumber: number;
  status: string;
  changeType: string;
  changeSummary: string;
  effectiveDate: string | null;
  expiryDate: string | null;
  createdAt: string;
  createdByName: string;
  approvedAt: string | null;
  approvedByName: string | null;
  publishedAt: string | null;
  publishedByName: string | null;
  fileName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  supersededByVersionId: number | null;
};

export type KnowledgeApprovalStep = {
  id: number;
  versionId: number;
  sequence: number;
  stepType: string;
  approverId: number;
  approverName: string;
  status: string;
  comment: string;
  actedAt: string | null;
};

export type KnowledgeRelation = {
  id: number;
  entityType: string;
  entityId: number;
  relationType: string;
  createdAt: string;
  createdByName: string;
};

export type KnowledgeDocumentDetail = {
  document: KnowledgeDocumentRow & { description: string; rowVersion: string; createdAt: string };
  versions: KnowledgeDocumentVersion[];
  approvals: KnowledgeApprovalStep[];
  relations: KnowledgeRelation[];
};

export type KnowledgeAcknowledgement = {
  id: number;
  documentId: number;
  documentNumber: string;
  title: string;
  versionId: number;
  revision: string;
  assignedAt: string;
  dueAt: string | null;
  status: string;
  overdue: boolean;
};

export type KnowledgeAuditEvent = {
  id: number;
  occurredAt: string;
  actorName: string;
  actorRole: string;
  action: string;
  versionId: number | null;
  revision: string | null;
  before: string | null;
  after: string | null;
  reason: string;
  relatedEntityType: string | null;
  relatedEntityId: number | null;
};

export type KnowledgeComment = {
  id: number;
  versionId: number | null;
  parentCommentId: number | null;
  authorId: number;
  authorName: string;
  content: string;
  mentionedUserIds: string;
  resolvedAt: string | null;
  resolvedByName: string | null;
  createdAt: string;
  updatedAt: string;
};

export type KnowledgePermission = {
  id: number;
  subjectType: string;
  subjectId: number | null;
  subjectName: string;
  department: string | null;
  permissionLevel: string;
  grantedByName: string;
  createdAt: string;
};

export type KnowledgeArticleRow = {
  id: number;
  slug: string;
  title: string;
  summary: string;
  articleType: string;
  categoryId: number;
  categoryName: string;
  ownerId: number;
  ownerName: string;
  status: string;
  confidentiality: string;
  language: string;
  tags: string;
  reviewDate: string | null;
  helpfulCount: number;
  notHelpfulCount: number;
  viewCount: number;
  updatedAt: string;
};

export type KnowledgeArticleDetail = KnowledgeArticleRow & {
  content: string;
  createdAt: string;
  rowVersion: string;
};

export type KnowledgeNumberSequence = {
  id: number;
  prefix: string;
  scopeCode: string;
  scopeName: string;
  lastNumber: number;
  padding: number;
  isActive: boolean;
  updatedAt: string;
};

export type KnowledgeDashboard = {
  totalDocuments: number;
  published: number;
  inWorkflow: number;
  expired: number;
  reviewDueWithin90Days: number;
  myDrafts: number;
  presentations: number;
  assignedReviews: number;
  assignedApprovals: number;
  acknowledgementsRequired: number;
  articles: number;
};

export const getKnowledgeDashboard = () => apiRequest<KnowledgeDashboard>("/api/v1/knowledge/dashboard");

export const getSalesMaterialCatalog = () => apiRequest<SalesMaterialCatalogPayload>("/api/v1/knowledge/sales-materials");

export const updateSalesMaterialCatalog = (catalog: SalesMaterialCatalogPayload) =>
  apiRequest<SalesMaterialCatalogPayload>("/api/v1/knowledge/sales-materials", {
    method: "PUT",
    body: JSON.stringify(catalog),
  });

export const listKnowledgeCategories = (includeInactive = false) =>
  apiRequest<{ items: KnowledgeCategory[] }>(`/api/v1/knowledge/categories${queryString({ includeInactive: includeInactive || undefined })}`);

export const createKnowledgeCategory = (input: {
  parentId?: number;
  code: string;
  nameEn: string;
  nameTh?: string;
  nameJa?: string;
  defaultDocumentType?: string;
  defaultConfidentiality?: string;
  sortOrder: number;
  isActive: boolean;
}) => apiRequest<{ id: number }>("/api/v1/knowledge/categories", { method: "POST", body: JSON.stringify(input) });

export const updateKnowledgeCategory = (
  id: number,
  input: {
    parentId?: number;
    code: string;
    nameEn: string;
    nameTh?: string;
    nameJa?: string;
    defaultDocumentType?: string;
    defaultConfidentiality?: string;
    sortOrder: number;
    isActive: boolean;
  },
) => apiRequest<{ id: number }>(`/api/v1/knowledge/categories/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const listKnowledgeNumberSequences = () => apiRequest<{ items: KnowledgeNumberSequence[] }>("/api/v1/knowledge/number-sequences");

export const createKnowledgeNumberSequence = (input: Omit<KnowledgeNumberSequence, "id" | "updatedAt">) =>
  apiRequest<{ id: number }>("/api/v1/knowledge/number-sequences", { method: "POST", body: JSON.stringify(input) });

export const updateKnowledgeNumberSequence = (id: number, input: Omit<KnowledgeNumberSequence, "id" | "updatedAt">) =>
  apiRequest<{ id: number }>(`/api/v1/knowledge/number-sequences/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const listKnowledgeDocuments = (values: {
  search?: string;
  documentType?: string;
  status?: string;
  department?: string;
  confidentiality?: string;
  language?: string;
  categoryId?: number;
  ownerId?: number;
  reviewDue?: boolean;
  includeArchived?: boolean;
  workspace?: boolean;
  page?: number;
  pageSize?: number;
}) => apiRequest<PagedResult<KnowledgeDocumentRow>>(`/api/v1/knowledge/documents${queryString(values)}`);

export const getKnowledgeDocument = (id: number) => apiRequest<KnowledgeDocumentDetail>(`/api/v1/knowledge/documents/${id}`);

export async function createKnowledgeDocument(input: {
  title: string;
  documentType: string;
  categoryId: number;
  numberPrefix: string;
  numberScope: string;
  description?: string;
  department?: string;
  confidentiality?: string;
  language?: string;
  tags?: string;
  ownerId?: number;
  nextReviewDate?: string;
  file?: File;
}) {
  const body = new FormData();
  body.set("title", input.title);
  body.set("documentType", input.documentType);
  body.set("categoryId", String(input.categoryId));
  body.set("numberPrefix", input.numberPrefix);
  body.set("numberScope", input.numberScope);
  if (input.description) body.set("description", input.description);
  if (input.department) body.set("department", input.department);
  if (input.confidentiality) body.set("confidentiality", input.confidentiality);
  if (input.language) body.set("language", input.language);
  if (input.tags) body.set("tags", input.tags);
  if (input.ownerId) body.set("ownerId", String(input.ownerId));
  if (input.nextReviewDate) body.set("nextReviewDate", input.nextReviewDate);
  if (input.file) body.set("file", input.file);
  const response = await authorizedFetch("/api/v1/knowledge/documents", { method: "POST", body }, 120_000);
  return response.json() as Promise<{ id: number; documentNumber: string; versionId: number }>;
}

export async function uploadKnowledgeVersion(
  documentId: number,
  input: {
    file: File;
    changeSummary: string;
    changeType?: "Major" | "Minor";
    baseVersionId?: number;
  },
) {
  const body = new FormData();
  body.set("file", input.file);
  body.set("changeSummary", input.changeSummary);
  body.set("changeType", input.changeType ?? "Major");
  if (input.baseVersionId) body.set("baseVersionId", String(input.baseVersionId));
  const response = await authorizedFetch(`/api/v1/knowledge/documents/${documentId}/versions`, { method: "POST", body }, 120_000);
  return response.json() as Promise<{ versionId: number; revision: string }>;
}

export const submitKnowledgeReview = (
  versionId: number,
  input: {
    reviewerIds: number[];
    approverId: number;
    comment?: string;
  },
) =>
  apiRequest<{ versionId: number; status: string }>(`/api/v1/knowledge/versions/${versionId}/submit`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const decideKnowledgeVersion = (
  versionId: number,
  input: {
    decision: "Approved" | "Request Changes" | "Rejected";
    comment?: string;
  },
) =>
  apiRequest<{ versionId: number; status: string }>(`/api/v1/knowledge/versions/${versionId}/decide`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const publishKnowledgeVersion = (
  versionId: number,
  input: {
    effectiveDate?: string;
    expiryDate?: string;
    comment?: string;
  },
) =>
  apiRequest<{ versionId: number; status: string; supersededVersionId: number | null }>(`/api/v1/knowledge/versions/${versionId}/publish`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const linkKnowledgeDocument = (
  documentId: number,
  input: {
    entityType: string;
    entityId: number;
    relationType?: string;
  },
) =>
  apiRequest<{ id: number }>(`/api/v1/knowledge/documents/${documentId}/relations`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const unlinkKnowledgeDocument = (documentId: number, relationId: number) => apiRequest<void>(`/api/v1/knowledge/documents/${documentId}/relations/${relationId}`, { method: "DELETE" });

export const assignKnowledgeAcknowledgement = (versionId: number, input: { userIds: number[]; dueAt?: string }) =>
  apiRequest<{ versionId: number; assigned: number }>(`/api/v1/knowledge/versions/${versionId}/acknowledgements`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const acknowledgeKnowledge = (acknowledgementId: number) =>
  apiRequest<{ acknowledgementId: number; status: string }>(`/api/v1/knowledge/acknowledgements/${acknowledgementId}/acknowledge`, { method: "POST" });

export const listMyKnowledgeAcknowledgements = () => apiRequest<{ items: KnowledgeAcknowledgement[] }>("/api/v1/knowledge/me/acknowledgements");

export const listKnowledgeAudit = (documentId: number) => apiRequest<{ items: KnowledgeAuditEvent[] }>(`/api/v1/knowledge/documents/${documentId}/audit`);

export const archiveKnowledgeDocument = (documentId: number, reason: string) =>
  apiRequest<{ id: number; status: string }>(`/api/v1/knowledge/documents/${documentId}/archive`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export const setKnowledgeWorkingStatus = (documentId: number, status: "Shared" | "Editing" | "Final", reason?: string) =>
  apiRequest<{ id: number; versionId: number; status: string }>(`/api/v1/knowledge/documents/${documentId}/working-status`, {
    method: "POST",
    body: JSON.stringify({ status, reason }),
  });

export const restoreKnowledgeDocument = (documentId: number, reason: string) =>
  apiRequest<{ id: number; status: string }>(`/api/v1/knowledge/documents/${documentId}/restore`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export const listKnowledgeComments = (documentId: number) => apiRequest<{ items: KnowledgeComment[] }>(`/api/v1/knowledge/documents/${documentId}/comments`);

export const createKnowledgeComment = (
  documentId: number,
  input: {
    content: string;
    versionId?: number;
    parentCommentId?: number;
    mentionedUserIds?: number[];
  },
) =>
  apiRequest<{ id: number }>(`/api/v1/knowledge/documents/${documentId}/comments`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const setKnowledgeCommentResolution = (commentId: number, resolved: boolean) =>
  apiRequest<{ id: number; resolved: boolean }>(`/api/v1/knowledge/comments/${commentId}/resolution`, {
    method: "POST",
    body: JSON.stringify({ resolved }),
  });

export const listKnowledgePermissions = (documentId: number) => apiRequest<{ items: KnowledgePermission[] }>(`/api/v1/knowledge/documents/${documentId}/permissions`);

export const grantKnowledgePermission = (
  documentId: number,
  input: {
    subjectType: string;
    subjectId?: number;
    department?: string;
    permissionLevel: string;
  },
) =>
  apiRequest<{ id: number }>(`/api/v1/knowledge/documents/${documentId}/permissions`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const revokeKnowledgePermission = (documentId: number, permissionId: number) => apiRequest<void>(`/api/v1/knowledge/documents/${documentId}/permissions/${permissionId}`, { method: "DELETE" });

export const listKnowledgeArticles = (values: { search?: string; articleType?: string; status?: string; includeArchived?: boolean; page?: number; pageSize?: number }) =>
  apiRequest<PagedResult<KnowledgeArticleRow>>(`/api/v1/knowledge/articles${queryString(values)}`);

export const getKnowledgeArticle = (id: number) => apiRequest<KnowledgeArticleDetail>(`/api/v1/knowledge/articles/${id}`);

export const createKnowledgeArticle = (input: {
  title: string;
  summary?: string;
  content: string;
  articleType: string;
  categoryId: number;
  ownerId?: number;
  status?: string;
  confidentiality?: string;
  language?: string;
  tags?: string;
  reviewDate?: string;
}) =>
  apiRequest<{ id: number; slug: string }>("/api/v1/knowledge/articles", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const updateKnowledgeArticle = (
  id: number,
  input: {
    title: string;
    summary?: string;
    content: string;
    articleType: string;
    categoryId: number;
    ownerId?: number;
    status?: string;
    confidentiality?: string;
    language?: string;
    tags?: string;
    reviewDate?: string;
  },
) =>
  apiRequest<{ id: number }>(`/api/v1/knowledge/articles/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export const sendKnowledgeArticleFeedback = (id: number, helpful: boolean) =>
  apiRequest<{ id: number; helpful: boolean }>(`/api/v1/knowledge/articles/${id}/feedback`, {
    method: "POST",
    body: JSON.stringify({ helpful }),
  });

export async function downloadKnowledgeVersion(versionId: number) {
  const response = await authorizedFetch(`/api/v1/knowledge/versions/${versionId}/content`, { headers: { Accept: "application/octet-stream" } }, 120_000);
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const quotedName = disposition.match(/filename="([^"]+)"/i)?.[1];
  const fileName = encodedName ? decodeURIComponent(encodedName) : (quotedName ?? `document-${versionId}`);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function previewKnowledgeVersion(versionId: number) {
  const response = await authorizedFetch(`/api/v1/knowledge/versions/${versionId}/content?preview=true`, { headers: { Accept: "application/pdf,image/*,text/*" } }, 120_000);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const preview = window.open(url, "_blank", "noopener,noreferrer");
  if (!preview) {
    URL.revokeObjectURL(url);
    throw new Error("The browser blocked the preview window. Allow pop-ups and try again.");
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/* ==========================================================================
   Sales Intake & Engineer Site Visit

   Appended block — nothing above is touched. The shapes follow the JSON the
   Node routes return (backend-node/src/routes/sales-intakes.ts, site-visits-*.ts,
   site-visit-reports.ts and visit-master.ts).
   ========================================================================== */

export type IntakeStatus = "Draft" | "Pending Technical Review" | "More Information Required" | "Ready to Schedule" | "Scheduled" | "Completed" | "On Hold" | "Cancelled" | "Closed";

export type VisitStatus =
  | "Tentative"
  | "Pending Engineer Confirmation"
  | "Pending Customer Confirmation"
  | "Confirmed"
  | "In Progress"
  | "Report Pending"
  | "Report Under Review"
  | "Completed"
  | "On Hold"
  | "Reschedule Requested"
  | "Cancelled"
  | "Customer No-show"
  | "Closed";

export type ReportSlaState = "not_applicable" | "on_track" | "due_soon" | "overdue" | "met" | "missed";

export type VisitTypeRecord = {
  id: number;
  code: string;
  nameEn: string;
  nameTh: string;
  nameJa: string;
  description: string;
  defaultDurationMinutes: number;
  defaultEngineerCount: number;
  requiresManagerApproval: boolean;
  sortOrder: number;
  isActive: boolean;
  checklistTemplateId: number | null;
  rowVersion: string;
};

export type VisitSkillRecord = {
  id: number;
  code: string;
  nameEn: string;
  nameTh: string;
  nameJa: string;
  discipline: string;
  sortOrder: number;
  isActive: boolean;
  engineerCount: number;
  rowVersion: string;
};

export type ChecklistItemRecord = {
  id: number;
  sortOrder: number;
  section: string;
  prompt: string;
  responseType: string;
  unit: string;
  isRequired: boolean;
  guidance: string;
  isActive: boolean;
};

export type ChecklistTemplateRecord = {
  id: number;
  code: string;
  name: string;
  visitTypeId: number | null;
  visitTypeName: string | null;
  description: string;
  version: number;
  isActive: boolean;
  rowVersion: string;
  items: ChecklistItemRecord[];
};

export type SlaPolicyRecord = {
  id: number;
  code: string;
  name: string;
  visitTypeId: number | null;
  visitTypeName: string | null;
  reviewResponseDays: number;
  scheduleLeadDays: number;
  reportDueDays: number;
  reportWarningHours: number;
  isDefault: boolean;
  isActive: boolean;
  rowVersion: string;
};

export type EngineerSkillRecord = {
  id: number;
  userId: number;
  userName: string;
  department: string;
  skillId: number;
  skillCode: string;
  skillName: string;
  proficiency: string;
  note: string;
  rowVersion: string;
};

export type EngineerAvailabilityRecord = {
  id: number;
  userId: number;
  userName: string;
  kind: string;
  reason: string;
  startsAt: string;
  endsAt: string;
  rowVersion: string;
};

export type VisitMasterData = {
  visitTypes: VisitTypeRecord[];
  skills: VisitSkillRecord[];
  checklistTemplates: ChecklistTemplateRecord[];
  slaPolicies: SlaPolicyRecord[];
  engineerSkills: EngineerSkillRecord[];
  availability: EngineerAvailabilityRecord[];
};

export type SalesIntakeSummary = {
  id: number;
  number: string;
  status: IntakeStatus;
  customerId: number;
  customerName: string;
  siteName: string;
  subject: string;
  requestDate: string;
  salesOwnerId: number;
  salesOwnerName: string;
  priority: string;
  requiredResponseDate: string | null;
  readinessScore: number;
  blockerCount: number;
  warningCount: number;
  purposeCount: number;
  attachmentCount: number;
  visitId: number | null;
  visitNumber: string | null;
  visitStatus: string | null;
  scheduledStart: string | null;
  updatedAt: string;
  rowVersion: string;
  isArchived: boolean;
};

export type SalesIntakeRequirement = {
  problemStatement: string;
  desiredCapability: string;
  expectedResult: string;
  expectedScope: string;
  outOfScope: string;
  existingProcess: string;
  currentPainPoint: string;
  targetCycleTime: string;
  productInformation: string;
  qualityRequirement: string;
  specialRequirement: string;
  budgetRange: string;
  expectedTimeline: string;
  competitorInformation: string;
  additionalNotes: string;
};

export type SalesIntakeMachine = {
  machineName: string;
  machineModel: string;
  machineSerialNo: string;
  manufacturer: string;
  existingSystem: string;
  controllerBrand: string;
  availableDrawing: string;
  utilityInformation: string;
  installationArea: string;
  spaceLimitation: string;
  workingEnvironment: string;
  safetyRequirement: string;
  productionSchedule: string;
  shutdownWindow: string;
  ppeRequirement: string;
  siteAccessRequirement: string;
  photographyRestricted: boolean;
  ndaRequired: boolean;
};

export type SalesIntakeContact = {
  siteId: number | null;
  siteContactId: number | null;
  customerBranch: string;
  siteName: string;
  siteAddress: string;
  contactName: string;
  contactDepartment: string;
  contactPosition: string;
  contactPhone: string;
  contactEmail: string;
  contactChannel: string;
};

export type IntakeWindowRecord = { id: number; startsAt: string; endsAt: string; preference: number; note: string };
export type IntakePurposeRecord = { visitTypeId: number; code: string; name: string; note: string };
export type IntakeSkillRecord = { skillId: number; code: string; name: string; source: string; isMandatory: boolean; note: string };

export type IntakeAttachmentRecord = {
  id: number;
  name: string;
  category: string;
  description: string;
  version: number;
  contentType: string;
  sizeBytes: number;
  scanStatus: string;
  uploadedByName: string;
  uploadedAt: string;
  rowVersion: string;
};

export type IntakeReviewRecord = {
  id: number;
  reviewerId: number;
  reviewerName: string;
  decision: string;
  comment: string;
  visitScope: string;
  engineerCount: number;
  estimatedDurationMinutes: number;
  requiredEquipment: string;
  riskAssessment: string;
  safetyConcern: string;
  requiresManagerApproval: boolean;
  managerApprovedByName: string | null;
  managerApprovedAt: string | null;
  missingInformation: string;
  readinessScoreAtReview: number;
  createdAt: string;
};

export type StatusHistoryRecord = {
  id: number;
  entityType: string;
  entityId: number;
  entityNumber: string;
  previousStatus: string | null;
  newStatus: string;
  reason: string | null;
  changedByName: string;
  changedAt: string;
};

export type ReadinessCheckResult = {
  key: string;
  label: string;
  weight: number;
  severity: "blocker" | "warning";
  hint: string;
  passed: boolean;
};

export type ReadinessResult = {
  score: number;
  blockerCount: number;
  warningCount: number;
  canSubmit: boolean;
  checks: ReadinessCheckResult[];
};

export type DuplicateReferenceRecord = { id: number; number: string; subject: string; requestDate: string; status: string };

export type TraceabilityLinkRecord = {
  id: number;
  sourceType: string;
  sourceId: number;
  targetType: string;
  targetId: number;
  targetNumber: string;
  relation: string;
  note: string;
  createdByName: string;
  createdAt: string;
};

export type SiteVisitSummary = {
  id: number;
  number: string;
  intakeId: number;
  intakeNumber: string;
  status: VisitStatus;
  customerId: number;
  customerName: string;
  siteName: string;
  subject: string;
  visitTypeId: number;
  visitTypeName: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  timeZoneId: string;
  requiredEngineerCount: number;
  assignedCount: number;
  acceptedCount: number;
  leadEngineerName: string | null;
  engineerNames: string;
  engineerConfirmed: boolean;
  customerConfirmed: boolean;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  reportDueAt: string | null;
  reportStatus: string | null;
  reportSlaState: ReportSlaState;
  skillMatchPercent: number;
  updatedAt: string;
  rowVersion: string;
  isArchived: boolean;
};

export type SalesIntakeDetail = {
  id: number;
  number: string;
  status: IntakeStatus;
  customerId: number;
  customerCode: string;
  customerName: string;
  subject: string;
  customerReferenceNo: string;
  requestDate: string;
  salesOwnerId: number;
  salesOwnerName: string;
  priority: string;
  requiredResponseDate: string | null;
  customerExpectedCompletion: string | null;
  source: string;
  relatedInquiryId: number | null;
  relatedInquiryNumber: string | null;
  relatedProjectId: number | null;
  relatedProjectNumber: string | null;
  contact: SalesIntakeContact;
  requirement: SalesIntakeRequirement;
  machine: SalesIntakeMachine;
  readinessScore: number;
  blockerCount: number;
  warningCount: number;
  submittedAt: string | null;
  submittedByName: string | null;
  department: string;
  createdByName: string;
  createdAt: string;
  updatedByName: string;
  updatedAt: string;
  isArchived: boolean;
  rowVersion: string;
  purposes: IntakePurposeRecord[];
  skills: IntakeSkillRecord[];
  windows: IntakeWindowRecord[];
  attachments: IntakeAttachmentRecord[];
  reviews: IntakeReviewRecord[];
  visits: SiteVisitSummary[];
  statusHistory: StatusHistoryRecord[];
  links: TraceabilityLinkRecord[];
  duplicateReferences: DuplicateReferenceRecord[];
  readiness: ReadinessResult;
  allowedTransitions: string[];
};

export type SaveIntakeWindowInput = { startsAt: string; endsAt: string; preference: number; note?: string };

export type SaveSalesIntakeInput = {
  customerId: number;
  subject: string;
  customerReferenceNo?: string;
  requestDate?: string;
  salesOwnerId: number;
  priority: string;
  requiredResponseDate?: string | null;
  customerExpectedCompletion?: string | null;
  source: string;
  relatedInquiryId?: number | null;
  relatedProjectId?: number | null;
  contact: SalesIntakeContact;
  requirement: SalesIntakeRequirement;
  machine: SalesIntakeMachine;
  visitTypeIds: number[];
  skillIds: number[];
  windows: SaveIntakeWindowInput[];
  rowVersion?: string;
};

export type VisitAssignmentRecord = {
  id: number;
  engineerId: number;
  engineerName: string;
  department: string;
  assignmentRole: string;
  status: string;
  skillMatchPercent: number;
  skills: string[];
  missingSkills: string[];
  conflictOverride: boolean;
  overrideReason: string | null;
  overrideByName: string | null;
  overrideAt: string | null;
  respondedAt: string | null;
  responseNote: string | null;
  proposedStart: string | null;
  proposedEnd: string | null;
  isActive: boolean;
  assignedByName: string;
  assignedAt: string;
  rowVersion: string;
};

export type VisitConfirmationRecord = {
  id: number;
  party: string;
  outcome: string;
  channel: string;
  confirmedByName: string;
  confirmedAt: string;
  comment: string;
  evidenceAttachmentId: number | null;
  recordedByName: string;
  recordedAt: string;
};

export type VisitScheduleHistoryRecord = {
  id: number;
  previousStart: string | null;
  previousEnd: string | null;
  newStart: string | null;
  newEnd: string | null;
  reason: string;
  changedByName: string;
  changedAt: string;
};

export type VisitChecklistResponseRecord = {
  itemId: number;
  sortOrder: number;
  section: string;
  prompt: string;
  responseType: string;
  itemUnit: string;
  isRequired: boolean;
  guidance: string;
  responseId: number | null;
  responseValue: string | null;
  numericValue: number | null;
  unit: string;
  isNotApplicable: boolean;
  note: string | null;
  answeredByName: string | null;
  answeredAt: string | null;
  rowVersion: string | null;
};

export type VisitFindingRecord = {
  id: number;
  kind: string;
  title: string;
  detail: string;
  measurementValue: number | null;
  measurementUnit: string;
  severity: string;
  sortOrder: number;
  createdByName: string;
  createdAt: string;
  rowVersion: string;
};

export type VisitAttachmentRecord = {
  id: number;
  findingId: number | null;
  name: string;
  category: string;
  description: string;
  version: number;
  contentType: string;
  sizeBytes: number;
  scanStatus: string;
  uploadedByName: string;
  uploadedAt: string;
  rowVersion: string;
};

export type VisitActionItemRecord = {
  id: number;
  title: string;
  detail: string;
  ownerId: number | null;
  ownerName: string;
  dueDate: string | null;
  status: string;
  completedAt: string | null;
  createdByName: string;
  createdAt: string;
  rowVersion: string;
};

export type VisitReportRevisionRecord = {
  id: number;
  revision: number;
  status: string;
  visitSummary: string;
  customerRequirement: string;
  existingCondition: string;
  findingsSummary: string;
  measurementSummary: string;
  rootCause: string;
  recommendedSolution: string;
  proposedScope: string;
  assumption: string;
  exclusion: string;
  risk: string;
  safetyConcern: string;
  customerAdditionalRequest: string;
  engineerConclusion: string;
  salesFollowUp: string;
  nextStep: string;
  changeSummary: string;
  createdByName: string;
  createdAt: string;
  approvedByName: string | null;
  approvedAt: string | null;
  rowVersion: string;
};

export type VisitReportRecord = {
  id: number;
  number: string;
  visitId: number;
  visitNumber: string;
  status: string;
  currentRevision: number;
  authorId: number;
  authorName: string;
  submittedAt: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewComment: string;
  customerAcknowledgedBy: string;
  customerAcknowledgedAt: string | null;
  hasCustomerSignature: boolean;
  dueAt: string | null;
  slaState: ReportSlaState;
  createdAt: string;
  updatedAt: string;
  rowVersion: string;
  current: VisitReportRevisionRecord | null;
  revisions: VisitReportRevisionRecord[];
};

export type SiteVisitDetail = {
  id: number;
  number: string;
  status: VisitStatus;
  intakeId: number;
  intakeNumber: string;
  intakeSubject: string;
  customerId: number;
  customerCode: string;
  customerName: string;
  siteName: string;
  siteAddress: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  visitTypeId: number;
  visitTypeName: string;
  checklistTemplateId: number | null;
  checklistTemplateName: string | null;
  slaPolicyId: number | null;
  slaPolicyName: string | null;
  reportDueDays: number;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  timeZoneId: string;
  travelMinutesBefore: number;
  travelMinutesAfter: number;
  meetingPoint: string;
  requiredEquipment: string;
  internalNote: string;
  customerNote: string;
  requiredEngineerCount: number;
  engineerConfirmedAt: string | null;
  customerConfirmedAt: string | null;
  checkedInAt: string | null;
  checkedInByName: string | null;
  checkInLatitude: number | null;
  checkInLongitude: number | null;
  locationConsentGiven: boolean;
  checkedOutAt: string | null;
  checkedOutByName: string | null;
  actualAttendees: string;
  customerAttendees: string;
  executionNote: string;
  reportDueAt: string | null;
  reportSlaState: ReportSlaState;
  closedAt: string | null;
  closedByName: string | null;
  closeReason: string;
  department: string;
  createdByName: string;
  createdAt: string;
  updatedByName: string;
  updatedAt: string;
  isArchived: boolean;
  rowVersion: string;
  requiredSkills: string[];
  teamSkillMatchPercent: number;
  missingSkills: string[];
  assignments: VisitAssignmentRecord[];
  confirmations: VisitConfirmationRecord[];
  scheduleHistory: VisitScheduleHistoryRecord[];
  checklist: VisitChecklistResponseRecord[];
  findings: VisitFindingRecord[];
  attachments: VisitAttachmentRecord[];
  actionItems: VisitActionItemRecord[];
  statusHistory: StatusHistoryRecord[];
  links: TraceabilityLinkRecord[];
  report: VisitReportRecord | null;
  allowedTransitions: string[];
  canExecute: boolean;
};

export type EngineerCandidateRecord = {
  id: number;
  name: string;
  email: string;
  department: string;
  role: string;
  skills: string[];
  skillMatchPercent: number;
  missingSkills: string[];
  openAssignments: number;
  scheduledMinutesInWindow: number;
  conflictCount: number;
  conflictDetail: string;
  travelMinutes: number;
  isActive: boolean;
  isAssigned: boolean;
};

export type CalendarEntryRecord = {
  visitId: number;
  visitNumber: string;
  status: VisitStatus;
  customerName: string;
  siteName: string;
  visitTypeName: string;
  startsAt: string;
  endsAt: string;
  travelMinutesBefore: number;
  travelMinutesAfter: number;
  engineerIds: number[];
  engineerNames: string;
};

export type CalendarUnavailableRecord = {
  id: number;
  userId: number;
  userName: string;
  kind: string;
  reason: string;
  startsAt: string;
  endsAt: string;
};

export type CalendarResult = {
  from: string;
  to: string;
  visits: CalendarEntryRecord[];
  unavailable: CalendarUnavailableRecord[];
};

export type PreviousVisitRecord = {
  id: number;
  number: string;
  visitTypeName: string;
  status: string;
  scheduledStart: string | null;
  engineerNames: string;
  reportStatus: string | null;
};

export type PreVisitBriefRecord = {
  visit: SiteVisitDetail;
  requirement: SalesIntakeRequirement;
  machine: SalesIntakeMachine;
  purposes: IntakePurposeRecord[];
  intakeAttachments: IntakeAttachmentRecord[];
  openQuestions: string[];
  previousVisits: PreviousVisitRecord[];
  emergencyContact: string;
};

export type MyAssignmentRecord = {
  visitId: number;
  visitNumber: string;
  visitStatus: VisitStatus;
  assignmentId: number;
  assignmentStatus: string;
  assignmentRole: string;
  customerName: string;
  siteName: string;
  siteAddress: string;
  subject: string;
  visitTypeName: string;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  contactName: string;
  contactPhone: string;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  reportDueAt: string | null;
  reportSlaState: ReportSlaState;
  reportStatus: string | null;
  skillMatchPercent: number;
  rowVersion: string;
  assignmentRowVersion: string;
};

export type CountByLabel = { label: string; value: number };

export type SalesVisitDashboard = {
  intakesCreated: number;
  pendingTechnicalReview: number;
  moreInformationRequired: number;
  waitingCustomerConfirmation: number;
  upcomingVisits: number;
  completedVisits: number;
  waitingReport: number;
  convertedToInquiry: number;
  convertedToEstimate: number;
  byStatus: CountByLabel[];
  attention: SalesIntakeSummary[];
};

export type EngineeringVisitDashboard = {
  awaitingAssignment: number;
  awaitingConfirmation: number;
  visitsToday: number;
  visitsThisWeek: number;
  scheduleConflicts: number;
  reportsOverdue: number;
  workloadByEngineer: CountByLabel[];
  skillDemand: CountByLabel[];
  attention: SiteVisitSummary[];
};

export type ManagementVisitDashboard = {
  totalIntakes: number;
  totalVisits: number;
  averageLeadTimeDays: number;
  completionRatePercent: number;
  reportSlaCompliancePercent: number;
  visitToEstimateConversionPercent: number;
  visitToProjectConversionPercent: number;
  cancelledRatePercent: number;
  rescheduledRatePercent: number;
  noShowRatePercent: number;
  byCustomer: CountByLabel[];
  bySalesOwner: CountByLabel[];
  byEngineer: CountByLabel[];
  byDepartment: CountByLabel[];
  byVisitType: CountByLabel[];
};

export type NotificationRecord = {
  id: number;
  kind: string;
  title: string;
  detail: string;
  entityType: string | null;
  entityId: number | null;
  isRead: boolean;
  createdAt: string;
  readAt: string | null;
  support?: { ticketNo: string; subject: string | null; event: string | null; status: string | null; actorName: string | null } | null;
};

/* ------------------------------ Intake calls ----------------------------- */

export const listSalesIntakes = (
  values: {
    page?: number;
    pageSize?: number;
    search?: string;
    status?: string;
    customerId?: number;
    salesOwnerId?: number;
    priority?: string;
    requestFrom?: string;
    requestTo?: string;
    mine?: boolean;
    includeArchived?: boolean;
    relatedInquiryId?: number;
  } = {},
) => apiRequest<PagedResult<SalesIntakeSummary>>(`/api/v1/sales-intakes/${queryString(values)}`);

export const loadSalesIntake = (id: number) => apiRequest<SalesIntakeDetail>(`/api/v1/sales-intakes/${id}`);

export const loadTechnicalReviewQueue = () => apiRequest<SalesIntakeSummary[]>("/api/v1/sales-intakes/review-queue");

export const loadSalesVisitDashboard = () => apiRequest<SalesVisitDashboard>("/api/v1/sales-intakes/dashboard");

export const createSalesIntake = (input: SaveSalesIntakeInput) =>
  apiRequest<{ id: number; number: string; readiness: ReadinessResult }>("/api/v1/sales-intakes/", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const saveSalesIntake = (id: number, input: SaveSalesIntakeInput) =>
  apiRequest<{ id: number; number: string; rowVersion: string; readiness: ReadinessResult }>(`/api/v1/sales-intakes/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export const changeIntakeStatus = (id: number, input: { status: string; reason?: string; rowVersion: string }) =>
  apiRequest<{ id: number; number: string; status: string; rowVersion: string; readiness: ReadinessResult }>(`/api/v1/sales-intakes/${id}/status`, { method: "POST", body: JSON.stringify(input) });

export type SubmitTechnicalReviewInput = {
  decision: string;
  comment?: string;
  visitScope?: string;
  engineerCount: number;
  estimatedDurationMinutes: number;
  requiredEquipment?: string;
  riskAssessment?: string;
  safetyConcern?: string;
  requiresManagerApproval: boolean;
  skillIds?: number[];
  rowVersion: string;
};

export const submitTechnicalReview = (id: number, input: SubmitTechnicalReviewInput) =>
  apiRequest<{ id: number; number: string; reviewId: number; status: string; rowVersion: string; readiness: ReadinessResult }>(`/api/v1/sales-intakes/${id}/review`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export async function uploadIntakeAttachment(id: number, input: { file: File; category: string; description?: string }) {
  const body = new FormData();
  body.set("file", input.file);
  body.set("category", input.category);
  if (input.description) body.set("description", input.description);
  const response = await authorizedFetch(`/api/v1/sales-intakes/${id}/attachments`, { method: "POST", body }, 120_000);
  return response.json() as Promise<IntakeAttachmentRecord>;
}

export const deleteIntakeAttachment = (id: number, attachmentId: number) =>
  apiRequest<{ id: number; attachmentId: number; readiness: ReadinessResult }>(`/api/v1/sales-intakes/${id}/attachments/${attachmentId}`, { method: "DELETE" });

export const downloadIntakeAttachment = (id: number, attachmentId: number) => downloadNamedFile(`/api/v1/sales-intakes/${id}/attachments/${attachmentId}/content`);

/* ---------------------------- Site visit calls --------------------------- */

export const listSiteVisits = (
  values: {
    page?: number;
    pageSize?: number;
    search?: string;
    status?: string;
    customerId?: number;
    engineerId?: number;
    visitTypeId?: number;
    from?: string;
    to?: string;
    unassigned?: boolean;
    reportOverdue?: boolean;
    includeArchived?: boolean;
  } = {},
) => apiRequest<PagedResult<SiteVisitSummary>>(`/api/v1/site-visits/${queryString(values)}`);

export const loadSiteVisit = (id: number) => apiRequest<SiteVisitDetail>(`/api/v1/site-visits/${id}`);

export const loadPreVisitBrief = (id: number) => apiRequest<PreVisitBriefRecord>(`/api/v1/site-visits/${id}/brief`);

export const loadEngineerCandidates = (id: number) => apiRequest<EngineerCandidateRecord[]>(`/api/v1/site-visits/${id}/candidates`);

export const loadVisitCalendar = (values: { from?: string; to?: string; engineerId?: number; department?: string } = {}) =>
  apiRequest<CalendarResult>(`/api/v1/site-visits/calendar${queryString(values)}`);

export const loadMyAssignments = (values: { includeClosed?: boolean } = {}) => apiRequest<MyAssignmentRecord[]>(`/api/v1/site-visits/my-assignments${queryString(values)}`);

export const loadEngineeringVisitDashboard = () => apiRequest<EngineeringVisitDashboard>("/api/v1/site-visits/dashboard/engineering");

export const loadManagementVisitDashboard = () => apiRequest<ManagementVisitDashboard>("/api/v1/site-visits/dashboard/management");

export type CreateSiteVisitInput = {
  intakeId: number;
  visitTypeId: number;
  checklistTemplateId?: number | null;
  proposedWindowId?: number | null;
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  timeZoneId?: string;
  travelMinutesBefore: number;
  travelMinutesAfter: number;
  meetingPoint?: string;
  requiredEquipment?: string;
  internalNote?: string;
  customerNote?: string;
  requiredEngineerCount: number;
};

export const createSiteVisit = (input: CreateSiteVisitInput) =>
  apiRequest<{ id: number; number: string; intakeId: number }>("/api/v1/site-visits/", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const changeVisitStatus = (id: number, input: { status: string; reason?: string; rowVersion: string }) =>
  apiRequest<{ id: number; number: string; status: string; rowVersion: string }>(`/api/v1/site-visits/${id}/status`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export type RescheduleVisitInput = {
  scheduledStart: string;
  scheduledEnd: string;
  timeZoneId?: string;
  travelMinutesBefore: number;
  travelMinutesAfter: number;
  meetingPoint?: string;
  reason: string;
  rowVersion: string;
};

export const rescheduleSiteVisit = (id: number, input: RescheduleVisitInput) =>
  apiRequest<{ id: number; number: string; rowVersion: string }>(`/api/v1/site-visits/${id}/schedule`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export const assignVisitEngineer = (
  id: number,
  input: {
    engineerId: number;
    assignmentRole: string;
    conflictOverride: boolean;
    overrideReason?: string;
    rowVersion: string;
  },
) =>
  apiRequest<{
    id: number;
    assignmentId: number;
    matchPercent: number;
    missingSkills: string[];
    conflicts: number;
    conflictDetail: string;
    rowVersion: string;
  }>(`/api/v1/site-visits/${id}/assignments`, { method: "POST", body: JSON.stringify(input) });

export const respondToAssignment = (
  id: number,
  assignmentId: number,
  input: {
    response: string;
    note?: string;
    proposedStart?: string | null;
    proposedEnd?: string | null;
    rowVersion: string;
  },
) =>
  apiRequest<{ id: number; assignmentId: number; status: string; rowVersion: string }>(`/api/v1/site-visits/${id}/assignments/${assignmentId}/response`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const withdrawAssignment = (id: number, assignmentId: number) => apiRequest<{ id: number; assignmentId: number }>(`/api/v1/site-visits/${id}/assignments/${assignmentId}`, { method: "DELETE" });

export const recordVisitConfirmation = (
  id: number,
  input: {
    party: string;
    outcome: string;
    channel: string;
    confirmedByName?: string;
    confirmedAt?: string | null;
    comment?: string;
    evidenceAttachmentId?: number | null;
    rowVersion: string;
  },
) => apiRequest<{ id: number; confirmationId: number; rowVersion: string }>(`/api/v1/site-visits/${id}/confirmations`, { method: "POST", body: JSON.stringify(input) });

export const checkInSiteVisit = (
  id: number,
  input: {
    actualAttendees?: string;
    customerAttendees?: string;
    locationConsentGiven: boolean;
    latitude?: number | null;
    longitude?: number | null;
    rowVersion: string;
  },
) => apiRequest<{ id: number; status: string; rowVersion: string }>(`/api/v1/site-visits/${id}/check-in`, { method: "POST", body: JSON.stringify(input) });

export const checkOutSiteVisit = (id: number, input: { executionNote?: string; rowVersion: string }) =>
  apiRequest<{ id: number; status: string; reportDueAt: string; reportNumber: string; rowVersion: string }>(`/api/v1/site-visits/${id}/check-out`, { method: "POST", body: JSON.stringify(input) });

export type SaveChecklistResponseInput = {
  checklistItemId: number;
  responseValue?: string | null;
  numericValue?: number | null;
  unit?: string;
  isNotApplicable: boolean;
  note?: string | null;
};

export const saveVisitChecklist = (id: number, answers: SaveChecklistResponseInput[]) =>
  apiRequest<{ id: number; saved: number }>(`/api/v1/site-visits/${id}/checklist`, {
    method: "PUT",
    body: JSON.stringify(answers),
  });

export const saveVisitFinding = (
  id: number,
  input: {
    kind: string;
    title: string;
    detail?: string;
    measurementValue?: number | null;
    measurementUnit?: string;
    severity: string;
    sortOrder: number;
  },
) =>
  apiRequest<{ id: number; findingId: number }>(`/api/v1/site-visits/${id}/findings`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const saveVisitActionItem = (
  id: number,
  input: {
    title: string;
    detail?: string;
    ownerId?: number | null;
    ownerName?: string;
    dueDate?: string | null;
    status: string;
  },
) =>
  apiRequest<{ id: number; actionItemId: number }>(`/api/v1/site-visits/${id}/action-items`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export async function uploadVisitAttachment(
  id: number,
  input: {
    file: File;
    category: string;
    description?: string;
    findingId?: number;
  },
) {
  const body = new FormData();
  body.set("file", input.file);
  body.set("category", input.category);
  if (input.description) body.set("description", input.description);
  if (input.findingId) body.set("findingId", String(input.findingId));
  const response = await authorizedFetch(`/api/v1/site-visits/${id}/attachments`, { method: "POST", body }, 180_000);
  return response.json() as Promise<VisitAttachmentRecord>;
}

export const downloadVisitAttachment = (id: number, attachmentId: number) => downloadNamedFile(`/api/v1/site-visits/${id}/attachments/${attachmentId}/content`);

export type SaveVisitReportInput = {
  visitSummary?: string;
  customerRequirement?: string;
  existingCondition?: string;
  findingsSummary?: string;
  measurementSummary?: string;
  rootCause?: string;
  recommendedSolution?: string;
  proposedScope?: string;
  assumption?: string;
  exclusion?: string;
  risk?: string;
  safetyConcern?: string;
  customerAdditionalRequest?: string;
  engineerConclusion?: string;
  salesFollowUp?: string;
  nextStep?: string;
  changeSummary?: string;
  rowVersion: string;
};

export const saveVisitReport = (id: number, input: SaveVisitReportInput) =>
  apiRequest<{ visitId: number; reportId: number; number: string; rowVersion: string }>(`/api/v1/site-visits/${id}/report`, { method: "PUT", body: JSON.stringify(input) });

export const submitVisitReport = (id: number, rowVersion: string) =>
  apiRequest<{ visitId: number; reportId: number; status: string; rowVersion: string }>(`/api/v1/site-visits/${id}/report/submit`, {
    method: "POST",
    body: JSON.stringify({ status: "Submitted", rowVersion }),
  });

export const reviewVisitReport = (id: number, input: { decision: string; comment?: string; rowVersion: string }) =>
  apiRequest<{ visitId: number; reportId: number; status: string; rowVersion: string }>(`/api/v1/site-visits/${id}/report/review`, { method: "POST", body: JSON.stringify(input) });

export const acknowledgeVisitReport = (
  id: number,
  input: {
    acknowledgedBy: string;
    acknowledgedAt?: string | null;
    signatureDataUrl?: string | null;
    rowVersion: string;
  },
) => apiRequest<{ visitId: number; reportId: number; status: string; rowVersion: string }>(`/api/v1/site-visits/${id}/report/acknowledge`, { method: "POST", body: JSON.stringify(input) });

export const closeSiteVisit = (id: number, input: { reason: string; rowVersion: string }) =>
  apiRequest<{ id: number; status: string; hasApprovedReport: boolean; rowVersion: string }>(`/api/v1/site-visits/${id}/close`, { method: "POST", body: JSON.stringify(input) });

export const createInquiryFromVisit = (
  id: number,
  input: {
    projectName: string;
    projectType: string;
    estimateOwnerId: number;
    dueDate: string;
    priority: string;
    projectProbability: number;
    customerInterestGrade: string;
    remark?: string;
  },
) => apiRequest<{ visitId: number; inquiryId: number; number: string }>(`/api/v1/site-visits/${id}/inquiry`, { method: "POST", body: JSON.stringify(input) });

export const createEstimateFromVisit = (id: number) =>
  apiRequest<{
    visitId: number;
    estimateId: number;
    number: string;
    inquiryId?: number;
    status?: string;
    created: boolean;
    message?: string;
  }>(`/api/v1/site-visits/${id}/estimate`, { method: "POST", body: JSON.stringify({}) });

/* --------------------------- Master data calls --------------------------- */

export const loadVisitMasterData = () => apiRequest<VisitMasterData>("/api/v1/visit-master/");

export const saveVisitType = (input: {
  code: string;
  nameEn: string;
  nameTh?: string;
  nameJa?: string;
  description?: string;
  defaultDurationMinutes: number;
  defaultEngineerCount: number;
  requiresManagerApproval: boolean;
  sortOrder: number;
  isActive: boolean;
}) =>
  apiRequest<{ id: number; code: string }>("/api/v1/visit-master/visit-types", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const saveVisitSkill = (input: { code: string; nameEn: string; nameTh?: string; nameJa?: string; discipline?: string; sortOrder: number; isActive: boolean }) =>
  apiRequest<{ id: number; code: string }>("/api/v1/visit-master/skills", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const saveChecklistTemplate = (input: {
  code: string;
  name: string;
  visitTypeId?: number | null;
  description?: string;
  isActive: boolean;
  items: { sortOrder: number; section: string; prompt: string; responseType: string; unit?: string; isRequired: boolean; guidance?: string }[];
}) =>
  apiRequest<{ id: number; code: string; items: number }>("/api/v1/visit-master/checklist-templates", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const saveSlaPolicy = (input: {
  code: string;
  name: string;
  visitTypeId?: number | null;
  reviewResponseDays: number;
  scheduleLeadDays: number;
  reportDueDays: number;
  reportWarningHours: number;
  isDefault: boolean;
  isActive: boolean;
}) =>
  apiRequest<{ id: number; code: string }>("/api/v1/visit-master/sla-policies", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const saveEngineerSkill = (input: { userId: number; skillId: number; proficiency: string; note?: string }) =>
  apiRequest<{ id: number }>("/api/v1/visit-master/engineer-skills", { method: "POST", body: JSON.stringify(input) });

export const deleteEngineerSkill = (id: number) => apiRequest<{ id: number }>(`/api/v1/visit-master/engineer-skills/${id}`, { method: "DELETE" });

export const saveEngineerAvailability = (input: { userId: number; kind: string; reason?: string; startsAt: string; endsAt: string }) =>
  apiRequest<{ id: number; conflictingVisits: string[] }>("/api/v1/visit-master/availability", {
    method: "POST",
    body: JSON.stringify(input),
  });

export const deleteEngineerAvailability = (id: number) => apiRequest<{ id: number }>(`/api/v1/visit-master/availability/${id}`, { method: "DELETE" });

/* ------------------------ Customer people (contacts) --------------------- */

export type SalesCustomerContact = {
  id: number;
  siteId: number;
  siteCode: string;
  siteName: string;
  name: string;
  titleTh: string;
  titleEn: string;
  titleJa: string;
  nameTh: string;
  nameEn: string;
  nameJa: string;
  email: string;
  phone: string;
  department: string;
  position: string;
  isPrimary: boolean;
  rowVersion: string;
};

export type SalesCustomerContactPage = {
  sites: { id: number; code: string; name: string }[];
  contacts: SalesCustomerContact[];
  primaryContact: {
    name: string;
    titleTh: string;
    titleEn: string;
    titleJa: string;
    nameTh: string;
    nameEn: string;
    nameJa: string;
    email: string;
    phone: string;
    department: string;
    position: string;
  } | null;
};

export type SalesCustomerContactInput = {
  name?: string;
  nameTh?: string;
  nameEn?: string;
  nameJa?: string;
  titleTh?: string;
  titleEn?: string;
  titleJa?: string;
  email?: string;
  phone?: string;
  department?: string;
  position?: string;
};

// The company page lists every person across every site; siteId is optional because the
// API falls back to the MAIN site it creates for a company that has no site yet.
export const listSalesCustomerContacts = (customerId: number) => apiRequest<SalesCustomerContactPage>(`/api/v1/sales/customers/${customerId}/contacts`);

export const createSalesCustomerContact = (customerId: number, input: SalesCustomerContactInput & { siteId?: number }) =>
  apiRequest<SalesCustomerContact>(`/api/v1/sales/customers/${customerId}/contacts`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const updateSalesCustomerContact = (customerId: number, contactId: number, input: SalesCustomerContactInput & { rowVersion: string; isPrimary?: boolean }) =>
  apiRequest<SalesCustomerContact>(`/api/v1/sales/customers/${customerId}/contacts/${contactId}`, {
    method: "PUT",
    body: JSON.stringify(input),
  });

export const removeSalesCustomerContact = (customerId: number, contactId: number, rowVersion: string) =>
  apiRequest<{ id: number; removed: boolean }>(`/api/v1/sales/customers/${customerId}/contacts/${contactId}${queryString({ rowVersion })}`, { method: "DELETE" });

/* ---------------------------- Notification feed -------------------------- */

export const listNotifications = (values: { unreadOnly?: boolean; limit?: number } = {}) => apiRequest<NotificationRecord[]>(`/api/v1/me/notifications/${queryString(values)}`);

export const markNotificationsRead = (input: { ids?: number[]; all?: boolean }) =>
  apiRequest<{ updated: number }>("/api/v1/me/notifications/read", {
    method: "POST",
    body: JSON.stringify({ ids: input.ids ?? [], all: input.all ?? false }),
  });

/* Download Center: department software and files published from the NAS share. */
export type DownloadCenterFile = {
  downloadCount: number;
  downloaderCount: number;
  name: string;
  title: string;
  description: string;
  version: string;
  recommended: boolean;
  sizeBytes: number;
  modifiedAt: string;
};
export type DownloadCenterCategory = { folder: string; title: string; description: string; order: number; files: DownloadCenterFile[] };

export const getDownloadCenter = () => apiRequest<{ categories: DownloadCenterCategory[] }>("/api/v1/download-center");

/**
 * Installers are tens of MB and may come over VPN. With TMT ID the session is a cookie, so the
 * browser downloads the file itself: it streams straight to disk with the browser's own progress
 * bar and can resume. A HEAD request first turns an expired session or a removed file into an
 * error message instead of a page of JSON. Bearer-token modes cannot put the token on a link and
 * keep the in-memory download.
 */
export async function downloadCenterFile(category: string, file: string): Promise<void> {
  const path = `/api/v1/download-center/content?${new URLSearchParams({ category, file })}`;
  if (IS_TMT_ID_MODE) {
    await authorizedFetch(path, { method: "HEAD", headers: { Accept: "application/octet-stream" } });
    clickDownload(`${API_BASE_URL}${path}`, file);
    return;
  }
  const response = await authorizedFetch(path, { headers: { Accept: "application/octet-stream" } }, 15 * 60_000);
  const url = URL.createObjectURL(await response.blob());
  clickDownload(url, file);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export type SkillHubSkill = {
  slug: string;
  title: string;
  description: string;
  category: string;
  targets: ("claude" | "codex")[];
  files: string[];
};
export const getSkillHub = () => apiRequest<{ skills: SkillHubSkill[] }>("/api/v1/skill-hub");
export const getSkillHubSkill = (slug: string) => apiRequest<{ slug: string; skillMd: string }>(`/api/v1/skill-hub/${encodeURIComponent(slug)}`);

export async function downloadSkillInstaller(slug: string, target: "claude" | "codex"): Promise<void> {
  const path = `/api/v1/skill-hub/${encodeURIComponent(slug)}/install?${new URLSearchParams({ target })}`;
  const file = `install-${slug}-${target}.cmd`;
  if (IS_TMT_ID_MODE) {
    await authorizedFetch(path, { method: "HEAD", headers: { Accept: "application/octet-stream" } });
    clickDownload(`${API_BASE_URL}${path}`, file);
    return;
  }
  const response = await authorizedFetch(path, { headers: { Accept: "application/octet-stream" } });
  const url = URL.createObjectURL(await response.blob());
  clickDownload(url, file);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function clickDownload(href: string, file: string) {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = file;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

/* Source repositories: each project's source code tree, kept on the NAS and browsed like GitHub. */
export type RepositoryActor = { id: number; name: string };
export type SourceRepository = {
  name: string;
  description: string;
  project: { id: number; projectNo: string; name: string; status: string } | null;
  /** null for TMTHub repositories, which report size only. */
  fileCount: number | null;
  sizeBytes: number;
  createdAt: string;
  createdBy: RepositoryActor;
  updatedAt: string;
  updatedBy: RepositoryActor;
  /** TMTHub repositories only: a real git remote. */
  defaultBranch?: string;
  webUrl?: string;
  cloneUrl?: string;
  empty?: boolean;
};
/** Set when the Download Center's repositories are TMTHub (git) repositories. */
export type RepositoryHub = { url: string; org: string; orgUrl: string };
export type RepositoryHistoryEntry = {
  at: string;
  by: RepositoryActor;
  action: "create" | "upload" | "delete" | "update" | "commit";
  message: string;
  path: string;
  files: number;
  sha?: string;
  url?: string;
};
export type SourceRepositoryDetail = SourceRepository & { history: RepositoryHistoryEntry[]; canManage: boolean; hub?: RepositoryHub | null; uploadMaxBytes?: number };
export type RepositoryTreeEntry = { name: string; path: string; type: "dir" | "file"; sizeBytes: number; modifiedAt: string };
export type RepositoryTree = { path: string; entries: RepositoryTreeEntry[]; readme: { name: string; path: string; content: string } | null };
export type RepositoryBlob = {
  path: string;
  name: string;
  sizeBytes: number;
  modifiedAt: string;
  content: string | null;
  reason: "binary" | "too_large" | null;
};

const repositoryBase = (name: string) => `/api/v1/download-center/repositories/${encodeURIComponent(name)}`;

export const listSourceRepositories = () => apiRequest<{ items: SourceRepository[]; hub: RepositoryHub | null; uploadMaxBytes?: number }>("/api/v1/download-center/repositories");
export const createSourceRepository = (input: { name: string; projectId: number; description: string }) =>
  apiRequest<SourceRepository>("/api/v1/download-center/repositories", { method: "POST", body: JSON.stringify(input) });
export const updateSourceRepository = (name: string, input: { description?: string; projectId?: number }) =>
  apiRequest<SourceRepository>(repositoryBase(name), { method: "PATCH", body: JSON.stringify(input) });
export const deleteSourceRepository = (name: string) => apiRequest<void>(repositoryBase(name), { method: "DELETE" });
export const getSourceRepository = (name: string) => apiRequest<SourceRepositoryDetail>(repositoryBase(name));
export const getRepositoryTree = (name: string, path: string) => apiRequest<RepositoryTree>(`${repositoryBase(name)}/tree?${new URLSearchParams({ path })}`);
export const getRepositoryBlob = (name: string, path: string) => apiRequest<RepositoryBlob>(`${repositoryBase(name)}/blob?${new URLSearchParams({ path })}`);
export const deleteRepositoryPath = (name: string, path: string, message: string) =>
  apiRequest<{ removed: number; fileCount: number | null; sizeBytes: number | null }>(`${repositoryBase(name)}/files?${new URLSearchParams({ path, message })}`, { method: "DELETE" });

export async function uploadRepositoryFile(name: string, file: File, options: { path: string; message: string; extract: boolean; replace: boolean; stripRoot: boolean }) {
  const body = new FormData();
  body.set("path", options.path);
  body.set("message", options.message);
  body.set("extract", String(options.extract));
  body.set("replace", String(options.replace));
  body.set("stripRoot", String(options.stripRoot));
  body.set("file", file);
  return (await authorizedFetch(`${repositoryBase(name)}/upload`, { method: "POST", body }, 15 * 60_000)).json() as Promise<{
    written: number;
    skipped: number;
    commits?: number;
    fileCount: number | null;
    sizeBytes: number | null;
  }>;
}

/** Same delivery as downloadCenterFile: a cookie session lets the browser stream it to disk. */
async function downloadFromApi(path: string, file: string): Promise<void> {
  if (IS_TMT_ID_MODE) {
    await authorizedFetch(path, { method: "HEAD", headers: { Accept: "application/octet-stream" } });
    clickDownload(`${API_BASE_URL}${path}`, file);
    return;
  }
  const response = await authorizedFetch(path, { headers: { Accept: "application/octet-stream" } }, 15 * 60_000);
  const url = URL.createObjectURL(await response.blob());
  clickDownload(url, file);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export const downloadRepositoryFile = (name: string, path: string) => downloadFromApi(`${repositoryBase(name)}/raw?${new URLSearchParams({ path })}`, path.split("/").at(-1) ?? "file");
export const downloadRepositoryArchive = (name: string, path = "") =>
  downloadFromApi(`${repositoryBase(name)}/archive?${new URLSearchParams({ path })}`, `${[name, ...path.split("/").filter(Boolean)].join("-")}.zip`);
/** Bytes for an inline image preview; the API always sends octet-stream, the page sets the type. */
export async function fetchRepositoryFileBlob(name: string, path: string, type: string): Promise<Blob> {
  const response = await authorizedFetch(`${repositoryBase(name)}/raw?${new URLSearchParams({ path })}`, { headers: { Accept: "application/octet-stream" } }, 120_000);
  return new Blob([await response.arrayBuffer()], { type });
}

/* Installed base: customer equipment and software, linked to projects, Site Monitor and TMTHub. */
export type AssetCategory = "Gateway" | "PLC" | "HMI" | "IPC" | "Server" | "Network" | "Sensor" | "Meter" | "Camera" | "Software" | "Other";
export type AssetStatus = "Active" | "Spare" | "Faulty" | "Replaced" | "Retired";
export type AssetWarranty = "none" | "expired" | "expiring" | "covered";
export type InstalledAsset = {
  id: number;
  assetNo: string;
  customer: { id: number; code: string; name: string };
  customerSite: { id: number; name: string } | null;
  cabinet: { id: number; name: string } | null;
  project: { id: number; projectNo: string; name: string } | null;
  monitorSite: { id: number; name: string } | null;
  monitorProgram: { id: number; name: string; isRunning: boolean; agentOnline: boolean } | null;
  category: AssetCategory;
  name: string;
  manufacturer: string;
  model: string;
  serialNo: string;
  locationDetail: string;
  ipAddress: string;
  firmwareVersion: string;
  repository: string;
  installedOn: string | null;
  warrantyUntil: string | null;
  warranty: AssetWarranty;
  status: AssetStatus;
  replacedBy: { id: number; assetNo: string } | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
  rowVersion: string;
};
export type AssetEvent = { id: number; kind: string; summary: string; details: unknown; occurredAt: string; actor: string | null };
export type InstalledAssetDetail = InstalledAsset & { canManage: boolean; events: AssetEvent[] };
export type AssetInput = {
  customerId: number;
  customerSiteId: number | null;
  cabinetId: number | null;
  projectId: number | null;
  monitorSiteId: number | null;
  monitorProgramId: number | null;
  category: AssetCategory;
  name: string;
  manufacturer: string;
  model: string;
  serialNo: string;
  locationDetail: string;
  ipAddress: string;
  firmwareVersion: string;
  repository: string;
  installedOn: string | null;
  warrantyUntil: string | null;
  status: AssetStatus;
  replacedById: number | null;
  notes: string;
};
export type AssetOptions = {
  categories: AssetCategory[];
  statuses: AssetStatus[];
  customers: Array<{ id: number; code: string; name: string }>;
  customerSites: Array<{ id: number; customerId: number; code: string; name: string }>;
  monitorSites: Array<{ id: number; name: string }>;
  monitorPrograms: Array<{ id: number; siteId: number; name: string; agentName: string }>;
  cabinets: AssetCabinet[];
};
/** A customer's cabinet (control panel, MDB, rack) that equipment is mounted in. */
export type AssetCabinet = {
  id: number;
  customerId: number;
  customerSite: { id: number; name: string } | null;
  name: string;
  locationDetail: string;
  notes: string;
  assetCount: number;
  rowVersion: string;
};
export type AssetCabinetInput = { customerId: number; customerSiteId: number | null; name: string; locationDetail: string; notes: string };
export type AssetQuery = {
  page?: number;
  pageSize?: number;
  search?: string;
  customerId?: number;
  customerSiteId?: number;
  projectId?: number;
  monitorSiteId?: number;
  monitorProgramId?: number;
  category?: string;
  status?: string;
  warranty?: string;
  cabinetId?: number;
  sort?: "location" | "updated";
};

export const listAssets = (values: AssetQuery) =>
  apiRequest<PagedResult<InstalledAsset> & { facets: { status: Record<string, number>; category: Record<string, number> } }>(`/api/v1/assets${queryString(values)}`);
export const getAssetOptions = (customerId?: number) => apiRequest<AssetOptions>(`/api/v1/assets/options${queryString({ customerId })}`);
export const getAsset = (id: number) => apiRequest<InstalledAssetDetail>(`/api/v1/assets/${id}`);
export const createAsset = (input: AssetInput) => apiRequest<InstalledAsset>("/api/v1/assets", { method: "POST", body: JSON.stringify(input) });
export const updateAsset = (id: number, input: AssetInput & { rowVersion: string }) => apiRequest<InstalledAsset>(`/api/v1/assets/${id}`, { method: "PUT", body: JSON.stringify(input) });
export const addAssetEvent = (id: number, kind: "Note" | "Serviced", summary: string) =>
  apiRequest<{ ok: true }>(`/api/v1/assets/${id}/events`, { method: "POST", body: JSON.stringify({ kind, summary }) });
export const deleteAsset = (id: number) => apiRequest<void>(`/api/v1/assets/${id}`, { method: "DELETE" });
export const createAssetCabinet = (input: AssetCabinetInput) => apiRequest<AssetCabinet>("/api/v1/assets/cabinets", { method: "POST", body: JSON.stringify(input) });
export const updateAssetCabinet = (id: number, input: AssetCabinetInput & { rowVersion: string }) =>
  apiRequest<AssetCabinet>(`/api/v1/assets/cabinets/${id}`, { method: "PUT", body: JSON.stringify(input) });
export const deleteAssetCabinet = (id: number) => apiRequest<void>(`/api/v1/assets/cabinets/${id}`, { method: "DELETE" });

/* Site credentials vault: secrets are encrypted on the server and revealed one at a time, logged. */
export type CredentialKind = "Login" | "WiFi" | "VPN" | "Database" | "API" | "License" | "Other";
export type SiteCredential = {
  id: number;
  customer: { id: number; name: string };
  customerSite: { id: number; name: string } | null;
  asset: { id: number; assetNo: string; name: string } | null;
  project: { id: number; projectNo: string } | null;
  kind: CredentialKind;
  label: string;
  username: string;
  host: string;
  notes: string;
  updatedAt: string | null;
  updatedBy: string;
  secretChangedAt: string | null;
  lastRevealedAt: string | null;
  lastRevealedBy: string | null;
  canReveal: boolean;
  rowVersion: string;
};
export type SiteCredentialInput = {
  customerId: number;
  customerSiteId: number | null;
  assetId: number | null;
  projectId: number | null;
  kind: CredentialKind;
  label: string;
  username: string;
  host: string;
  notes: string;
  /** Only when adding, or when the secret changes. */
  secret?: string;
};
export const listCredentials = (filter: { customerId?: number; customerSiteId?: number; assetId?: number; includeSiteWide?: boolean; search?: string }) =>
  apiRequest<{ items: SiteCredential[]; canManage: boolean; canReveal: boolean; vaultReady: boolean; kinds: CredentialKind[] }>(
    `/api/v1/credentials${queryString({ ...filter, includeSiteWide: filter.includeSiteWide ? "true" : undefined })}`,
  );
export const createCredential = (input: SiteCredentialInput) => apiRequest<SiteCredential>("/api/v1/credentials", { method: "POST", body: JSON.stringify(input) });
export const updateCredential = (id: number, input: SiteCredentialInput & { rowVersion: string }) =>
  apiRequest<SiteCredential>(`/api/v1/credentials/${id}`, { method: "PUT", body: JSON.stringify(input) });
export const revealCredential = (id: number) => apiRequest<{ secret: string }>(`/api/v1/credentials/${id}/reveal`, { method: "POST", body: "{}" });
export const deleteCredential = (id: number) => apiRequest<void>(`/api/v1/credentials/${id}`, { method: "DELETE" });
export const getCredentialAccess = (id: number) => apiRequest<{ items: Array<{ action: string; at: string; user: string; ip: string | null }> }>(`/api/v1/credentials/${id}/access`);

/* Site Monitor: TMT Control Panel agents on customer machines report programs, resources and logs. */
export type MonitorContact = { priority: number; userId: number; name: string; email: string };
export type MonitorSite = {
  id: number;
  name: string;
  location: string;
  description: string;
  escalationMinutes: number;
  offlineMinutes: number;
  isActive: boolean;
  rowVersion: string;
  agentCount: number;
  agentsOnline: number;
  programCount: number;
  programsRunning: number;
  openIncidents: number;
  lastSeenAt: string | null;
  contacts: MonitorContact[];
  /** Position for the Command Center map, in decimal degrees; null until someone sets it. */
  latitude: number | null;
  longitude: number | null;
};
/** TMTDesk on a monitored machine, as TMT Control Panel 2.3+ reports it. */
export type MonitorTmtdesk = {
  running: boolean;
  version: string;
  mode: string;
  rendezvous: string;
  helperRunning: boolean;
  activeSessions: number;
  captureMethod: string;
  /** "ok" when healthy. */
  health: string;
  lastFrameAt: string | null;
  updatedAt: string | null;
  reportedAt: string | null;
  unhealthySince: string | null;
};
export type MonitorAgent = {
  id: number;
  name: string;
  keyHint: string;
  machineName: string | null;
  agentVersion: string | null;
  allowsControl: boolean;
  isOnline: boolean;
  lastSeenAt: string | null;
  statusChangedAt: string | null;
  createdAt: string | null;
  /** 9-digit TMTDesk ID for the Remote button, or null when not set. */
  tmtdeskId: string | null;
  /** True when a person set the ID by hand; otherwise the machine's own report fills it. */
  tmtdeskIdManual: boolean;
  /** Null when the machine never reported TMTDesk, or it is not installed. */
  tmtdesk: MonitorTmtdesk | null;
  host: {
    cpuPercent: number | null;
    memoryUsedBytes: number | null;
    memoryTotalBytes: number | null;
    diskFreeBytes: number | null;
    diskTotalBytes: number | null;
    uptimeSeconds: number | null;
  };
};
export type MonitorVerb = "Start" | "Stop" | "Restart";
export type MonitorProgram = {
  id: number;
  agentId: number;
  key: string;
  name: string;
  group: string;
  runAsAdmin: boolean;
  isRunning: boolean;
  cpuPercent: number | null;
  memoryBytes: number | null;
  uptimeSeconds: number | null;
  processCount: number;
  statusChangedAt: string | null;
  reportedAt: string | null;
  pendingCommand: { id: number; verb: MonitorVerb | "Update"; status: string } | null;
  /** File version of the executable, as TMT Control Panel 2.1+ reports it. */
  version: string;
  /** TMTHub repository the program is built from; enables release updates. */
  repository: string;
};
export type MonitorIncidentKind = "ProgramStopped" | "AgentOffline" | "TMTDeskUnhealthy";
export type MonitorIncident = {
  id: number;
  kind: MonitorIncidentKind;
  agentId: number;
  agentName: string;
  programId: number | null;
  programName: string | null;
  openedAt: string;
  resolvedAt: string | null;
  acknowledgedAt: string | null;
  acknowledgedBy: string | null;
  notifiedLevel: number;
};
export type MonitorCommand = {
  id: number;
  programId: number | null;
  /** The program, or for a RunScript the script job's title. */
  programName: string;
  scriptJobId: number | null;
  verb: MonitorVerb | "Update" | "RunScript";
  status: "Pending" | "Delivered" | "Succeeded" | "Failed" | "Expired";
  requestedBy: string;
  requestedAt: string;
  completedAt: string | null;
  resultMessage: string | null;
};
export type MonitorLog = { id: number; agentId: number; agentName: string; level: "Info" | "Warning" | "Error"; message: string; loggedAt: string };
export type MonitorSiteDetail = {
  /** Public origin customer machines report to (Cloudflare Tunnel); null when only the private address exists. */
  agentServerUrl: string | null;
  site: MonitorSite;
  agents: MonitorAgent[];
  programs: MonitorProgram[];
  incidents: MonitorIncident[];
  commands: MonitorCommand[];
};
export type MonitorSiteInput = {
  name: string;
  location: string;
  description: string;
  escalationMinutes: number;
  offlineMinutes: number;
  isActive: boolean;
  contacts: { priority: number; userId: number }[];
  latitude: number | null;
  longitude: number | null;
  rowVersion?: string;
};

export const getMonitorSites = () => apiRequest<{ sites: MonitorSite[]; heartbeatSeconds: number; agentServerUrl: string | null }>("/api/v1/monitor/sites");
export const getMonitorSite = (siteId: number) => apiRequest<MonitorSiteDetail>(`/api/v1/monitor/sites/${siteId}`);
export const getMonitorLogs = (siteId: number, filter: { level?: string; agentId?: number; q?: string; beforeId?: number; limit?: number }) => {
  const query = new URLSearchParams();
  if (filter.level) query.set("level", filter.level);
  if (filter.agentId) query.set("agentId", String(filter.agentId));
  if (filter.q) query.set("q", filter.q);
  if (filter.beforeId) query.set("beforeId", String(filter.beforeId));
  query.set("limit", String(filter.limit ?? 200));
  return apiRequest<{ logs: MonitorLog[] }>(`/api/v1/monitor/sites/${siteId}/logs?${query}`);
};
export const sendMonitorCommand = (programId: number, verb: MonitorVerb) =>
  apiRequest<{ command: MonitorCommand }>(`/api/v1/monitor/programs/${programId}/commands`, { method: "POST", body: JSON.stringify({ verb }) });
export const getMonitorCommand = (commandId: number) => apiRequest<{ command: MonitorCommand }>(`/api/v1/monitor/commands/${commandId}`);

/* Release deployments: a TMTHub release installed on a monitored program, requested by one person and approved by another. */
export type MonitorDeploymentStatus = "PendingApproval" | "Approved" | "Delivered" | "Succeeded" | "Failed" | "RolledBack" | "Rejected" | "Cancelled" | "Expired";
export type MonitorDeployment = {
  id: number;
  program: { id: number; name: string };
  agent: { id: number; name: string };
  site: { id: number; name: string };
  repository: string;
  releaseTag: string;
  releaseName: string;
  assetName: string;
  assetSize: number;
  sha256: string;
  status: MonitorDeploymentStatus;
  note: string;
  requestedBy: string;
  requestedAt: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string;
  previousVersion: string | null;
  newVersion: string | null;
  resultMessage: string | null;
  completedAt: string | null;
  canDecide: boolean;
  canCancel: boolean;
  isOwn: boolean;
};
export type MonitorRelease = {
  id: number;
  tag: string;
  name: string;
  prerelease: boolean;
  publishedAt: string;
  url: string;
  notes: string;
  assets: Array<{ id: number; name: string; size: number; deployable: boolean }>;
};

export const listMonitorDeployments = (filter: { siteId?: number; programId?: number; status?: MonitorDeploymentStatus }) =>
  apiRequest<{ items: MonitorDeployment[]; canRequest: boolean; canApprove: boolean }>(`/api/v1/monitor/deployments${queryString(filter)}`);
export const getMonitorProgramReleases = (programId: number) =>
  apiRequest<{ repository: string; currentVersion: string; releases: MonitorRelease[] }>(`/api/v1/monitor/programs/${programId}/releases`);
export const setMonitorProgramRepository = (programId: number, repository: string) =>
  apiRequest<{ repository: string }>(`/api/v1/monitor/programs/${programId}/repository`, { method: "PUT", body: JSON.stringify({ repository }) });
export const requestMonitorDeployment = (programId: number, input: { releaseId: number; assetName: string; note: string }) =>
  apiRequest<MonitorDeployment>(`/api/v1/monitor/programs/${programId}/deployments`, { method: "POST", body: JSON.stringify(input) }, 30 * 60_000);
export const decideMonitorDeployment = (deploymentId: number, decision: "approve" | "reject" | "cancel", note = "") =>
  apiRequest<{ ok: true }>(`/api/v1/monitor/deployments/${deploymentId}/${decision}`, { method: "POST", body: JSON.stringify({ note }) });
export const acknowledgeMonitorIncident = (incidentId: number) => apiRequest<{ ok: boolean }>(`/api/v1/monitor/incidents/${incidentId}/acknowledge`, { method: "POST", body: "{}" });
export const createMonitorSite = (input: MonitorSiteInput) => apiRequest<{ id: number }>("/api/v1/monitor/sites", { method: "POST", body: JSON.stringify(input) });
export const updateMonitorSite = (siteId: number, input: MonitorSiteInput) => apiRequest<{ ok: boolean }>(`/api/v1/monitor/sites/${siteId}`, { method: "PUT", body: JSON.stringify(input) });
export const createMonitorAgent = (siteId: number, name: string) =>
  apiRequest<{ agent: { id: number; name: string; keyHint: string }; key: string }>(`/api/v1/monitor/sites/${siteId}/agents`, { method: "POST", body: JSON.stringify({ name }) });
export const rotateMonitorAgentKey = (agentId: number) => apiRequest<{ key: string; keyHint: string }>(`/api/v1/monitor/agents/${agentId}/rotate-key`, { method: "POST", body: "{}" });
export const setMonitorAgentTmtdeskId = (agentId: number, tmtdeskId: string) =>
  apiRequest<{ tmtdeskId: string | null }>(`/api/v1/monitor/agents/${agentId}/tmtdesk`, { method: "PUT", body: JSON.stringify({ tmtdeskId }) });
export const revokeMonitorAgent = (agentId: number) => apiRequest<{ ok: boolean }>(`/api/v1/monitor/agents/${agentId}/revoke`, { method: "POST", body: "{}" });

/* Fleet and Command Center: every machine of every site at once (migration 133). */
export type FleetAgent = Omit<MonitorAgent, "keyHint"> & {
  site: { id: number; name: string; isActive: boolean };
  openIncidents: number;
  programCount: number;
  programsRunning: number;
};
export type FleetSite = Omit<MonitorSite, "contacts">;
export type FleetData = { generatedAt: string; heartbeatSeconds: number; sites: FleetSite[]; agents: FleetAgent[] };
export const getMonitorFleet = () => apiRequest<FleetData>("/api/v1/monitor/fleet");

export type CommandCenterIncident = {
  id: number;
  kind: MonitorIncidentKind;
  title: string;
  siteId: number;
  siteName: string;
  agentId: number;
  agentName: string;
  programName: string | null;
  openedAt: string;
  resolvedAt: string | null;
  acknowledgedAt: string | null;
  notifiedLevel: number;
};
export type CommandCenterCommand = {
  id: number;
  verb: MonitorVerb | "Update" | "RunScript";
  status: MonitorCommand["status"];
  requestedAt: string;
  completedAt: string | null;
  resultMessage: string | null;
  requestedBy: string;
  agentName: string;
  siteName: string;
  subject: string;
};
export type MonitorSample = { t: string; cpu: number | null; mem: number | null; disk: number | null };
export type CommandCenterData = {
  generatedAt: string;
  incidents: CommandCenterIncident[];
  commands: CommandCenterCommand[];
  jobs: MonitorScriptJob[];
  /** Last hour of per-minute samples, by machine id. */
  samples: Record<string, MonitorSample[]>;
};
export const getMonitorCommandCenter = () => apiRequest<CommandCenterData>("/api/v1/monitor/command-center");

/* Script jobs: one person writes a script for chosen machines, another approves it, then each machine runs it. */
export type MonitorScriptShell = "powershell" | "cmd";
export type MonitorScriptJobStatus = "PendingApproval" | "Running" | "Completed" | "Rejected" | "Cancelled";
export type MonitorScriptJob = {
  id: number;
  jobKey: string;
  title: string;
  shell: MonitorScriptShell;
  timeoutSeconds: number;
  note: string;
  status: MonitorScriptJobStatus;
  requestedBy: string;
  requestedAt: string;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionNote: string;
  completedAt: string | null;
  scriptBytes: number;
  counts: { targets: number; waiting: number; running: number; succeeded: number; failed: number; rejected: number; skipped: number };
  canDecide: boolean;
  canCancel: boolean;
  isOwn: boolean;
};
export type MonitorScriptTargetStatus = "Waiting" | "Pending" | "Delivered" | "Succeeded" | "Failed" | "Rejected" | "Skipped" | "Expired" | "Cancelled";
export type MonitorScriptTarget = {
  id: number;
  agentId: number;
  agentName: string;
  machineName: string | null;
  siteId: number;
  siteName: string;
  status: MonitorScriptTargetStatus;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  stdoutTruncated: boolean;
  stderrTruncated: boolean;
  durationMs: number | null;
  resultMessage: string | null;
  completedAt: string | null;
};
export type MonitorScriptJobInput = { title: string; shell: MonitorScriptShell; script: string; timeoutSeconds: number; note: string; agentIds: number[] };
export const listMonitorScriptJobs = () => apiRequest<{ items: MonitorScriptJob[]; canRequest: boolean; canApprove: boolean }>("/api/v1/monitor/script-jobs");
export const getMonitorScriptJob = (jobId: number) => apiRequest<{ job: MonitorScriptJob; script: string; targets: MonitorScriptTarget[] }>(`/api/v1/monitor/script-jobs/${jobId}`);
export const requestMonitorScriptJob = (input: MonitorScriptJobInput) => apiRequest<MonitorScriptJob>("/api/v1/monitor/script-jobs", { method: "POST", body: JSON.stringify(input) });
export const decideMonitorScriptJob = (jobId: number, decision: "approve" | "reject" | "cancel", note = "") =>
  apiRequest<{ ok: true; queued?: number }>(`/api/v1/monitor/script-jobs/${jobId}/${decision}`, { method: "POST", body: JSON.stringify({ note }) });

/* Alert channels: a site's incidents also go to LINE and Microsoft Teams. Tokens and URLs never come back. */
export type MonitorAlertChannelName = "Line" | "Teams";
export type MonitorAlertChannel = {
  channel: MonitorAlertChannelName;
  configured: boolean;
  enabled: boolean;
  target: string;
  secretHint: string;
  lastSentAt: string | null;
  lastError: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
};
export const getMonitorAlertChannels = (siteId: number) => apiRequest<{ vaultConfigured: boolean; channels: MonitorAlertChannel[] }>(`/api/v1/monitor/sites/${siteId}/alert-channels`);
export const saveMonitorAlertChannel = (siteId: number, channel: MonitorAlertChannelName, input: { enabled: boolean; target?: string; secret?: string; remove?: boolean }) =>
  apiRequest<{ ok: true }>(`/api/v1/monitor/sites/${siteId}/alert-channels/${channel}`, { method: "PUT", body: JSON.stringify(input) });
export const testMonitorAlertChannel = (siteId: number, channel: MonitorAlertChannelName) =>
  apiRequest<{ ok: true }>(`/api/v1/monitor/sites/${siteId}/alert-channels/${channel}/test`, { method: "POST", body: "{}" });

/**
 * Content-Disposition carries the real file name, which may be Thai. The
 * RFC 5987 form is preferred and the quoted form is the fallback, the same
 * order the inquiry download uses.
 */
export async function downloadNamedFile(path: string) {
  const response = await authorizedFetch(path, { headers: { Accept: "application/octet-stream" } }, 180_000);
  const disposition = response.headers.get("Content-Disposition") ?? "";
  const encodedName = disposition.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  const quotedName = disposition.match(/filename="([^"]+)"/i)?.[1];
  let fileName = quotedName;
  if (encodedName) {
    try {
      fileName = decodeURIComponent(encodedName);
    } catch {
      fileName = encodedName;
    }
  }
  return { blob: await response.blob(), fileName };
}

// ---------------------------------------------------------------------------
// Document signing (DSN-TC-005)
//
// Signing is not approving. The estimate and PR approval endpoints record a
// decision about a record; these record a mark placed on one exact file,
// identified by its SHA-256.
// ---------------------------------------------------------------------------

export type SignDocumentClass = "DRAWING" | "SPEC" | "MANUAL" | "MAT_APPROVE" | "QUOTATION" | "PR_PO" | "UAT_ACCEPT" | "SERVICE_RPT";

export type SignableDocumentSummary = {
  scheduleTaskId: number | null;
  id: number;
  documentNo: string;
  documentClass: SignDocumentClass;
  title: string;
  projectId: number | null;
  projectNumber: string | null;
  projectName: string | null;
  estimateId: number | null;
  estimateNumber: string | null;
  documentLocale: string;
  amount: number | null;
  ownerId: number;
  ownerName: string;
  signingState: string;
  currentRevisionLabel: string | null;
  currentSha256: string | null;
  liveRequestId: number | null;
  signedStepCount: number;
  totalStepCount: number;
  dueDate: string | null;
  updatedAt: string;
  rowVersion: string;
};

export type SignTask = {
  stepId: number;
  stepNo: number;
  totalSteps: number;
  blockCode: string;
  requiredMark: string;
  stampCode: string | null;
  holdsStampAuthority: boolean;
  stampAuthorityValidTo: string | null;
  requestId: number;
  documentId: number;
  documentNo: string;
  documentClass: SignDocumentClass;
  title: string;
  projectNumber: string | null;
  projectName: string | null;
  amount: number | null;
  revisionLabel: string;
  initiatorId: number;
  initiatorName: string;
  requestedAt: string;
  dueDate: string | null;
  assignedByRole: boolean;
  rowVersion: string;
};

export type SignInbox = {
  waitingMe: SignTask[];
  returnedToMe: SignableDocumentSummary[];
  initiatedByMe: SignableDocumentSummary[];
  signedLast30Days: number;
  hasSpecimen: boolean;
};

export type DocumentFileRevision = {
  id: number;
  revisionLabel: string;
  source: string;
  projectDocumentId: number | null;
  projectId: number | null;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  pageCount: number | null;
  renderedFromEntity: string | null;
  renderedFromId: number | null;
  frozenAt: string;
  frozenByName: string;
  requestId: number | null;
  requestState: string | null;
};

export type SignMarkDetail = {
  id: number;
  kind: string;
  stampCode: string | null;
  stampAuthorityId: number | null;
  anchorCode: string | null;
  pageNo: number | null;
  posX: number | null;
  posY: number | null;
  textValue: string | null;
  scanDocumentId: number | null;
  renderedAt: string;
};

export type SignStepDetail = {
  id: number;
  stepNo: number;
  blockCode: string;
  requiredMark: string;
  stampCode: string | null;
  assigneeUserId: number | null;
  assigneeName: string | null;
  assigneeRole: string | null;
  delegatedFromName: string | null;
  isOptional: boolean;
  parallelGroup: number | null;
  anchorCode: string;
  dueDate: string | null;
  state: string;
  decision: string | null;
  reason: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  marks: SignMarkDetail[];
  rowVersion: string;
};

export type SignEventDetail = {
  seq: number;
  action: string;
  actorName: string | null;
  stepNo: number | null;
  detail: string | null;
  ip: string | null;
  authEvidence: string | null;
  authAt: string | null;
  payloadHash: string;
  prevHash: string | null;
  hash: string;
  occurredAt: string;
};

export type SignedOutputSummary = {
  id: number;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  verifyCode: string;
  pageCount: number | null;
  producedAt: string;
};

export type SignRequestDetail = {
  id: number;
  documentFileId: number;
  revisionLabel: string;
  templateId: number;
  templateVersion: number;
  initiatorName: string;
  dueDate: string | null;
  state: string;
  createdAt: string;
  closedAt: string | null;
  closeReason: string | null;
  steps: SignStepDetail[];
  rowVersion: string;
};

export type SignableDocumentWorkspace = {
  document: SignableDocumentSummary;
  revisions: DocumentFileRevision[];
  liveRequest: SignRequestDetail | null;
  closedRequests: SignRequestDetail[];
  events: SignEventDetail[];
  output: SignedOutputSummary | null;
  chainVerified: boolean;
};

export type SignatureSpecimenSummary = {
  id: number;
  version: number;
  source: string;
  hasInitials: boolean;
  initialsText: string | null;
  activeFrom: string;
  activeTo: string | null;
  usedInDocuments: number;
};

export type SignatureSpecimenView = {
  active: SignatureSpecimenSummary | null;
  history: SignatureSpecimenSummary[];
};

export type StampAuthoritySummary = {
  id: number;
  holderKind: "ROLE" | "USER";
  holderId: number;
  holderName: string;
  documentClass: string | null;
  grantedByName: string;
  validFrom: string;
  validTo: string | null;
  revokedAt: string | null;
  usedCount: number;
};

export type CompanyStampSummary = {
  id: number;
  code: string;
  nameTh: string;
  nameEn: string;
  nameJa: string;
  legalEntity: string;
  hasImage: boolean;
  scope: string[];
  custodianRole: string;
  validFrom: string;
  validTo: string | null;
  status: string;
  appliedCount: number;
  authorities: StampAuthoritySummary[];
  rowVersion: string;
};

export type SignFlowStepSummary = {
  id: number;
  stepNo: number;
  blockCode: string;
  assigneeKind: string;
  assigneeRole: string | null;
  assigneeName: string | null;
  requiredMark: string;
  stampCode: string | null;
  isOptional: boolean;
  parallelGroup: number | null;
  anchorCode: string;
  dueDays: number | null;
  minAmount: number | null;
  maxAmount: number | null;
};

export type SignFlowTemplateSummary = {
  id: number;
  documentClass: SignDocumentClass;
  version: number;
  ordered: boolean;
  noSamePerson: boolean;
  returnTarget: string;
  allowManagerSkip: boolean;
  status: string;
  runningRequests: number;
  steps: SignFlowStepSummary[];
};

export type SignVerificationBlock = {
  blockCode: string;
  signerName: string;
  signerRole: string | null;
  requiredMark: string;
  stampCode: string | null;
  authEvidence: string | null;
  decidedAt: string | null;
};

export type SignVerification = {
  valid: boolean;
  documentNo: string;
  revisionLabel: string;
  documentClass: SignDocumentClass;
  title: string;
  projectName: string | null;
  legalEntity: string;
  completedAt: string | null;
  sourceSha256: string;
  outputSha256: string;
  chainHead: string;
  chainVerified: boolean;
  blocks: SignVerificationBlock[];
  statement: string;
};

export const loadSignInbox = () => apiRequest<SignInbox>("/api/v1/signing/inbox");

export const listSignableDocuments = (values: { state?: string; docClass?: string; search?: string; page?: number; pageSize?: number }) =>
  apiRequest<PagedResult<SignableDocumentSummary>>(`/api/v1/signing/documents${queryString(values)}`);

export const loadSignableDocument = (documentId: number) => apiRequest<SignableDocumentWorkspace>(`/api/v1/signing/documents/${documentId}`);

export const createSignableDocument = (input: {
  taskId?: number;
  documentClass: SignDocumentClass;
  title: string;
  projectId?: number;
  estimateId?: number;
  documentLocale: string;
  amount?: number;
  ownerId?: number;
  projectDocumentId: number;
  revisionLabel?: string;
}) => apiRequest<{ id: number; documentNo: string; revisionLabel: string; fileId: number }>("/api/v1/signing/documents", { method: "POST", body: JSON.stringify(input) });

export const freezeDocumentRevision = (
  documentId: number,
  input: {
    projectDocumentId: number;
    revisionLabel: string;
    rowVersion: string;
  },
) =>
  apiRequest<{ documentId: number; fileId: number; revisionLabel: string; supersededRequestId: number | null }>(`/api/v1/signing/documents/${documentId}/revisions`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const openSignatureRequest = (documentId: number, input: { dueDate?: string; rowVersion: string; companyStampId?: number }) =>
  apiRequest<{ requestId: number; steps: number; templateVersion: number }>(`/api/v1/signing/documents/${documentId}/request`, { method: "POST", body: JSON.stringify(input) });

/**
 * Forces a fresh interactive sign-in so the API can evidence that the signer
 * was present, then reports the evidence label the chain will record. A
 * team-test session cannot be re-authenticated and is labelled as such forever.
 */
export async function prepareSigningSession(): Promise<"entra" | "team-test"> {
  if (IS_TEAM_TEST_MODE) return "team-test";
  const { reauthenticateForSigning } = await import("./auth-client");
  await reauthenticateForSigning();
  return "entra";
}

export const signStep = (
  stepId: number,
  input: {
    note?: string;
    placement?: { pageNo: number; x: number; y: number; width: number; height: number };
    rowVersion: string;
  },
) => apiRequest<{ stepId: number; state: string; requestComplete: boolean }>(`/api/v1/signing/steps/${stepId}/sign`, { method: "POST", body: JSON.stringify(input) });

export const returnStep = (stepId: number, reason: string, rowVersion: string) =>
  apiRequest<{ stepId: number; state: string; documentState: string }>(`/api/v1/signing/steps/${stepId}/return`, { method: "POST", body: JSON.stringify({ reason, rowVersion }) });

export const rejectStep = (stepId: number, reason: string, rowVersion: string) =>
  apiRequest<{ stepId: number; state: string; documentState: string }>(`/api/v1/signing/steps/${stepId}/reject`, { method: "POST", body: JSON.stringify({ reason, rowVersion }) });

export const delegateStep = (stepId: number, toUserId: number, reason: string, rowVersion: string) =>
  apiRequest<{ stepId: number; assigneeUserId: number }>(`/api/v1/signing/steps/${stepId}/delegate`, { method: "POST", body: JSON.stringify({ toUserId, reason, rowVersion }) });

export const attachPaperSignature = (
  stepId: number,
  input: {
    scanProjectDocumentId: number;
    note?: string;
    rowVersion: string;
  },
) => apiRequest<{ stepId: number; state: string; requestComplete: boolean }>(`/api/v1/signing/steps/${stepId}/paper`, { method: "POST", body: JSON.stringify(input) });

export const verifySignedDocument = (code: string) => apiRequest<SignVerification>(`/api/v1/signing/verify/${encodeURIComponent(code)}`);

export async function downloadSignedOutput(requestId: number) {
  const response = await authorizedFetch(`/api/v1/signing/requests/${requestId}/output`, { headers: { Accept: "application/octet-stream" } }, 120_000);
  return { blob: await response.blob() };
}

export const loadMySignature = () => apiRequest<SignatureSpecimenView>("/api/v1/me/signature/");

export const replaceMySignature = (input: { source: "DRAWN" | "UPLOADED" | "TYPED"; imageBase64: string; initialsBase64?: string; initialsText?: string }) =>
  apiRequest<{ id: number; version: number; source: string }>("/api/v1/me/signature/", { method: "PUT", body: JSON.stringify(input) });

/** The caller's own specimen. There is deliberately no route for anyone else's. */
export async function loadMySignatureImage(initials = false) {
  const response = await authorizedFetch(`/api/v1/me/signature/preview${initials ? "?initials=true" : ""}`, { headers: { Accept: "image/png" } });
  return URL.createObjectURL(await response.blob());
}

export const listCompanyStamps = () => apiRequest<CompanyStampSummary[]>("/api/v1/master/company-stamps");

export const createCompanyStamp = (input: {
  code: string;
  nameTh: string;
  nameEn: string;
  nameJa: string;
  legalEntity: string;
  scope: string[];
  custodianRole: string;
  validFrom: string;
  validTo?: string;
}) => apiRequest<{ id: number; code: string }>("/api/v1/master/company-stamps", { method: "POST", body: JSON.stringify(input) });

export const grantStampAuthority = (
  stampId: number,
  input: {
    holderKind: "ROLE" | "USER";
    holderId: number;
    /** Role code for a ROLE grant; the API resolves it so the client never needs an id. */
    holderRole?: string;
    documentClass?: string;
    validFrom: string;
    validTo?: string;
  },
) =>
  apiRequest<{ id: number }>(`/api/v1/master/company-stamps/${stampId}/authorities`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const revokeStampAuthority = (stampId: number, authorityId: number, reason: string) =>
  apiRequest<{ id: number; revoked: boolean }>(`/api/v1/master/company-stamps/${stampId}/authorities/${authorityId}/revoke`, { method: "POST", body: JSON.stringify({ reason }) });

/** Replaces a stamp's seal artwork (PNG, data URL or bare base64); needs signing.stamp.grant. */
export const setCompanyStampImage = (stampId: number, imageBase64: string, rowVersion: string) =>
  apiRequest<{ id: number }>(`/api/v1/master/company-stamps/${stampId}/image`, {
    method: "PUT",
    body: JSON.stringify({ imageBase64, rowVersion }),
  });

export const listSignatureFlows = () => apiRequest<SignFlowTemplateSummary[]>("/api/v1/master/signature-flows");

/* Master module templates — a reusable group of equipment an engineer drops into an
   estimate instead of retyping it or copying a whole previous project. */
export type ModuleTemplateSummary = {
  id: number;
  code: string;
  name: string;
  categoryCode: string;
  category: string;
  projectType: string;
  description: string;
  status: string;
  revision: number;
  createdByName: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
  lineCount: number;
  referenceTotal: number;
  oldestPriceDate: string | null;
  usageCount: number;
  /** The labor package applied with this template (migration 143), or null. */
  laborPackage: ModuleTemplateLaborPackage | null;
  rowVersion: string;
};

export type ModuleTemplateLaborPackage = { id: number; code: string; name: string; status: string };

export type ModuleTemplateLine = {
  id: number;
  sortOrder: number;
  categoryCode: string;
  category: string;
  subcategory: string;
  itemCode: string;
  description: string;
  brand: string;
  model: string;
  specification: string | null;
  supplierId: number | null;
  supplierName: string | null;
  quantityPerModule: number;
  unit: string;
  referenceUnitCost: number;
  referencePriceSource: string;
  referencePriceDate: string | null;
  remark: string | null;
};

export type ModuleTemplateDetail = ModuleTemplateSummary & { lines: ModuleTemplateLine[] };

export type ModuleTemplateLineInput = {
  categoryCode: string;
  subcategory?: string;
  itemCode: string;
  description: string;
  brand?: string;
  model?: string;
  specification?: string | null;
  supplierId?: number | null;
  quantityPerModule: number;
  unit: string;
  referenceUnitCost?: number;
  referencePriceSource?: string;
  referencePriceDate?: string | null;
  remark?: string | null;
};

export type ModuleTemplateInput = {
  code: string;
  name: string;
  categoryCode: string;
  projectType?: string;
  description?: string;
  status?: string;
  lines: ModuleTemplateLineInput[];
  /** null or left out: the template brings no labour. */
  laborPackageId?: number | null;
};

export const listModuleTemplates = (values: { page?: number; pageSize?: number; search?: string; categoryCode?: string; status?: string } = {}) =>
  apiRequest<PagedResult<ModuleTemplateSummary>>(`/api/v1/module-templates${queryString(values)}`);

export const loadModuleTemplate = (id: number) => apiRequest<ModuleTemplateDetail>(`/api/v1/module-templates/${id}`);

export const createModuleTemplate = (input: ModuleTemplateInput) => apiRequest<{ id: number; code: string }>("/api/v1/module-templates", { method: "POST", body: JSON.stringify(input) });

export const updateModuleTemplate = (id: number, input: ModuleTemplateInput & { rowVersion: string }) =>
  apiRequest<{ id: number; revision: number; rowVersion: string }>(`/api/v1/module-templates/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const retireModuleTemplate = (id: number, rowVersion: string) =>
  apiRequest<{ id: number; status: string }>(`/api/v1/module-templates/${id}/retire`, { method: "POST", body: JSON.stringify({ rowVersion }) });

export const createModuleTemplateFromEstimate = (input: { estimateId: number; categoryCode: string; module: string; code: string; name: string; projectType?: string; description?: string }) =>
  apiRequest<{ id: number; code: string; lineCount: number }>("/api/v1/module-templates/from-estimate", { method: "POST", body: JSON.stringify(input) });

export const applyModuleTemplate = (
  estimateId: number,
  input: {
    templateId: number;
    module: string;
    modules: number;
    ownerId: number;
    keepReferencePrices: boolean;
    estimateRowVersion: string;
  },
) =>
  apiRequest<{ lines: number; module: string; reference: string; estimateRowVersion: string }>(`/api/v1/estimates/${estimateId}/apply-template`, {
    method: "POST",
    body: JSON.stringify(input),
  });

/** Picked lines of a supplier quotation become cost lines; the server reads the prices and converts a foreign one to THB. */
export const applySupplierQuotation = (
  estimateId: number,
  input: {
    quotationId: number;
    categoryCode: string;
    module: string;
    ownerId: number;
    lines: { lineId: number; quantity: number }[];
    estimateRowVersion: string;
  },
) =>
  apiRequest<{ lines: number; module: string; reference: string; estimateRowVersion: string }>(`/api/v1/estimates/${estimateId}/apply-quotation`, {
    method: "POST",
    body: JSON.stringify(input),
  });

/* Labor rate master and reusable labor work packages. The rate picker is a
   read an estimator may perform; the lifecycle actions stay behind master.write
   and the Engineering Manager / Admin rate check. */

export type LaborRate = {
  id: number;
  code: string | null;
  level: string;
  department: string;
  roleActivity: string;
  engineeringHourly: number;
  engineeringDaily: number;
  installationHourly: number;
  installationDaily: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
  version: number;
  defaultErpCategory: string | null;
  supersededByRateId: number | null;
  notes: string | null;
  createdByName: string;
  status: "Effective" | "Future" | "Expired" | "Inactive";
  costType: "Engineering" | "Installation" | null;
  /** The rate the server would freeze on a line for the requested cost type. */
  dailyRate: number | null;
  hourlyRate: number | null;
};

export type LaborRatePage = PagedResult<LaborRate> & {
  on: string;
  costType: "Engineering" | "Installation" | null;
  /** False on a database without migration 044: code, role and ERP are null. */
  masterFieldsAvailable: boolean;
};

export const listLaborRates = (
  values: {
    page?: number;
    pageSize?: number;
    search?: string;
    costType?: "Engineering" | "Installation";
    department?: string;
    level?: string;
    on?: string;
    effectiveOnly?: boolean;
    includeInactive?: boolean;
  } = {},
) => apiRequest<LaborRatePage>(`/api/v1/labor-rates${queryString(values)}`);

export type LaborPackageSummary = {
  id: number;
  code: string;
  name: string;
  costType: "Engineering" | "Installation";
  department: string;
  projectType: string;
  description: string;
  status: string;
  revision: number;
  createdByName: string;
  updatedByName: string;
  createdAt: string;
  updatedAt: string;
  lineCount: number;
  /** Indicative: an applied internal line is re-priced from the live master. */
  referenceTotal: number;
  referenceManDays: number;
  rowVersion: string;
};

export type LaborPackageLine = {
  id: number;
  sortOrder: number;
  activity: string;
  department: string;
  level: string;
  costType: "Engineering" | "Installation";
  provider: "Internal" | "Supplier";
  rateId: number | null;
  rateCode: string | null;
  rateStillEffective: boolean | null;
  rateBasis: "Daily" | "Hourly";
  defaultEngineers: number;
  defaultManDays: number;
  defaultHours: number | null;
  defaultHoursPerDay: number;
  referenceDailyRate: number;
  defaultErpCategory: string | null;
  remark: string | null;
};

export type LaborPackageDetail = LaborPackageSummary & { lines: LaborPackageLine[] };

export type LaborPackageLineInput = {
  activity: string;
  department: string;
  level: string;
  costType?: "Engineering" | "Installation";
  provider?: "Internal" | "Supplier";
  rateId?: number | null;
  rateBasis?: "Daily" | "Hourly";
  defaultEngineers?: number;
  defaultManDays?: number;
  defaultHours?: number | null;
  defaultHoursPerDay?: number;
  referenceDailyRate?: number;
  defaultErpCategory?: string | null;
  remark?: string | null;
};

export type LaborPackageInput = {
  code: string;
  name: string;
  costType: "Engineering" | "Installation";
  department?: string;
  projectType?: string;
  description?: string;
  status?: string;
  lines: LaborPackageLineInput[];
};

export const listLaborPackages = (
  values: {
    page?: number;
    pageSize?: number;
    search?: string;
    status?: string;
    costType?: "Engineering" | "Installation";
    department?: string;
  } = {},
) => apiRequest<PagedResult<LaborPackageSummary>>(`/api/v1/labor-packages${queryString(values)}`);

export const loadLaborPackage = (id: number) => apiRequest<LaborPackageDetail>(`/api/v1/labor-packages/${id}`);

export const createLaborPackage = (input: LaborPackageInput) => apiRequest<{ id: number; code: string }>("/api/v1/labor-packages", { method: "POST", body: JSON.stringify(input) });

export type StandardLaborLibraryInstallResult = {
  createdLabor: string[];
  skippedLabor: string[];
  createdSupport: string[];
  skippedSupport: string[];
  laborPackages: number;
  supportTemplates: number;
  source: string;
  sourceDate: string;
};

export const installStandardLaborLibrary = () =>
  apiRequest<StandardLaborLibraryInstallResult>("/api/v1/labor-packages/install-standard-library", {
    method: "POST",
  });

export const updateLaborPackage = (id: number, input: LaborPackageInput & { rowVersion: string }) =>
  apiRequest<{ id: number; revision: number; rowVersion: string }>(`/api/v1/labor-packages/${id}`, { method: "PUT", body: JSON.stringify(input) });

export const createLaborPackageFromEstimate = (input: {
  estimateId: number;
  package: string;
  costType: "Engineering" | "Installation";
  code: string;
  name: string;
  department?: string;
  projectType?: string;
  description?: string;
}) =>
  apiRequest<{ id: number; code: string; lineCount: number }>("/api/v1/labor-packages/from-estimate", {
    method: "POST",
    body: JSON.stringify(input),
  });

export type LaborPackageApplyOverride = {
  lineId: number;
  skip?: boolean;
  activity?: string;
  engineers?: number;
  manDays?: number;
  hours?: number;
  hoursPerDay?: number;
  dailyRate?: number;
  supplierId?: number;
  quotationNumber?: string;
  priceDate?: string;
  remark?: string | null;
  erpCategory?: string | null;
};

export type LaborPackageAppliedLine = {
  packageLineId: number;
  manhourLineId: number;
  activity: string;
  level: string;
  department: string;
  costType: string;
  provider: string;
  engineers: number;
  manDays: number;
  hoursPerDay: number;
  requestedHours: number | null;
  effectiveHours: number;
  dailyRate: number;
  priceDate: string;
  rateSource: string;
  erpCategory: string | null;
};

export const applyLaborPackage = (
  estimateId: number,
  input: {
    packageId: number;
    ownerId: number;
    package?: string;
    /** The labor-sheet section it is applied from; Installation lines stay Installation. */
    discipline?: EstimateDiscipline;
    lines?: LaborPackageApplyOverride[];
    estimateRowVersion: string;
  },
) =>
  apiRequest<{
    packageId: number;
    reference: string;
    workPackage: string;
    lines: number;
    skipped: number;
    appliedLines: LaborPackageAppliedLine[];
    estimateRowVersion: string;
  }>(`/api/v1/estimates/${estimateId}/apply-labor-package`, { method: "POST", body: JSON.stringify(input) });

export type StorageCheckResult = {
  ok: boolean;
  mode: "Local" | "Nas";
  rootPath: string;
  durationMs: number;
  error?: string;
};
export const checkAdminStorage = () => apiRequest<StorageCheckResult>("/api/v1/admin/storage-check");

export type NasSettingsInput = { server: string; share: string; destinationPath: string; username: string };
export type NasSettingsDraft = NasSettingsInput & {
  updatedAt: string;
  updatedByName: string;
  rowVersion: string;
};
export type NasSettingsResult = {
  active: { mode: "Local" | "Nas"; rootPath: string };
  draft: NasSettingsDraft | null;
};
export type NasConnectionTestResult = { ok: boolean; durationMs: number; uncPath?: string; error?: string };
export const loadNasSettings = () => apiRequest<NasSettingsResult>("/api/v1/admin/nas-settings");
export const saveNasSettings = (input: NasSettingsInput) => apiRequest<NasSettingsDraft>("/api/v1/admin/nas-settings", { method: "PUT", body: JSON.stringify(input) });
export const testNasConnection = (input: NasSettingsInput) => apiRequest<NasConnectionTestResult>("/api/v1/admin/nas-settings/test", { method: "POST", body: JSON.stringify(input) });

export type EstimateModuleDetail = { moduleKey: string; title: string; remark: string | null; descriptionRows?: string[]; quantity?: number; unit?: string };
export const loadEstimateModuleDetails = (id: number) => apiRequest<EstimateModuleDetail[]>(`/api/v1/estimates/${id}/module-details`);
export const updateEstimateModuleDetails = (id: number, estimateRowVersion: string, detail: EstimateModuleDetail) =>
  apiRequest<{ estimateRowVersion: string }>(`/api/v1/estimates/${id}/module-details`, { method: "PUT", body: JSON.stringify({ estimateRowVersion, ...detail }) });

export type EstimateEffortInput = { engineers: number; manDays: number; hoursPerDay: number };
export const updateEstimateManhourEffort = (id: number, lineId: number, estimateRowVersion: string, lineRowVersion: string, effort: EstimateEffortInput) =>
  apiRequest<{ rowVersion: string; estimateRowVersion: string }>(`/api/v1/estimates/${id}/manhour-lines/${lineId}/effort`, {
    method: "PUT",
    body: JSON.stringify({ estimateRowVersion, lineRowVersion, ...effort }),
  });
