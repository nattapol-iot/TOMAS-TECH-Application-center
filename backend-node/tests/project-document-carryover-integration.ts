// Explicit SQL integration entry point (not part of the fast unit-test glob).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildApp } from "../src/app.js";
import type { AppConfig } from "../src/config.js";
import { createSqlIntegrationConfig } from "./sql-integration-config.js";

const sqlTest = createSqlIntegrationConfig("Handover");
const name = sqlTest.databaseName;
assert.match(name, /^IoTTeamCenter_HandoverCI_[a-f0-9]{32}$/);
const sqlArgs = sqlTest.sqlcmdArgs;
const run = (statement: string) => execFileSync("sqlcmd", [...sqlArgs, "-d", name, "-Q", statement], sqlTest.sqlcmdOptions);
const storageRoot = sqlTest.storageRoot;
let application: Awaited<ReturnType<typeof buildApp>> | undefined;
let checks = 0;

function multipart(fileName: string, bytes: Buffer, fields: Record<string, string>) {
  const boundary = `----handover-${randomUUID()}`;
  const fieldParts = Object.entries(fields)
    .map(([key, value]) => `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`)
    .join("");
  const head = Buffer.from(`${fieldParts}--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileName}"\r\nContent-Type: text/plain\r\n\r\n`);
  return {
    payload: Buffer.concat([head, bytes, Buffer.from(`\r\n--${boundary}--\r\n`)]),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

function filesBelow(path: string): string[] {
  if (!existsSync(path)) return [];
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const child = resolve(path, entry.name);
    return entry.isDirectory() ? filesBelow(child) : [child];
  });
}

