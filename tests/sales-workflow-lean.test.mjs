import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ASSIGNMENT_GROUPS, assignmentGroup, visitNextStep, visitRowAction } from "../lib/sales-work-lists.ts";

// Sales lean 2026-11-28: the eight Sales screens, find-and-act first, every count the filter it names, Back keeps the list.
const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");

test("a visit's next step and the coordinator's one row action follow its status", () => {
  const visit = (status, extra = {}) => ({ status, engineerNames: "", engineerConfirmed: false, customerConfirmed: false, ...extra });
  assert.equal(visitNextStep(visit("Tentative")), "assign");
  assert.equal(visitNextStep(visit("Tentative", { engineerNames: "Krit" })), "confirm");
  assert.equal(visitNextStep(visit("Report Pending")), "report");
  assert.equal(visitNextStep(visit("Something new")), "open");
  // Only a coordinator (visit.schedule), and only while the visit is being prepared.
  assert.equal(visitRowAction(visit("Tentative"), false), null);
  assert.equal(visitRowAction(visit("Tentative"), true), "assignment");
  assert.equal(visitRowAction(visit("Tentative", { engineerNames: "Krit" }), true), "schedule");
  assert.equal(visitRowAction(visit("Confirmed", { engineerNames: "Krit", engineerConfirmed: true, customerConfirmed: true }), true), null);
  assert.equal(visitRowAction(visit("In Progress", { engineerNames: "Krit" }), true), null);
  assert.equal(visitRowAction(visit("Completed"), true), null);
});

test("each assignment shows under one group, the most pressing first", () => {
  const day = (moment) => moment.slice(0, 10);
  const row = (assignmentStatus, scheduledStart, reportSlaState = "not_applicable") => ({ assignmentStatus, scheduledStart, reportSlaState });
  assert.deepEqual([...ASSIGNMENT_GROUPS], ["answer", "today", "report", "upcoming", "other"]);
  assert.equal(assignmentGroup(row("Proposed", "2026-11-28T02:00:00Z", "overdue"), "2026-11-28", day), "answer");
  assert.equal(assignmentGroup(row("Accepted", "2026-11-28T02:00:00Z", "overdue"), "2026-11-28", day), "today");
  assert.equal(assignmentGroup(row("Accepted", "2026-11-20T02:00:00Z", "due_soon"), "2026-11-28", day), "report");
  assert.equal(assignmentGroup(row("Accepted", "2026-12-01T02:00:00Z"), "2026-11-28", day), "upcoming");
  assert.equal(assignmentGroup(row("Declined", null), "2026-11-28", day), "other");
});

