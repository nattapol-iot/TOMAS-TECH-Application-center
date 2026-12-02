import { registerDocumentLifecycleRoutes, guardDocumentLifecycle } from "./routes/document-lifecycle.js";
import { registerEstimatePriceSetRoutes } from "./routes/estimate-price-sets.js";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import { registerExecutiveDashboardRoutes } from "./routes/executive-dashboard.js";
import { registerApprovalInboxRoutes } from "./routes/approval-inbox.js";
import { registerActivityRoutes } from "./routes/activity.js";
import { registerSupportRoutes } from "./routes/support.js";
import { registerEstimateExcelImportRoutes } from "./routes/estimate-excel-import.js";
import { registerEstimateHistoricalImportRoutes } from "./routes/estimate-historical-import.js";
import { registerHistoricalPrRoutes } from "./routes/historical-pr.js";
import { registerUnifiedReportRoutes } from "./routes/unified-reports.js";
import { registerReportTemplateRoutes } from "./routes/report-templates.js";
import { registerPerformanceRoutes } from "./routes/performance.js";
import { registerResourcePlanningRoutes } from "./routes/resource-planning.js";
import { registerTeamBoardRoutes } from "./routes/team-board.js";
import { registerResourceTaskRoutes } from "./routes/resource-tasks.js";
import { registerIssueBatchRoutes } from "./routes/issue-batches.js";
import multipart from "@fastify/multipart";
import rateLimit from "@fastify/rate-limit";
import Fastify, { type FastifyInstance } from "fastify";
import type { AppConfig } from "./config.js";
import { registerAuthentication } from "./auth.js";
import { createTmtIdRuntime } from "./tmt-id/runtime.js";
import { registerTmtIdAuthRoutes } from "./routes/auth-tmt-id.js";
import { createUserProvisioning } from "./tmt-id/user-provisioning.js";
import { TmtIdTokenVault } from "./tmt-id/token-vault.js";
import { createErpGateway, PegasusMcp } from "./erp-purchasing.js";
import { createMasterData } from "./master-data/services.js";
import { registerExchangeRateRoutes } from "./routes/exchange-rates.js";
import { Database } from "./db.js";
import { EmailService } from "./email.js";
import { ApiError, registerErrorHandler } from "./errors.js";
import { registerEstimateRoutes } from "./routes/estimates.js";
import { registerEstimateErpRoutes } from "./routes/estimate-erp.js";
import { registerErpMasterDataRoutes } from "./routes/erp-master-data.js";
import { createErpMasterSync } from "./erp-master-sync.js";
import { registerErpProjectRoutes } from "./routes/erp-projects.js";
import { registerOverheadPolicyRoutes } from "./routes/overhead-policies.js";
import { registerEstimateWorkspaceReadRoute } from "./routes/estimate-workspace-read.js";
import { registerEstimateOrderRoutes } from "./routes/estimate-order.js";
import { registerEstimateCostWriteRoutes } from "./routes/estimate-cost-write.js";
import { registerEstimateWorkspaceWriteRoutes } from "./routes/estimate-workspace-write.js";
import { registerEstimateCopyRoutes } from "./routes/estimate-copy.js";
import { registerEstimateAssignmentReadRoutes } from "./routes/estimate-assignments-read.js";
import { registerAdminRoutes } from "./routes/admin.js";
import { MENU_VIEWS, registerBootstrapRoutes } from "./routes/bootstrap.js";
import { registerMenuAccessRoutes } from "./routes/menu-access.js";
import { registerBomRoutes } from "./routes/boms.js";
import { registerHealthRoutes } from "./routes/health.js";
import { registerGoodsReceiptRoutes } from "./routes/goods-receipts.js";
import { registerInventoryRoutes } from "./routes/inventory.js";
import { registerInquiryRoutes } from "./routes/inquiries.js";
import { registerRecordPresenceRoutes } from "./routes/record-presence.js";
import { registerUserGuideRoutes } from "./routes/user-guides.js";
import { registerVendorHourRoutes } from "./routes/vendor-hours.js";
import { registerWorkDayRoutes } from "./routes/work-days.js";
import { registerWorkBlockRoutes } from "./routes/work-blocks.js";
import { registerTeamWeekRoutes } from "./routes/team-week.js";
import { registerCrmRoutes } from "./routes/crm.js";
import { registerCrmCustomerRoutes } from "./routes/crm-customers.js";
import { registerCrmDocumentRoutes } from "./routes/crm-documents.js";
import { registerInquiryAttachmentRoutes } from "./routes/inquiry-attachments.js";
import { registerKnowledgeAdminRoutes } from "./routes/knowledge-admin.js";
import { registerKnowledgeArticleRoutes } from "./routes/knowledge-articles.js";
import { registerKnowledgeCollaborationRoutes } from "./routes/knowledge-collaboration.js";
import { registerKnowledgeDocumentRoutes } from "./routes/knowledge-documents.js";
import { registerKnowledgeWorkflowRoutes } from "./routes/knowledge-workflow.js";
import { registerKnowledgeSalesMaterialRoutes } from "./routes/knowledge-sales-materials.js";
import { registerDownloadCenterRoutes } from "./routes/download-center.js";
import { registerSkillHubRoutes } from "./routes/skill-hub.js";
import { registerSourceRepositoryRoutes } from "./routes/source-repositories.js";
import { registerTmthubRepositoryRoutes } from "./routes/tmthub-repositories.js";
import { registerSiteMonitorRoutes } from "./routes/site-monitor.js";
import { registerMonitorFleetRoutes } from "./routes/monitor-fleet.js";
import { agentHostAllows } from "./site-monitor.js";
import { registerInstalledAssetRoutes } from "./routes/installed-assets.js";
import { registerReleaseDeploymentRoutes } from "./routes/release-deployments.js";
import { registerSiteCredentialRoutes } from "./routes/site-credentials.js";
import { registerLaborPackageRoutes } from "./routes/labor-packages.js";
import { registerLaborRateRoutes } from "./routes/labor-rates.js";
import { registerMasterRoutes } from "./routes/master.js";
import { registerSignInRequestRoutes } from "./routes/sign-in-requests.js";
import { registerSalesCustomerRoutes } from "./routes/sales-customers.js";
import { registerModuleTemplateRoutes } from "./routes/module-templates.js";
import { registerMaterialIssueRoutes } from "./routes/material-issues.js";
import { registerPricingRoutes } from "./routes/pricing.js";
import { registerEstimateCostLookupRoutes } from "./routes/estimate-cost-lookup.js";
import { registerProjectRoutes } from "./routes/projects.js";
import { registerProjectDocumentRoutes } from "./routes/project-documents.js";
import { registerPurchaseRequisitionRoutes } from "./routes/purchase-requisitions.js";
import { registerPurchaseUnitRoutes } from "./routes/purchase-units.js";
import { registerReportRoutes } from "./routes/reports.js";
import { registerScheduleRoutes } from "./routes/schedule.js";
import { registerScheduleTemplateRoutes } from "./routes/schedule-templates.js";
import { registerSalesIntakeRoutes } from "./routes/sales-intakes.js";
import { registerSignatureMasterRoutes } from "./routes/signature-master.js";
import { registerSigningRoutes } from "./routes/signing.js";
import { registerSiteVisitReadRoutes } from "./routes/site-visits-read.js";
import { registerSiteVisitReportRoutes } from "./routes/site-visit-reports.js";
import { registerSiteVisitWorkflowRoutes } from "./routes/site-visits-workflow.js";
import { registerStockControlRoutes } from "./routes/stock-control.js";
import { registerSupplierQuotationRoutes } from "./routes/supplier-quotations.js";
import { registerBusinessCardRoutes } from "./routes/business-cards.js";
import { createCopilotOcr } from "./copilot-ocr/client.js";
import { registerVisitMasterRoutes } from "./routes/visit-master.js";
import { rateLimitedError, requestAllowance } from "./rate-limits.js";
import { CurrentUserService } from "./users.js";