try {
  execFileSync("sqlcmd", [...sqlArgs, "-i", sqlTest.freshDatabaseScript, "-v", `DatabaseName=${name}`], sqlTest.sqlcmdOptions);
  run(`INSERT dbo.users(entra_object_id,email,name,role_id)
    SELECT v.identity_id,v.identity_id+N'@test.invalid',v.identity_id,r.id
    FROM (VALUES(N'handover-sales',N'Sales Engineer'),(N'handover-engineer',N'Engineer'),
      (N'handover-manager',N'Engineering Manager'),(N'handover-admin',N'Admin'),(N'handover-outsider',N'Engineer')) v(identity_id,role_code)
    JOIN dbo.roles r ON r.code=v.role_code;
    DECLARE @admin bigint=(SELECT id FROM dbo.users WHERE entra_object_id=N'handover-admin');
    DECLARE @engineer bigint=(SELECT id FROM dbo.users WHERE entra_object_id=N'handover-engineer');
    UPDATE dbo.users SET department=N'Engineering' WHERE entra_object_id=N'handover-engineer';
    INSERT dbo.visit_types(code,name_en,created_by,updated_by) VALUES(N'HANDOVER-CI',N'TEST ONLY handover visit',@admin,@admin);
    INSERT dbo.visit_skills(code,name_en,created_by,updated_by) VALUES(N'HANDOVER-SKILL',N'TEST ONLY inspection skill',@admin,@admin);
    INSERT dbo.engineer_skills(user_id,skill_id,proficiency,created_by,updated_by) VALUES(@engineer,SCOPE_IDENTITY(),N'Advanced',@admin,@admin);
    INSERT dbo.engineering_rates(level,department,engineering_hourly,engineering_daily,installation_hourly,installation_daily,effective_from,created_by)
      VALUES(N'Engineer',N'Engineering',100,800,120,960,'2020-01-01',@admin);`);
  const password = randomUUID().replaceAll("-", "") + "Aa1!";
  run(`CREATE APPLICATION ROLE handover_ci_role WITH PASSWORD='${password}';`);
  execFileSync("sqlcmd", [...sqlArgs, "-d", name, "-i", sqlTest.applicationLoginScript, "-v", `DatabaseName=${name}`, "AppLogin=handover_ci_role"], sqlTest.sqlcmdOptions);
  const config: AppConfig = {
    environment: "development",
    host: "127.0.0.1",
    port: 0,
    allowedHosts: ["localhost"],
    corsOrigins: ["http://localhost:3000"],
    businessTimeZone: "Asia/Bangkok",
    auth: { mode: "Development" },
    database: { connectionString: sqlTest.connectionString, trustServerCertificate: true, applicationRoleName: "handover_ci_role", applicationRolePassword: password },
    documentStorage: { mode: "Local", rootPath: storageRoot, maxFileSizeBytes: 10_000_000 },
    email: { mode: "Disabled" },
    pdfParserUrl: "http://pdf-parser:8000",
  };
  application = await buildApp(config);
  const { app, database } = application;
  const actors = Object.fromEntries(
    (await database.query<{ id: number; entra_object_id: string }>("SELECT id,entra_object_id FROM dbo.users WHERE entra_object_id LIKE N'handover-%'")).recordset.map((row) => [
      row.entra_object_id,
      Number(row.id),
    ]),
  );

  async function api(actor: string, method: "GET" | "POST" | "PUT", url: string, body?: object, expected = 200) {
    const response = await app.inject({ method, url, headers: { "x-dev-user-id": `handover-${actor}` }, ...(body ? { payload: body } : {}) });
    assert.equal(response.statusCode, expected, `Handover check ${checks + 1} ${method} ${url}: ${response.body}`);
    checks++;
    return response.json();
  }
  async function upload(actor: string, url: string, fileName: string, bytes: Buffer, fields: Record<string, string>) {
    const body = multipart(fileName, bytes, fields);
    const response = await app.inject({ method: "POST", url, headers: { "x-dev-user-id": `handover-${actor}`, "content-type": body.contentType }, payload: body.payload });
    assert.equal(response.statusCode, 201, `Handover upload ${checks + 1} ${url}: ${response.body}`);
    checks++;
    return response.json();
  }
  async function createInquiry(projectName: string) {
    const customer = await api("sales", "POST", "/api/v1/sales/customers", { name: `TEST ONLY ${projectName} customer` }, 201);
    const dueDate = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
    const inquiry = await api(
      "sales",
      "POST",
      "/api/v1/inquiries",
      {
        customerId: customer.id,
        contact: "TEST ONLY contact",
        projectName,
        projectType: "IoT",
        salesOwner: "handover-sales",
        estimateOwnerId: actors["handover-engineer"],
        priority: "Normal",
        projectProbability: 80,
        customerInterestGrade: "A",
        dueDate,
        requirement: "TEST ONLY customer requirement",
        scopeSummary: "TEST ONLY requested scope",
        siteLocation: "TEST ONLY factory",
      },
      201,
    );
    return { customer, inquiry, dueDate };
  }
  // Project creation needs the inquiry's CRM opportunity WON; mark the linked one, or link a new one.
  const markOrderWon = (inquiry: string) =>
    run(`DECLARE @inquiry bigint=(${inquiry}); DECLARE @owner bigint=(SELECT created_by FROM dbo.inquiries WHERE id=@inquiry);
    IF EXISTS(SELECT 1 FROM dbo.inquiries WHERE id=@inquiry AND opportunity_id IS NOT NULL)
      UPDATE o SET stage=N'WON',won_on=COALESCE(o.won_on,CONVERT(date,SYSUTCDATETIME())),won_reference=COALESCE(o.won_reference,N'TEST ONLY PO')
      FROM dbo.crm_opportunities o JOIN dbo.inquiries i ON i.opportunity_id=o.id WHERE i.id=@inquiry;
    ELSE BEGIN
      INSERT dbo.crm_opportunities(opportunity_no,name,customer_id,sales_owner_id,stage,won_on,won_reference,created_by,updated_by)
      SELECT N'OPP-TEST-'+CONVERT(nvarchar(20),id),LEFT(project_name,300),customer_id,@owner,N'WON',CONVERT(date,SYSUTCDATETIME()),N'TEST ONLY PO',@owner,@owner FROM dbo.inquiries WHERE id=@inquiry;
      UPDATE dbo.inquiries SET opportunity_id=SCOPE_IDENTITY() WHERE id=@inquiry;
    END;`);
  async function approveEstimate(inquiryId: number, dueDate: string) {
    markOrderWon(String(inquiryId));
    let estimate = await api("engineer", "POST", "/api/v1/estimates", { inquiryId, ownerId: actors["handover-engineer"], contingencyRate: 5, dueDate }, 201);
    const manhour = await api(
      "engineer",
      "POST",
      `/api/v1/estimates/${estimate.id}/manhour-lines`,
      {
        estimateRowVersion: estimate.rowVersion,
        package: "TEST ONLY engineering",
        activity: "TEST ONLY design and implementation",
        department: "Engineering",
        level: "Engineer",
        costType: "Engineering",
        provider: "Internal",
        supplierId: null,
        quotationNumber: null,
        priceDate: null,
        engineers: 1,
        manDays: 1,
        hoursPerDay: 8,
        dailyRate: 0,
        ownerId: actors["handover-engineer"],
        remark: "TEST ONLY complete flow",
      },
      201,
    );
    estimate = { ...estimate, rowVersion: manhour.estimateRowVersion };
    // Approval requires every cost line, contingency included, to carry an ERP category; assign the unmapped ones as a reviewer would.
    const erpSummary = await api("engineer", "GET", `/api/v1/estimates/${estimate.id}/erp-summary`);
    const unmapped = erpSummary.lines.filter((line: { erpCategory: string }) => line.erpCategory === "Unmapped");
    if (unmapped.length) {
      const mapped = await api("engineer", "PUT", `/api/v1/estimates/${estimate.id}/erp-mappings`, {
        estimateRowVersion: estimate.rowVersion,
        mappings: unmapped.map((line: { sourceType: string; sourceId: number | null; mappingRowVersion: string | null }) => ({
          sourceType: line.sourceType,
          sourceId: line.sourceId,
          erpCategory: "Service",
          mappingRowVersion: line.mappingRowVersion,
        })),
      });
      assert.equal(mapped.erpSummary.unmapped.lineCount, 0);
      estimate = { ...estimate, rowVersion: mapped.estimateRowVersion };
    }
    estimate = await api("engineer", "POST", `/api/v1/estimates/${estimate.id}/submit`, { rowVersion: estimate.rowVersion, comment: "TEST ONLY ready for review" });
    estimate = await api("manager", "POST", `/api/v1/estimates/${estimate.id}/approve`, { rowVersion: estimate.rowVersion, comment: "TEST ONLY approved" });
    return estimate;
  }
  const today = new Date().toISOString().slice(0, 10);
  const projectBody = (estimateId: number, dueDate: string) => ({
    estimateId,
    projectNumber: `PJ-CARRY-${estimateId}`,
    purchaseOrderNumber: `TEST-PO-${estimateId}`,
    purchaseOrderDate: today,
    managerId: actors["handover-manager"],
    leadEngineerId: actors["handover-engineer"],
    startDate: today,
    targetDelivery: dueDate,
    site: "TEST ONLY factory",
  });

  // Start with the real Inquiry APIs and upload the customer's original files.
  const main = await createInquiry("TEST ONLY complete handover");
  const drawingBytes = Buffer.from("TEST ONLY customer drawing revision A\n");
  const specificationBytes = Buffer.from("TEST ONLY equipment specification\n");
  await upload("sales", `/api/v1/inquiries/${main.inquiry.id}/attachments`, "customer-layout.txt", drawingBytes, { category: "Drawing" });
  await upload("sales", `/api/v1/inquiries/${main.inquiry.id}/attachments`, "equipment-specification.txt", specificationBytes, { category: "Specification" });

  // Create the linked intake and visit through their public APIs. Synthetic SQL only
  // advances execution prerequisites so this focused test does not duplicate scheduling UAT.
  const visitTypeId = Number((await database.query<{ id: number }>("SELECT TOP(1) id FROM dbo.visit_types WHERE code=N'HANDOVER-CI'")).recordset[0]!.id);
  const skillId = Number((await database.query<{ id: number }>("SELECT TOP(1) id FROM dbo.visit_skills WHERE code=N'HANDOVER-SKILL'")).recordset[0]!.id);
  const scheduledStart = new Date(Date.now() + 60 * 86_400_000);
  scheduledStart.setUTCHours(2, 0, 0, 0);
  const scheduledEnd = new Date(scheduledStart.getTime() + 4 * 3_600_000);
  const intake = await api(
    "sales",
    "POST",
    "/api/v1/sales-intakes/",
    {
      customerId: main.customer.id,
      salesOwnerId: actors["handover-sales"],
      subject: "TEST ONLY linked intake",
      priority: "Normal",
      source: "Email",
      requestDate: today,
      relatedInquiryId: main.inquiry.id,
      contact: {
        contactChannel: "Email",
        siteName: "TEST ONLY factory",
        siteAddress: "TEST ONLY industrial estate",
        contactName: "TEST ONLY contact",
        contactPhone: "0000000000",
        contactEmail: "handover@test.invalid",
      },
      requirement: {
        problemStatement: "TEST ONLY inspect customer site before estimating",
        desiredCapability: "TEST ONLY verified design",
        expectedResult: "TEST ONLY enough verified information for a complete estimate",
        expectedScope: "TEST ONLY survey scope",
      },
      machine: {
        machineName: "TEST ONLY station",
        machineModel: "CI-1",
        existingSystem: "TEST ONLY manual station",
        safetyRequirement: "TEST ONLY standard PPE",
        siteAccessRequirement: "TEST ONLY register at reception",
      },
      visitTypeIds: [visitTypeId],
      skillIds: [skillId],
      windows: [{ startsAt: scheduledStart.toISOString(), endsAt: scheduledEnd.toISOString(), preference: 1 }],
    },
    201,
  );
  const intakeId = Number(intake.id);
  const intakeBytes = Buffer.from("TEST ONLY linked RFQ from sales intake\n");
  await upload("sales", `/api/v1/sales-intakes/${intakeId}/attachments`, "customer-rfq.txt", intakeBytes, { category: "Customer RFQ", description: "TEST ONLY original RFQ" });
  const intakeDetail = await api("sales", "GET", `/api/v1/sales-intakes/${intakeId}`);
  const intakeSubmitted = await api("sales", "POST", `/api/v1/sales-intakes/${intakeId}/status`, {
    status: "Pending Technical Review",
    reason: "TEST ONLY ready",
    rowVersion: intakeDetail.rowVersion,
  });
  const intakeReviewed = await api("manager", "POST", `/api/v1/sales-intakes/${intakeId}/review`, {
    decision: "Ready to Schedule",
    comment: "TEST ONLY sufficient information",
    engineerCount: 1,
    estimatedDurationMinutes: 240,
    skillIds: [skillId],
    rowVersion: intakeSubmitted.rowVersion,
  });
  assert.equal(intakeReviewed.status, "Ready to Schedule");
  const visit = await api(
    "manager",
    "POST",
    "/api/v1/site-visits/",
    { intakeId, visitTypeId, scheduledStart: scheduledStart.toISOString(), scheduledEnd: scheduledEnd.toISOString(), requiredEngineerCount: 1 },
    201,
  );
  const visitId = Number(visit.id);
  let visitDetail = await api("manager", "GET", `/api/v1/site-visits/${visitId}`);
  const assigned = await api("manager", "POST", `/api/v1/site-visits/${visitId}/assignments`, {
    engineerId: actors["handover-engineer"],
    assignmentRole: "Lead Engineer",
    rowVersion: visitDetail.rowVersion,
  });
  visitDetail = await api("engineer", "GET", `/api/v1/site-visits/${visitId}`);
  const assignment = visitDetail.assignments.find((row: { id: number }) => row.id === assigned.assignmentId);
  await api("engineer", "POST", `/api/v1/site-visits/${visitId}/assignments/${assigned.assignmentId}/response`, {
    response: "Accepted",
    note: "TEST ONLY accepted",
    rowVersion: assignment.rowVersion,
  });
  visitDetail = await api("manager", "GET", `/api/v1/site-visits/${visitId}`);
  const pendingEngineer = await api("manager", "POST", `/api/v1/site-visits/${visitId}/status`, { status: "Pending Engineer Confirmation", reason: "", rowVersion: visitDetail.rowVersion });
  const pendingCustomer = await api("manager", "POST", `/api/v1/site-visits/${visitId}/status`, { status: "Pending Customer Confirmation", reason: "", rowVersion: pendingEngineer.rowVersion });
  const confirmedByCustomer = await api("sales", "POST", `/api/v1/site-visits/${visitId}/confirmations`, {
    party: "Customer",
    outcome: "Confirmed",
    channel: "Email",
    confirmedByName: "TEST ONLY customer",
    confirmedAt: new Date().toISOString(),
    rowVersion: pendingCustomer.rowVersion,
  });
  const confirmed = await api("manager", "POST", `/api/v1/site-visits/${visitId}/status`, { status: "Confirmed", reason: "", rowVersion: confirmedByCustomer.rowVersion });
  const checkedIn = await api("engineer", "POST", `/api/v1/site-visits/${visitId}/check-in`, {
    actualAttendees: "TEST ONLY engineer",
    customerAttendees: "TEST ONLY customer",
    locationConsentGiven: false,
    latitude: null,
    longitude: null,
    rowVersion: confirmed.rowVersion,
  });
  assert.equal(checkedIn.status, "In Progress");
  const photoBytes = Buffer.from("TEST ONLY synthetic site photo bytes\n");
  await upload("engineer", `/api/v1/site-visits/${visitId}/attachments`, "site-photo.txt", photoBytes, { category: "Photo", description: "TEST ONLY site evidence" });
  visitDetail = await api("engineer", "GET", `/api/v1/site-visits/${visitId}`);
  const checkedOut = await api("engineer", "POST", `/api/v1/site-visits/${visitId}/check-out`, { executionNote: "TEST ONLY completed survey", rowVersion: visitDetail.rowVersion });
  assert.equal(checkedOut.status, "Report Pending");
  visitDetail = await api("engineer", "GET", `/api/v1/site-visits/${visitId}`);
  const reportVersion = visitDetail.report.rowVersion;
  const reportNumber = visitDetail.report.number;
  let report = await api("engineer", "PUT", `/api/v1/site-visits/${visitId}/report`, {
    rowVersion: reportVersion,
    visitSummary: "TEST ONLY completed site visit and verified actual conditions.",
    customerRequirement: "TEST ONLY automate the production station.",
    existingCondition: "TEST ONLY manual process.",
    proposedScope: "TEST ONLY panel and controls.",
    engineerConclusion: "TEST ONLY solution is feasible and ready for estimating.",
  });
  report = await api("engineer", "POST", `/api/v1/site-visits/${visitId}/report/submit`, { rowVersion: report.rowVersion });
  report = await api("manager", "POST", `/api/v1/site-visits/${visitId}/report/review`, { rowVersion: report.rowVersion, decision: "Approved", comment: "TEST ONLY approved report" });
  assert.equal(report.status, "Approved");

  // An unrelated Inquiry has a similarly named file and must never bleed into this Project.
  const unrelated = await createInquiry("TEST ONLY unrelated handover");
  await upload("sales", `/api/v1/inquiries/${unrelated.inquiry.id}/attachments`, "unrelated-secret.txt", Buffer.from("TEST ONLY unrelated confidential bytes\n"), { category: "Drawing" });

  const estimate = await approveEstimate(Number(main.inquiry.id), main.dueDate);
  const inquiryUrl = `/api/v1/inquiries/${main.inquiry.id}`;
  const inquiryBefore = await api("sales", "GET", inquiryUrl);
  const newType = inquiryBefore.projectType === "Software" ? "IoT" : "Software";
  const typeEdit = { projectType: newType, rowVersion: inquiryBefore.rowVersion };
  const typeAfter = await api("sales", "PUT", `${inquiryUrl}/project-type`, typeEdit);
  assert.equal(typeAfter.projectType, newType);
  assert.notEqual(typeAfter.rowVersion, inquiryBefore.rowVersion);
  assert.equal((await api("sales", "PUT", `${inquiryUrl}/project-type`, typeEdit, 409)).code, "concurrency_conflict");
  assert.deepEqual(await api("sales", "PUT", `${inquiryUrl}/project-type`, { projectType: newType, rowVersion: typeAfter.rowVersion }), typeAfter);
  assert.equal((await api("sales", "GET", inquiryUrl)).projectType, newType);
  const approvedType = (await database.query<{ project_type: string; status: string }>(`SELECT project_type,status FROM dbo.estimates WHERE id=${Number(estimate.id)}`)).recordset[0]!;
  assert.deepEqual(approvedType, { project_type: inquiryBefore.projectType, status: "Approved" });
  // Created with its plan, the way the Create project form sends it: the Master Plan headings, the team's tasks and their functions under them.
  const planDay = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const sales = actors["handover-sales"]!,
    engineer = actors["handover-engineer"]!;
  const created = await api(
    "admin",
    "POST",
    "/api/v1/projects",
    {
      ...projectBody(estimate.id, main.dueDate),
      masterPlan: [
        { name: "Kick-off meeting", start: planDay(3), finish: planDay(3) },
        {
          name: "TEST ONLY Software development",
          start: planDay(4),
          finish: planDay(30),
          tasks: [
            {
              name: "TEST ONLY Web App WMS",
              userId: sales,
              start: planDay(4),
              finish: planDay(20),
              planManDays: 12.5,
              functions: [{ name: "TEST ONLY Inbound" }, { name: "TEST ONLY Outbound", userId: engineer, start: planDay(10), finish: planDay(12) }],
            },
          ],
        },
        { name: "Go Live", start: planDay(40), finish: planDay(45) },
      ],
    },
    201,
  );
  assert.equal(created.number, `PJ-CARRY-${estimate.id}`);
  const header = (
    await database.query<{ start_date: Date; target_delivery: Date; project_type: string }>(`SELECT start_date,target_delivery,project_type FROM dbo.projects WHERE id=${Number(created.id)}`)
  ).recordset[0]!;
  assert.equal(header.project_type, newType);
  assert.deepEqual([header.start_date.toISOString().slice(0, 10), header.target_delivery.toISOString().slice(0, 10)], [planDay(3), planDay(45)]);
  assert.equal(
    (await database.query(`SELECT user_id FROM dbo.project_members WHERE project_id=${Number(created.id)} AND user_id IN(${sales},${engineer})`)).recordset.length,
    2,
    "everyone on the team plan is on the project",
  );
  type PlanRow = {
    id: number;
    name: string;
    kind: string;
    visibility: string;
    planStart: string | null;
    planFinish: string | null;
    storedPlanStart: string | null;
    planDays: number;
    planManDays: number;
    pics: Array<{ id: number }>;
    children: PlanRow[];
  };
  const schedule = await api("manager", "GET", `/api/v1/projects/${created.id}/schedule`);
  const headings = schedule.tasks as PlanRow[];
  // Each heading shows the rows under it; its own dates stay the customer's.
  assert.deepEqual(
    headings.map((row) => [row.name, row.kind, row.visibility, row.planStart, row.planFinish]),
    [
      ["Kick-off meeting", "phase", "Customer", planDay(3), planDay(3)],
      ["TEST ONLY Software development", "phase", "Customer", planDay(4), planDay(20)],
      ["Go Live", "phase", "Customer", planDay(40), planDay(45)],
    ],
  );
  assert.deepEqual([headings[1]!.storedPlanStart, headings[1]!.planDays], [planDay(4), 27]);
  const web = headings[1]!.children[0]!;
  assert.deepEqual([web.name, web.kind, web.visibility, web.planManDays, web.pics.map((pic) => pic.id)], ["TEST ONLY Web App WMS", "task", "Internal", 12.5, [sales]]);
  // A function without its own member or dates has its task's.
  assert.deepEqual(
    web.children.map((row) => [row.name, row.planStart, row.planFinish, row.pics.map((pic) => pic.id)]),
    [
      ["TEST ONLY Inbound", planDay(4), planDay(20), [sales]],
      ["TEST ONLY Outbound", planDay(10), planDay(12), [engineer]],
    ],
  );
  checks += 6;
  // Edit project sends the plan back as it shows it. Changing the dates of a task that takes them from its functions is refused;
  // renaming a heading, adding one, dropping a function and adding one without dates or member goes through.
  const editPlan = (webStart: string) => ({
    rowVersion: created.rowVersion,
    scheduleVersion: schedule.scheduleVersion,
    masterPlan: [
      { id: headings[0]!.id, name: "Kick-off meeting with the customer", start: planDay(3), finish: planDay(3) },
      {
        id: headings[1]!.id,
        name: headings[1]!.name,
        start: planDay(4),
        finish: planDay(30),
        tasks: [
          {
            id: web.id,
            name: web.name,
            userId: sales,
            start: webStart,
            finish: planDay(20),
            planManDays: 12.5,
            functions: [{ id: web.children[0]!.id, name: "TEST ONLY Inbound", userId: sales, start: planDay(4), finish: planDay(20) }, { name: "TEST ONLY Picking" }],
          },
        ],
      },
      { name: "TEST ONLY FAT", start: planDay(32), finish: planDay(33) },
      { id: headings[2]!.id, name: "Go Live", start: planDay(40), finish: planDay(45) },
    ],
  });
  assert.equal((await api("manager", "PUT", `/api/v1/projects/${created.id}`, editPlan(planDay(5)), 409)).code, "schedule_rollup_plan_derived");
  await api("manager", "PUT", `/api/v1/projects/${created.id}`, editPlan(planDay(4)));
  const editedPlan = await api("manager", "GET", `/api/v1/projects/${created.id}/schedule`);
  const edited = editedPlan.tasks as PlanRow[];
  assert.deepEqual(
    edited.map((row) => row.name),
    ["Kick-off meeting with the customer", "TEST ONLY Software development", "TEST ONLY FAT", "Go Live"],
  );
  assert.deepEqual(
    edited[1]!.children[0]!.children.map((row) => [row.name, row.planStart, row.planFinish, row.pics.map((pic) => pic.id)]),
    [
      ["TEST ONLY Inbound", planDay(4), planDay(20), [sales]],
      ["TEST ONLY Picking", planDay(4), planDay(20), [sales]],
    ],
  );
  assert.ok((await database.query(`SELECT 1 FROM dbo.schedule_tasks WHERE id=${Number(web.children[1]!.id)} AND deleted_at IS NOT NULL`)).recordset[0], "the dropped function is removed");
  checks += 3;
  // The plan's + on a row: a task goes in place, before the sibling named in beforeId (a member is optional since 2026-11-24).
  const insertBody = (picUserIds: number[]) => ({
    scheduleVersion: editedPlan.scheduleVersion,
    parentId: edited[1]!.id,
    beforeId: edited[1]!.children[0]!.id,
    sortOrder: 0,
    kind: "task",
    name: "TEST ONLY Design review",
    isMilestone: false,
    visibility: "Internal",
    planStart: planDay(9),
    planDays: 1,
    startMode: "manual",
    predecessorId: null,
    lagDays: 0,
    picUserIds,
    picExternal: "",
    planManDays: 0,
  });
  await api("manager", "POST", `/api/v1/projects/${created.id}/schedule/tasks`, insertBody([engineer]), 201);
  const inserted = (await api("manager", "GET", `/api/v1/projects/${created.id}/schedule`)).tasks as PlanRow[];
  assert.deepEqual(
    inserted[1]!.children.map((row) => row.name),
    ["TEST ONLY Design review", "TEST ONLY Web App WMS"],
  );
  checks += 2;
  // Migration 098 converts a plan built the old way: the Master Plan's rows become headings (one with progress keeps its place
  // under a heading of its name), a bare top-level row becomes a heading, and the Team plan and an assigned top-level row wait
  // under the unsorted heading for the project manager.
  run(`DECLARE @p bigint=${Number(created.id)}, @a bigint=${actors["handover-admin"]}, @s bigint=${sales}, @m bigint, @t bigint;
    DECLARE @row TABLE(id bigint);
    INSERT dbo.schedule_tasks(project_id,parent_id,sort_order,kind,name,is_milestone,origin,created_by,visibility,plan_start,plan_days,start_mode,lag_days,pic_external,plan_man_days,updated_by)
      VALUES(@p,NULL,50,N'phase',N'Master Plan',0,N'PM',@a,N'Customer',NULL,1,N'manual',0,N'',0,@a); SET @m=SCOPE_IDENTITY();
    INSERT dbo.schedule_tasks(project_id,parent_id,sort_order,kind,name,is_milestone,origin,created_by,visibility,plan_start,plan_days,start_mode,lag_days,pic_external,plan_man_days,updated_by)
      VALUES(@p,@m,1,N'task',N'TEST ONLY Old FAT',1,N'PM',@a,N'Customer','${planDay(50)}',1,N'manual',0,N'',0,@a);
    INSERT dbo.schedule_tasks(project_id,parent_id,sort_order,kind,name,is_milestone,origin,created_by,visibility,plan_start,plan_days,start_mode,lag_days,pic_external,plan_man_days,updated_by,status,percent_done,actual_start)
      VALUES(@p,@m,2,N'task',N'TEST ONLY Old design',0,N'PM',@a,N'Customer','${planDay(5)}',5,N'manual',0,N'',0,@a,N'In Progress',20,'${planDay(5)}');
    INSERT dbo.schedule_tasks(project_id,parent_id,sort_order,kind,name,is_milestone,origin,created_by,visibility,plan_start,plan_days,start_mode,lag_days,pic_external,plan_man_days,updated_by)
      VALUES(@p,NULL,60,N'phase',N'Team plan',0,N'PM',@a,N'Internal',NULL,1,N'manual',0,N'',0,@a); SET @t=SCOPE_IDENTITY();
    INSERT dbo.schedule_tasks(project_id,parent_id,sort_order,kind,name,is_milestone,origin,created_by,visibility,plan_start,plan_days,start_mode,lag_days,pic_external,plan_man_days,updated_by)
      OUTPUT inserted.id INTO @row VALUES(@p,@t,1,N'task',N'TEST ONLY Old wiring',0,N'PM',@a,N'Internal','${planDay(6)}',3,N'manual',0,N'',2,@a);
    INSERT dbo.schedule_tasks(project_id,parent_id,sort_order,kind,name,is_milestone,origin,created_by,visibility,plan_start,plan_days,start_mode,lag_days,pic_external,plan_man_days,updated_by)
      VALUES(@p,NULL,70,N'task',N'TEST ONLY Old main row',0,N'PM',@a,N'Internal','${planDay(7)}',1,N'manual',0,N'',0,@a);
    INSERT dbo.schedule_tasks(project_id,parent_id,sort_order,kind,name,is_milestone,origin,created_by,visibility,plan_start,plan_days,start_mode,lag_days,pic_external,plan_man_days,updated_by)
      OUTPUT inserted.id INTO @row VALUES(@p,NULL,80,N'task',N'TEST ONLY Old assigned row',0,N'PM',@a,N'Internal','${planDay(8)}',1,N'manual',0,N'',0,@a);
    INSERT dbo.schedule_task_pics(task_id,user_id) SELECT id,@s FROM @row;
    EXEC dbo.usp_schedule_convert_to_headings @project_id=@p;`);
  const converted = (await api("manager", "GET", `/api/v1/projects/${created.id}/schedule`)).tasks as PlanRow[];
  assert.deepEqual(
    converted.map((row) => [row.name, row.kind]),
    [
      ["Kick-off meeting with the customer", "phase"],
      ["TEST ONLY Software development", "phase"],
      ["TEST ONLY FAT", "phase"],
      ["Go Live", "phase"],
      ["TEST ONLY Old FAT", "phase"],
      ["TEST ONLY Old design", "phase"],
      ["TEST ONLY Old main row", "phase"],
      ["ยังไม่จัดหัวข้อ", "phase"],
    ],
  );
  const byName = new Map(converted.map((row) => [row.name, row]));
  assert.deepEqual([byName.get("TEST ONLY Old FAT")!.visibility, byName.get("TEST ONLY Old FAT")!.storedPlanStart, byName.get("TEST ONLY Old FAT")!.children.length], ["Customer", planDay(50), 0]);
  assert.deepEqual(
    byName.get("TEST ONLY Old design")!.children.map((row) => [row.name, row.kind, row.planStart]),
    [["TEST ONLY Old design", "task", planDay(5)]],
  );
  assert.deepEqual(
    byName.get("ยังไม่จัดหัวข้อ")!.children.map((row) => [row.name, row.pics.map((pic) => pic.id)]),
    [
      ["TEST ONLY Old wiring", [sales]],
      ["TEST ONLY Old assigned row", [sales]],
    ],
  );
  assert.equal((await database.query(`SELECT 1 FROM dbo.schedule_tasks WHERE project_id=${Number(created.id)} AND name IN(N'Master Plan',N'Team plan') AND deleted_at IS NULL`)).recordset.length, 0);
  checks += 5;
  // The ERP number stays with its project: a second project cannot reuse it.
  const reuse = await approveEstimate(Number(unrelated.inquiry.id), unrelated.dueDate);
  const refused = await api("admin", "POST", "/api/v1/projects", { ...projectBody(reuse.id, unrelated.dueDate), projectNumber: created.number.toLowerCase() }, 409);
  assert.equal(refused.code, "project_number_taken");
  assert.equal((await database.query(`SELECT id FROM dbo.projects WHERE estimate_id=${Number(reuse.id)}`)).recordset.length, 0);
  // A project registered under the placeholder (PJ000000) takes the ERP's number in Edit project once the ERP issues it;
  // a taken number is refused, and a real number stays.
  const placeholder = await api("admin", "POST", "/api/v1/projects", { ...projectBody(reuse.id, unrelated.dueDate), projectNumber: "PJ000000" }, 201);
  assert.equal(placeholder.number, "PJ000000");
  const versionOf = async (id: number) =>
    Buffer.from((await database.query<{ row_version: Buffer }>(`SELECT row_version FROM dbo.projects WHERE id=${id}`)).recordset[0]!.row_version).toString("base64");
  const renumber = (projectNumber: string, expected = 200) =>
    versionOf(Number(placeholder.id)).then((rowVersion) => api("manager", "PUT", `/api/v1/projects/${placeholder.id}`, { rowVersion, projectNumber }, expected));
  assert.equal((await renumber(created.number, 409)).code, "project_number_taken");
  assert.equal((await renumber("pj-carry-erp")).number, "PJ-CARRY-ERP");
  assert.equal((await database.query<{ project_no: string }>(`SELECT project_no FROM dbo.projects WHERE id=${Number(placeholder.id)}`)).recordset[0]!.project_no, "PJ-CARRY-ERP");
  assert.equal((await renumber("PJ-CARRY-OTHER", 409)).code, "project_number_fixed");
  // The ERP project search answers without the ERP link on this server.
  assert.deepEqual(await api("manager", "GET", "/api/v1/erp/projects?q=PJ26"), { enabled: false, projects: [] });
  checks += 5;
  assert.equal(created.folderMetadataCreated, 15);
  assert.equal(created.documentsTransferred, 7);
  const folders = (
    await database.query<{ folder_code: string; storage_key: string }>(`SELECT folder_code,storage_key FROM dbo.project_folders WHERE project_id=${Number(created.id)} ORDER BY folder_code`)
  ).recordset;
  assert.equal(folders.length, 15);
  for (const folder of folders) {
    const code = folder.folder_code.trim();
    assert.equal(folder.storage_key, `projects/${created.id}/${code}`);
    assert.ok(existsSync(resolve(storageRoot, folder.storage_key)), `physical folder ${code} was not created`);
  }

  const listedDocs = await api("engineer", "GET", `/api/v1/projects/${created.id}/documents`);
  assert.equal(listedDocs.length, 7);
  await api("outsider", "GET", `/api/v1/projects/${created.id}/documents`, undefined, 403);

  const docs = (
    await database.query<{ folder_code: string; name: string; size_bytes: number; storage_key: string; provider_etag: string; remark: string }>(
      `SELECT folder_code,name,size_bytes,storage_key,provider_etag,remark FROM dbo.project_docs WHERE project_id=${Number(created.id)} AND deleted_at IS NULL ORDER BY id`,
    )
  ).recordset;
  assert.equal(docs.length, 7);
  assert.deepEqual(
    Object.fromEntries(
      docs.filter((doc) => ["customer-layout.txt", "equipment-specification.txt", "customer-rfq.txt", "site-photo.txt"].includes(doc.name)).map((doc) => [doc.name, doc.folder_code.trim()]),
    ),
    {
      "customer-layout.txt": "02",
      "equipment-specification.txt": "06",
      "customer-rfq.txt": "06",
      "site-photo.txt": "13",
    },
  );
  const expectedBytes = new Map([
    ["customer-layout.txt", drawingBytes],
    ["equipment-specification.txt", specificationBytes],
    ["customer-rfq.txt", intakeBytes],
    ["site-photo.txt", photoBytes],
  ]);
  for (const doc of docs) {
    const copied = readFileSync(resolve(storageRoot, doc.storage_key));
    assert.equal(copied.byteLength, Number(doc.size_bytes));
    assert.match(doc.provider_etag, /^[a-f0-9]{64}$/);
    const expected = expectedBytes.get(doc.name);
    if (expected) assert.deepEqual(copied, expected);
    assert.match(doc.remark, /^Source: /);
  }
  assert.equal(docs.filter((doc) => doc.folder_code.trim() === "03" && /summary\.txt$/.test(doc.name)).length, 1);
  assert.equal(docs.filter((doc) => doc.folder_code.trim() === "06" && /requirements\.txt$/.test(doc.name)).length, 1);
  assert.equal(docs.filter((doc) => doc.folder_code.trim() === "10" && doc.name === `${reportNumber}-R0.txt`).length, 1);
  assert.ok(docs.some((doc) => /Source: Inquiry /.test(doc.remark) && /attachment/.test(doc.remark)));
  assert.ok(docs.some((doc) => doc.remark.includes(`Source: SalesIntake ${intake.number}`)));
  assert.ok(docs.some((doc) => doc.remark.includes(`Source: SiteVisit ${visit.number}`)));
  assert.ok(docs.some((doc) => doc.remark.includes(`Source: SiteVisitReport ${reportNumber} revision 0`)));
  assert.ok(!docs.some((doc) => doc.name === "unrelated-secret.txt" || doc.remark.includes(unrelated.inquiry.number)));
  const drawingDoc = listedDocs.find((doc: { fileName: string }) => doc.fileName === "customer-layout.txt");
  const download = await app.inject({ method: "GET", url: `/api/v1/projects/${created.id}/documents/${drawingDoc.id}/content`, headers: { "x-dev-user-id": "handover-engineer" } });
  assert.equal(download.statusCode, 200, download.body);
  checks++;
  assert.deepEqual(download.rawPayload, drawingBytes);
  const deniedDownload = await app.inject({ method: "GET", url: `/api/v1/projects/${created.id}/documents/${drawingDoc.id}/content`, headers: { "x-dev-user-id": "handover-outsider" } });
  assert.equal(deniedDownload.statusCode, 403, deniedDownload.body);
  checks++;

  // A changed source is rejected atomically: no Project metadata or copied file survives.
  const corrupt = await createInquiry("TEST ONLY corrupt handover");
  const corruptUpload = await upload("sales", `/api/v1/inquiries/${corrupt.inquiry.id}/attachments`, "corrupt-source.txt", Buffer.from("ORIGINAL"), { category: "Drawing" });
  const corruptSource = (await database.query<{ storage_key: string }>(`SELECT storage_key FROM dbo.inquiry_attachments WHERE id=${Number(corruptUpload.id)}`)).recordset[0]!;
  writeFileSync(resolve(storageRoot, corruptSource.storage_key), Buffer.from("TAMPERED"));
  const corruptEstimate = await approveEstimate(Number(corrupt.inquiry.id), corrupt.dueDate);
  const beforeProjectCount = Number((await database.query<{ total: number }>("SELECT COUNT(*) total FROM dbo.projects")).recordset[0]!.total);
  const beforeDocCount = Number((await database.query<{ total: number }>("SELECT COUNT(*) total FROM dbo.project_docs")).recordset[0]!.total);
  const beforeFiles = filesBelow(resolve(storageRoot, "projects")).sort();
  const failed = await api("admin", "POST", "/api/v1/projects", projectBody(corruptEstimate.id, corrupt.dueDate), 409);
  assert.equal(failed.code, "document_integrity_failed");
  assert.equal(Number((await database.query<{ total: number }>("SELECT COUNT(*) total FROM dbo.projects")).recordset[0]!.total), beforeProjectCount);
  assert.equal(Number((await database.query<{ total: number }>("SELECT COUNT(*) total FROM dbo.project_docs")).recordset[0]!.total), beforeDocCount);
  assert.deepEqual(filesBelow(resolve(storageRoot, "projects")).sort(), beforeFiles);

  // Attachments that failed scanning block handover instead of disappearing silently.
  const blocked = await createInquiry("TEST ONLY blocked scan handover");
  const blockedIntake = await api(
    "sales",
    "POST",
    "/api/v1/sales-intakes/",
    {
      customerId: blocked.customer.id,
      salesOwnerId: actors["handover-sales"],
      subject: "TEST ONLY blocked attachment",
      priority: "Normal",
      source: "Email",
      requestDate: today,
      relatedInquiryId: blocked.inquiry.id,
      contact: { contactChannel: "Email" },
      requirement: {},
      machine: {},
      visitTypeIds: [],
      skillIds: [],
      windows: [],
    },
    201,
  );
  const blockedUpload = await upload("sales", `/api/v1/sales-intakes/${blockedIntake.id}/attachments`, "scan-failed.txt", Buffer.from("TEST ONLY scanner failure\n"), { category: "Other" });
  run(`UPDATE dbo.sales_intake_attachments SET scan_status=N'Failed' WHERE id=${Number(blockedUpload.id)};`);
  const blockedEstimate = await approveEstimate(Number(blocked.inquiry.id), blocked.dueDate);
  const beforeBlockedFiles = filesBelow(resolve(storageRoot, "projects")).sort();
  const blockedResponse = await api("admin", "POST", "/api/v1/projects", projectBody(blockedEstimate.id, blocked.dueDate), 409);
  assert.equal(blockedResponse.code, "handover_document_not_ready");
  assert.equal(Number((await database.query<{ total: number }>("SELECT COUNT(*) total FROM dbo.projects")).recordset[0]!.total), beforeProjectCount);
  assert.equal(Number((await database.query<{ total: number }>("SELECT COUNT(*) total FROM dbo.project_docs")).recordset[0]!.total), beforeDocCount);
  assert.deepEqual(filesBelow(resolve(storageRoot, "projects")).sort(), beforeBlockedFiles);

  console.log(
    `Project document carryover SQL integration passed: ${checks} API checks; complete Inquiry/visit/report/estimate/Project flow, byte integrity, provenance, isolation and rollback cleanup.`,
  );
} finally {
  if (application) {
    await application.app.close();
    await application.database.close();
  }
  assert.match(name, /^IoTTeamCenter_HandoverCI_[a-f0-9]{32}$/);
  execFileSync(
    "sqlcmd",
    [...sqlArgs, "-d", "master", "-Q", `IF DB_ID(N'${name}') IS NOT NULL BEGIN ALTER DATABASE [${name}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${name}]; END;`],
    sqlTest.sqlcmdOptions,
  );
  rmSync(storageRoot, { recursive: true, force: true });
}