test("the CRM overview leads with the follow-ups due soonest, and its counts are shortcuts to the same list", async () => {
  const pages = await read("app/system/tomas-ui/CrmPages.tsx");
  const overview = pages.slice(pages.indexOf("function CrmOverview("), pages.indexOf("/** The period of the deal views"));
  assert.ok(overview.length > 500, "CrmOverview found");
  assert.match(pages, /view === "crm-dashboard" \? \(\s*<CrmOverview options=\{options\.data \?\? \[\]\} head=\{head\} open=\{setOpportunityId\} \/>/);
  // The to-do rows: open deals by the due date of their next action, the same scope as every other count.
  assert.match(overview, /\/api\/v1\/crm\/opportunities\?\$\{params\(\{ open: "true", sort: "due", pageSize: "8", closeFrom, closeTo \}\)\}/);
  // The deal table and its toolbar left the overview: they live on CRM Opportunities.
  assert.doesNotMatch(overview, /RecordTable|crm\.filters|crm\.deals/);
  // Each shortcut opens the list on the same filter and period, marked as coming from the overview.
  assert.match(overview, /screenHash\("crm-opportunities", \[\], \{ \.\.\.filters, closeFrom, closeTo, from: "overview" \}\)/);
  assert.match(overview, /onPick=\{\(key\) => goToDeals\(\{ attention: key, open: "1", sort: "due" \}\)\}/);
  // The list offers the way back, on the same period.
  assert.match(pages, /\{from === "overview" \? \(\s*<Button type="button" variant="ghost" data-guide="crm\.backToOverview" onClick=\{toOverview\}>/);
  assert.match(pages, /window\.location\.hash = screenHash\("crm-dashboard", \[\], \{ closeFrom, closeTo \}\);/);
});

test("the deal list keeps its filters on the address and for the way back from a deal", async () => {
  const pages = await read("app/system/tomas-ui/CrmPages.tsx");
  for (const name of ["q", "stage", "attention", "owner", "sort", "open", "closeFrom", "closeTo"]) assert.match(pages, new RegExp(`useLinkedControl\\(\\s*"${name}"`), name);
  assert.match(pages, /const openDeal = \(id: number\) => \{\s*keepPlace\(\);\s*open\(id\);\s*\};/);
  assert.match(pages, /onOpen=\{\(\) => openDeal\(Number\(r\.id\)\)\}/);
  // On a phone the owner column folds away; who and what is next stay under the deal's name.
  assert.match(pages, /<NextUp row=\{r\} className="min-\[720px\]:hidden" \/>/);
  const link = await read("app/system/screen-link.ts");
  assert.match(link, /export function useKeepListPlace\(\): \(\) => void \{/);
  assert.match(link, /state\.opened = \{ \.\.\.state\.params \};\s*state\.fromLink = true;/);
});

test("Activities: my follow-ups first, Done and Edit with the deal's own call, one Add button", async () => {
  const people = await read("app/system/tomas-ui/CrmPeoplePages.tsx");
  const follow = people.slice(people.indexOf("function MyFollowups("));
  assert.match(follow, /useCrmData<\{ actions: CrmRecord\[\] \}>\(`\/api\/v1\/crm\/my-work\?r=\$\{revision\}`\)/);
  assert.match(follow, /crmRequest\(`\/api\/v1\/crm\/opportunities\/\$\{r\.opportunityId\}\/followups\/\$\{r\.id\}`, "PUT", \{ rowVersion: r\.rowVersion, status: "Done" \}\)/);
  // Reassigning needs crm.write (the API's rule); the owner field is offered only then.
  assert.match(follow, /const reassign = bootstrap\.permissions\.includes\("crm\.write"\);/);
  assert.match(follow, /\.\.\.\(reassign \? \[\{ key: "ownerId"/);
  // The empty timeline no longer carries a second Add activity button.
  assert.match(
    people,
    /<EmptyBlock icon="calendar" title=\{t\(customerId \? "CRM\.noActivitiesCustomer" : "CRM\.noActivities"\)\} hint=\{t\(writable \? "CRM\.noActivitiesHint" : "CRM\.noActivitiesReadOnly"\)\} \/>/,
  );
  assert.match(await read("app/system/tomas-ui/CrmPages.tsx"), /<ActivitiesPanel bootstrap=\{bootstrap\} openOpportunity=\{setOpportunityId\} openCustomer=\{openCustomer\} withFollowups \/>/);
});

test("the RFQ list keeps the old filter names, remembered as before, and counts both queues", async () => {
  const list = await read("app/system/tomas-ui/SalesInquiryList.tsx");
  // The old Select links (customer, type, owner, status, priority, interest, probability) stay remembered per person.
  for (const name of ["customer", "type", "owner", "status", "priority", "interest", "probability"]) assert.match(list, new RegExp(`useLinkedState(?:<[^>]+>)?\\("${name}", "", [A-Za-z_]+\\);`), name);
  // The search, the queue, the dates and the page are on the address only.
  for (const name of ["q", "scope", "from", "due", "page"]) assert.match(list, new RegExp(`useLinkedState(?:<[^>]+>)?\\("${name}", [^;]*remember: false \\}\\);`), name);
  // The other queue's total under the same filters: Team work with no filter is the menu badge's number.
  assert.match(list, /listInquiries\(\{ \.\.\.filters, ownerId: scopeOwner\(other\), status: status \|\| undefined, page: 1, pageSize: 1 \}\)/);
  assert.match(list, /const open = \(id: number\) => \{\s*keepPlace\(\);\s*onOpen\(id\);\s*\};/);
  // The disabled "Unassigned" placeholder is gone; find and receive lead.
  assert.doesNotMatch(list, /unassigned/i);
  assert.match(list, /data-guide="inquiry\.receive"/);
  // The role rules and the old dialogs stay with the screen, beside the kit's root.
  const screen = await read("app/system/production/InquiryScreens.tsx");
  assert.match(screen, /<DocumentHistory\s+kind="inquiries"/);
  assert.match(screen, /<InquiryDeleteDialog id=\{deleteInquiryId\}/);
});

test("the Site Visit list keeps its filters, counts its flags, and opens a visit on the step its row offers", async () => {
  const [pages, screen] = await Promise.all([read("app/system/tomas-ui/SiteVisitPages.tsx"), read("app/system/production/SiteVisitScreens.tsx")]);
  for (const name of ["status", "customer", "engineer"]) assert.match(pages, new RegExp(`useLinkedState\\("${name}", "", [A-Za-z_]+\\);`), name);
  for (const name of ["q", "unassigned", "late", "page"]) assert.match(pages, new RegExp(`useLinkedState\\("${name}", [^;]*remember: false \\}\\);`), name);
  assert.match(pages, /listSiteVisits\(\{ \.\.\.filters, unassigned: true, reportOverdue: late \|\| undefined, page: 1, pageSize: 1 \}\)/);
  assert.match(pages, /const action = visitRowAction\(visit, canSchedule\);/);
  assert.match(pages, /const canSchedule = bootstrap\.permissions\.includes\("visit\.schedule"\);/);
  // The detail screen opens on the step the row's action names, and keeps its own stage otherwise.
  assert.match(screen, /const \[tab, setTab\] = useState<VisitTab>\(initialTab \?\? "overview"\);/);
  assert.match(screen, /if \(!initialTab\) setTab\(loaded\.report \? "report"/);
  assert.match(screen, /initialTab=\{openTab\}/);
  // The old ?open= link still opens a visit.
  assert.match(screen, /useLinkedState\("open", props\.initialVisitId \?\? null, idLink, \{ remember: false \}\)/);
});

test("My Assignments reads only the engineer's own work and answers a job in the kit form", async () => {
  const pages = await read("app/system/tomas-ui/SiteVisitPages.tsx");
  const page = pages.slice(pages.indexOf("export function MyAssignmentsPage("), pages.indexOf("function AssignmentCard("));
  assert.match(page, /loadMyAssignments\(\{ includeClosed \}\)/);
  assert.match(
    page,
    /respondToAssignment\(respond\.visitId, respond\.assignmentId, \{ response: text\(value\.response\), note: text\(value\.note\) \|\| undefined, rowVersion: respond\.assignmentRowVersion \}\)/,
  );
  // A note is required when declining or asking for information, as before.
  assert.match(page, /required: \["Declined", "Information Requested"\]\.includes\(text\(value\.response\)\)/);
  for (const mark of ['data-guide="visit.respond"', 'data-guide="visit.open"']) assert.ok(pages.includes(mark), mark);
});

test("Site Visit Reference Data: one search and one Add per list; time off follows the API's own rule", async () => {
  const pages = await read("app/system/tomas-ui/SiteVisitPages.tsx");
  assert.match(pages, /const canAdmin = bootstrap\.permissions\.includes\("visit\.admin"\);/);
  assert.match(pages, /add=\{\s*canAdmin \? \(\s*<AddButton\s+label=\{t\("New visit type"\)\}/);
  assert.match(pages, /add=\{\s*canAdmin \? \(\s*<AddButton\s+label=\{t\("New skill"\)\}/);
  // Anyone records their own time off; visit.admin or visit.schedule anyone's (backend-node/src/routes/visit-master.ts).
  assert.match(pages, /const forAnyone = bootstrap\.permissions\.includes\("visit\.admin"\) \|\| bootstrap\.permissions\.includes\("visit\.schedule"\);/);
  assert.match(pages, /const mayChange = \(userId: number\) => forAnyone \|\| userId === bootstrap\.user\.id;/);
  // A read-only reader gets one Close button instead of Cancel and Save (CrmDialog readOnly).
  assert.match(pages, /readOnly=\{!canAdmin\}/);
  assert.match(await read("app/system/tomas-ui/CrmForms.tsx"), /\{readOnly \? null : \(\s*<Button type="submit" form=\{formId\}/);
  const route = await read("backend-node/src/routes/visit-master.ts");
  assert.match(route, /Recording unavailability for another engineer requires visit\.admin or visit\.schedule\./);
});

test("every new Sales word is in Thai, English and Japanese", async () => {
  const { CRM_COPY } = await import("../app/system/production/crm-copy.ts");
  const keys = Object.keys(CRM_COPY).filter((key) => key.startsWith("Sales."));
  assert.ok(keys.length > 60, `${keys.length} Sales keys`);
  for (const key of keys) for (const lang of ["en", "th", "jp"]) assert.ok(CRM_COPY[key][lang]?.trim(), `${key} ${lang}`);
  const files = await Promise.all(
    ["app/system/tomas-ui/SalesInquiryList.tsx", "app/system/tomas-ui/SiteVisitPages.tsx", "app/system/tomas-ui/CrmPages.tsx", "app/system/tomas-ui/CrmPeoplePages.tsx"].map(read),
  );
  for (const text of files) for (const [, key] of text.matchAll(/"(Sales\.[A-Za-z.]+[A-Za-z])"/g)) assert.ok(CRM_COPY[key], key);
  for (const step of ["assign", "confirm", "engineer", "customer", "ready", "onsite", "report", "review", "close", "hold", "reschedule", "cancelled", "noshow", "closed", "open"])
    assert.ok(CRM_COPY[`Sales.visitNext.${step}`], step);
});