export type Application = { app: FastifyInstance; database: Database };

// A hop count trusts that many nearest proxies, as Fastify does for a number; its types only
// accept the function form.
function trustedProxies(setting: AppConfig["trustProxy"]): boolean | string | ((address: string, hop: number) => boolean) {
  if (typeof setting === "number") return (_address, hop) => hop < setting;
  return setting ?? false;
}

export async function buildApp(config: AppConfig): Promise<Application> {
  const app = Fastify({
    logger: true,
    // Existing frontend collection URLs end in '/', as supported by the
    // previous API. Normalize before matching routes such as inquiries/:id.
    routerOptions: { ignoreTrailingSlash: true },
    trustProxy: trustedProxies(config.trustProxy),
    bodyLimit: config.documentStorage.maxFileSizeBytes + 1_048_576,
  });
  const database = new Database(config.database);
  const users = new CurrentUserService(database);
  const email = new EmailService(config.email, fetch, (error) => app.log.error({ error }, "Email delivery failed"));

  registerErrorHandler(app);
  await app.register(multipart, {
    limits: {
      files: 1,
      fileSize: config.documentStorage.maxFileSizeBytes,
      fields: 30,
      parts: 31,
    },
    throwFileSizeLimit: true,
  });
  const tmtId = createTmtIdRuntime(config, app.log);
  if (tmtId) await app.register(cookie);
  await app.register(cors, {
    origin: (origin, callback) => callback(null, !origin || config.corsOrigins.includes(origin)),
    // A split-origin deployment sends the session cookie cross-origin, which
    // the browser only does when the API also allows credentials.
    credentials: config.auth.mode === "TmtId",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Authorization", "Content-Type", "X-Team-Test-Email", "X-Team-Test-Code", "X-Dev-User-Id", "X-Dev-User-Email", "If-Match"],
    maxAge: 3600,
  });
  // The per-person limit runs as a route preHandler, which Fastify places after the shared
  // authentication preHandler, so request.identity is known and each signed-in person gets
  // their own bucket. At onRequest it was always empty and everyone fell back to the
  // proxy's address. Routes' own config.rateLimit (documents) inherits the same key.
  // Rejected credentials are limited in auth.ts, where they are known.
  await app.register(rateLimit, {
    global: true,
    hook: "preHandler",
    max: requestAllowance,
    timeWindow: "1 minute",
    keyGenerator: (request) => request.identity?.partitionKey ?? request.ip,
    errorResponseBuilder: () => rateLimitedError(),
  });

  app.addHook("onRequest", async (request) => {
    if (config.database.readOnly === true && !["GET", "HEAD", "OPTIONS"].includes(request.method)) {
      throw new ApiError(403, "local_read_only", "This local API is connected in read-only mode. Database changes are disabled.");
    }
    const host = request.hostname;
    if (config.environment !== "development" && !config.allowedHosts.includes(host)) {
      throw Object.assign(new Error("Host is not allowed."), {
        statusCode: 400,
      });
    }
    // Site Monitor's public hostname serves the agent API and nothing else (see agentHostAllows).
    if (!agentHostAllows(host, request.routeOptions.url, config.siteMonitor?.agentPublicHost)) {
      throw new ApiError(404, "not_found", "Not found.");
    }
  });
  app.addHook("onSend", async (_request, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "no-referrer");
    reply.header("Cache-Control", "no-store");
    return payload;
  });

  registerAuthentication(app, config, tmtId);
  if (tmtId?.settings.defaultRoleCode) {
    app.log.warn("TMT_ID_DEFAULT_ROLE_CODE is ignored: only people registered in Employee Master can sign in.");
  }
  // A read-only API cannot link anyone; people already linked still sign in.
  // The Pegasus ERP takes a requisition only with its requester's own TMT ID token, master data answers /me only for the token's
  // own person, and copilot's OCR scans as the person, so sign-in keeps their refresh token when any of them is connected.
  const tokenVault =
    tmtId && config.credentialVault && !config.database.readOnly && (config.pegasusMcpUrl || tmtId.settings.masterDataUrl || config.copilotOcrUrl)
      ? new TmtIdTokenVault(database, config.credentialVault, tmtId.provider, (error) => app.log.warn({ err: error }, "TMT ID token refresh failed"))
      : null;
  const masterData = tmtId && !config.database.readOnly ? createMasterData(tmtId.settings, database, tokenVault, (error, what) => app.log.warn({ err: error }, `Master data ${what} failed`)) : null;
  if (masterData) {
    masterData.holidays.start();
    masterData.employees.start();
    masterData.registerSchedule.start();
    app.addHook("onClose", async () => {
      masterData.holidays.stop();
      masterData.employees.stop();
      masterData.registerSchedule.stop();
    });
  }
  const erp = tokenVault && tmtId && config.pegasusMcpUrl ? { gateway: createErpGateway(new PegasusMcp(config.pegasusMcpUrl), tokenVault), appBaseUrl: tmtId.settings.appBaseUrl } : null;
  const copilotOcr = tokenVault && config.copilotOcrUrl ? createCopilotOcr(config.copilotOcrUrl, tokenVault) : null;
  if (tmtId) {
    registerTmtIdAuthRoutes(app, tmtId, config.database.readOnly ? null : createUserProvisioning(database, tmtId.settings.autoRegisterDomains), tokenVault);
  }
  registerHealthRoutes(app, config, database);
  registerGoodsReceiptRoutes(app, config, database, users);
  registerBootstrapRoutes(app, database, users, masterData, tokenVault);
  registerMenuAccessRoutes(app, database, users, MENU_VIEWS);
  registerExchangeRateRoutes(app, users, masterData);
  registerExecutiveDashboardRoutes(app, database, users);
  registerApprovalInboxRoutes(app, config, database, users);
  registerBomRoutes(app, config, database, users);
  registerPricingRoutes(app, database, users);
  app.addHook("preHandler", (request) => guardDocumentLifecycle(request, database, users));
  registerDocumentLifecycleRoutes(app, database, users, config);
  registerEstimateCostLookupRoutes(app, database, users);
  registerEstimateRoutes(app, config, database, users, erp, email);
  registerEstimateErpRoutes(app, database, users, erp);
  // Master data owns customers and suppliers now (same ids as the ERP's); the ERP registers remain the fallback.
  registerErpMasterDataRoutes(app, database, users, masterData ? { sync: masterData.registers, source: "master" } : { sync: createErpMasterSync(database, erp?.gateway ?? null), source: "erp" });
  registerErpProjectRoutes(app, database, users, erp, masterData);
  registerOverheadPolicyRoutes(app, config, database, users);
  registerEstimateWorkspaceReadRoute(app, config, database, users);
  registerRecordPresenceRoutes(app, database, users);
  registerUserGuideRoutes(app, database, users);
  registerWorkDayRoutes(app, database, users);
  registerVendorHourRoutes(app, database, users);
  registerWorkBlockRoutes(app, database, users, email);
  registerTeamWeekRoutes(app, database, users);
  registerEstimateCostWriteRoutes(app, database, users);
  registerEstimateOrderRoutes(app, database, users);
  registerEstimatePriceSetRoutes(app, database, users);
  registerEstimateExcelImportRoutes(app, database, users, config);
  registerEstimateHistoricalImportRoutes(app, database, users, config);
  registerEstimateWorkspaceWriteRoutes(app, config, database, users, email);
  registerEstimateCopyRoutes(app, config, database, users);
  registerEstimateAssignmentReadRoutes(app, database, users);
  registerInventoryRoutes(app, database, users);
  registerInquiryRoutes(app, config, database, users, email);
  registerCrmRoutes(app, config, database, users);
  registerCrmCustomerRoutes(app, database, users);
  registerCrmDocumentRoutes(app, config, database, users);
  registerInquiryAttachmentRoutes(app, config, database, users);
  registerKnowledgeAdminRoutes(app, config, database, users);
  registerKnowledgeArticleRoutes(app, database, users);
  registerKnowledgeCollaborationRoutes(app, config, database, users);
  registerKnowledgeDocumentRoutes(app, config, database, users);
  registerKnowledgeWorkflowRoutes(app, config, database, users);
  registerKnowledgeSalesMaterialRoutes(app, config, database, users);
  registerDownloadCenterRoutes(app, config, database, users);
  registerSkillHubRoutes(app, users);
  // TMTHub when it is configured (real git repositories); otherwise plain folders on the NAS.
  if (config.tmthub) registerTmthubRepositoryRoutes(app, config, database, users);
  else registerSourceRepositoryRoutes(app, config, database, users);
  registerSiteMonitorRoutes(app, config, database, users, email);
  registerMonitorFleetRoutes(app, config, database, users);
  registerInstalledAssetRoutes(app, config, database, users);
  registerReleaseDeploymentRoutes(app, config, database, users);
  registerSiteCredentialRoutes(app, config, database, users);
  registerMasterRoutes(app, database, users);
  registerSignInRequestRoutes(app, database, users);
  registerLaborRateRoutes(app, config, database, users);
  registerLaborPackageRoutes(app, config, database, users);
  registerSalesCustomerRoutes(app, database, users);
  registerModuleTemplateRoutes(app, database, users);
  registerMaterialIssueRoutes(app, config, database, users);
  registerProjectRoutes(app, config, database, users, email);
  registerProjectDocumentRoutes(app, config, database, users);
  registerSigningRoutes(app, config, database, users);
  registerSignatureMasterRoutes(app, config, database, users);
  registerPurchaseRequisitionRoutes(app, config, database, users, erp, email);
  registerPurchaseUnitRoutes(app, database, users);
  registerHistoricalPrRoutes(app, database, users);
  registerReportRoutes(app, config, database, users);
  registerScheduleRoutes(app, database, users, config.businessTimeZone, email);
  registerScheduleTemplateRoutes(app, database, users);
  registerResourcePlanningRoutes(app, database, users);
  registerTeamBoardRoutes(app, database, users, email);
  registerResourceTaskRoutes(app, database, users, email);
  registerIssueBatchRoutes(app, config, database, users);
  registerSalesIntakeRoutes(app, config, database, users);
  registerSiteVisitReadRoutes(app, config, database, users);
  registerSiteVisitWorkflowRoutes(app, config, database, users);
  registerSiteVisitReportRoutes(app, config, database, users);
  registerStockControlRoutes(app, config, database, users);
  registerSupplierQuotationRoutes(app, config, database, users, copilotOcr);
  registerBusinessCardRoutes(app, users, copilotOcr);
  registerVisitMasterRoutes(app, database, users);
  registerAdminRoutes(app, config, database, users);
  registerUnifiedReportRoutes(app, config, database, users);
  registerReportTemplateRoutes(app, database, users);
  registerPerformanceRoutes(app, database, users);
  registerSupportRoutes(app, config, database, users, email);
  registerActivityRoutes(app, database, users);
  app.addHook("onClose", async () => database.close());
  return { app, database };
}
