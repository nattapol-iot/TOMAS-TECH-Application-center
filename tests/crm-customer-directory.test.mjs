import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CRM_COPY } from "../app/system/production/crm-copy.ts";

const root = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8").replace(/\r\n/g, "\n");
const shell = read("app/system/ProductionApp.tsx");
const pages = read("app/system/tomas-ui/CrmPages.tsx");
const people = read("app/system/tomas-ui/CrmPeoplePages.tsx");
const nav = shell.slice(shell.indexOf("const NAV"), shell.indexOf("/** The one rule for which menu entries"));

/* Customers & Contacts (owner 2026-11-27: "ลูกค้ากับผู้ติดต่อ อยากยุบรวมกัน และทำให้ UI ใช้ได้แบบง่ายๆ"). */
test("one Sales menu entry, Customers & Contacts; an old Contacts link still opens the directory on its contacts", () => {
  assert.match(nav, /\{ view: "crm-customers", label: "CRM Customers & Contacts", icon: "users", permission: "crm\.read" \}/);
  assert.doesNotMatch(nav, /view: "crm-contacts"/);
  assert.match(shell, /if \(data\.permissions\.includes\("crm\.read"\)\) allowed\.push\("crm-contacts"\);/);
  assert.match(shell, /view === "crm-contacts" \? "crm-customers" :/, "the menu marks Customers & Contacts for the old link");
  assert.match(pages, /const directoryView = view === "crm-customers" \|\| view === "crm-contacts";/);
  assert.match(pages, /useDirectoryState\(directoryView \? \(view === "crm-contacts" \? "contacts" : "companies"\) : null\)/);
  // Starred entries are menu entries only: the API's list follows the menu (menu-favorites.test.mjs).
  assert.doesNotMatch(read("backend-node/src/routes/bootstrap.ts"), /"crm-contacts"/);
  for (const lang of ["en", "th", "jp"]) assert.ok(CRM_COPY["CRM Customers & Contacts"][lang]);
  assert.equal(CRM_COPY["CRM Customers & Contacts"].th, "ลูกค้าและผู้ติดต่อ");
});

test("one search reaches both server-paged lists; the switch shows each list's server total", () => {
  assert.match(people, /const term = useDebounced\(state\.search\.trim\(\), 250\);/);
  assert.match(people, /const query = \(list: DirectoryShow\) => params\(\{ search: term, page: String\(state\.pages\[list\]\), pageSize: String\(state\.perPage\) \}\);/);
  assert.match(people, /useCrmData<CrmPage>\(`\/api\/v1\/crm\/customers\?\$\{query\("companies"\)\}`\)/);
  assert.match(people, /useCrmData<CrmPage>\(`\/api\/v1\/crm\/contacts\?\$\{query\("contacts"\)\}`\)/);
  assert.match(people, /const total = lists\[list\]\.shown\?\.total;/);
  // Nothing filters the rows on the page by the words: the server does.
  assert.doesNotMatch(people, /items\.filter\(|rows\.filter\(/);
  // The words and the results on show are on the screen's link; a free-text search is not remembered.
  assert.match(people, /useLinkedControl\(start \? "q" : null, search, setSearch\);/);
  assert.match(people, /useLinkedControl\(start \? "show" : null, show, setShow, \{ empty: start \?\? "companies"/);
  // The API side: the customer search reaches name and code, the contact search reaches name, phone and email.
  const route = read("backend-node/src/routes/crm-customers.ts");
  assert.match(route, /SELECT id FROM dbo\.customers WHERE name LIKE @search OR code LIKE @search/);
  assert.match(route, /co\.name LIKE @search[^`]*co\.email LIKE @search OR co\.phone LIKE @search/);
});

test("a person shows company, site, phone and email; the company opens Customer 360 on its Contacts tab", () => {
  assert.match(people, /href=\{`tel:\$\{dialable\(phone\)\}`\}/);
  assert.match(people, /href=\{`mailto:\$\{email\}`\}/);
  assert.match(people, /openCustomer=\{\(id\) => openCustomer\(id, "contacts"\)\}/);
  assert.match(people, /useState\(\(\) => \(initialTab && CUSTOMER_TABS\.includes\(initialTab\) \? initialTab : "overview"\)\)/);
  assert.match(pages, /<CustomerPage\s+key=\{customerId\}\s+id=\{customerId\}\s+initialTab=\{customerTab\}/);
  // Back clears the customer only; the directory's state lives on the screen, so the list comes back as it was.
  assert.match(pages, /\) : directoryView \? \(\s*<CustomerDirectory bootstrap=\{bootstrap\} refreshBootstrap=\{props\.refreshBootstrap\} state=\{directory\} openCustomer=\{openCustomer\} \/>/);
});

test("a company name stays in its cell: one line cut on desktop, wrapped with the code under it on a phone", () => {
  // A <button> sizes to its text: without max-w-full a long name ran under the row's Edit button (Senior Dev QA, 390 px).
  assert.match(people, /className: "max-w-0 w-\[34%\] max-\[720px\]:w-auto max-\[720px\]:max-w-none max-\[720px\]:whitespace-normal",/);
  assert.match(people, /<OpenLink className="block max-w-full truncate max-\[720px\]:whitespace-normal max-\[720px\]:wrap-anywhere" title=\{text\(r\.name\)\}/);
  // Below 460 px the code moves under the name (max-[460px] is width < 460 px, min-[460px] is width >= 460 px).
  assert.match(people, /\{ key: "code", label: t\("CRM\.code"\), className: "font-mono text-xs max-\[460px\]:hidden", render: \(r\) => text\(r\.code\) \}/);
  assert.match(people, /<span className="block font-mono text-xs text-muted-foreground min-\[460px\]:hidden">\{text\(r\.code\)\}<\/span>/);
  // A contact's company and phone / email fold under the name below 720 px, exactly where their columns hide.
  assert.match(people, /className: "whitespace-normal align-top max-\[720px\]:hidden", render: company/);
  assert.match(people, /<span className="grid gap-1 text-sm min-\[720px\]:hidden">/);
  assert.doesNotMatch(people, /min-\[721px\]|min-\[461px\]/);
});

test("on a phone the directory's dialogs stay on the screen; from 640 px up nothing is wrapped", () => {
  // The shell's top bar widens a 390 px page to 742 px, so fixed dialogs centred on that box (Senior Dev mobile acceptance).
  const frame = read("app/system/tomas-ui/VisibleFrame.tsx");
  const forms = read("app/system/tomas-ui/CrmForms.tsx");
  const css = read("app/system/production/crm.css");
  assert.match(frame, /const PHONE_WIDTH = 640;/);
  assert.match(frame, /if \(!viewport \|\| viewport\.width >= PHONE_WIDTH\) return "";/);
  assert.match(frame, /viewport\?\.addEventListener\("scroll", change\);/);
  // The frame's transform makes it the containing block of the dialog's fixed layers.
  assert.match(frame, /transform: "translateZ\(0\)",/);
  assert.match(frame, /\{root \? <PortalContainerProvider container=\{root\}>\{children\}<\/PortalContainerProvider> : null\}/);
  assert.match(frame, /if \(!frame\) return <>\{children\}<\/>;/);
  // Only customer and contact dialogs opt in, including their unsaved-changes question.
  assert.match(forms, /fitVisibleViewport = false/);
  assert.match(forms, /const Frame = fitVisibleViewport \? KitDialogFrame : Fragment/);
  assert.match(forms, /<Frame>\s*<Dialog\s+open/);
  assert.match(forms, /title=\{t\(editing \? "CRM.editContact" : "CRM.newContact"\)\}\s*fitVisibleViewport/);
  for (const title of ["editCustomer", "removeContact", "removeCustomer"]) {
    assert.match(people, new RegExp('title="CRM\\.' + title + '"\\s*fitVisibleViewport'));
  }
  assert.doesNotMatch(people, /title=\{siteEdit \? "CRM.editSite" : "CRM.newSite"\}\s*fitVisibleViewport/);
  assert.match(forms, /<UnsavedChangesDialog[^]*?\/>\s*<\/Frame>/);
  assert.match(people, /<AppDialogFrame>\s*<CustomerModal/);
  assert.match(css, /\[data-visible-frame\] > \.overlay > \.modal \{[^}]*max-height: calc\(var\(--frame-height\) - 48px\);/);
  // Height: the screen on a phone, min(92vh, 900px) on a desktop as before.
  assert.match(forms, /fitVisibleViewport \? "max-h-\[min\(92vh,900px,calc\(100%-2rem\)\)\]" : "max-h-\[min\(92vh,900px\)\]"/);
  // The button that opened a form gets the focus back.
  assert.match(forms, /onCloseAutoFocus=\{\(event\) => \{\s*if \(!opener\?\.isConnected\) return;\s*event\.preventDefault\(\);\s*opener\.focus\(\);\s*\}\}/);
});

test("empty, no match (pointing at the other list) and a failed read are three answers; Add follows the write right", () => {
  assert.match(people, /elsewhere \? t\(other === "contacts" \? "CRM\.matchesInContacts" : "CRM\.matchesInCompanies"\)/);
  assert.match(people, /onClick=\{\(\) => state\.setShow\(other\)\}/);
  assert.match(people, /title=\{t\("CRM\.noCustomers"\)\}/);
  assert.match(people, /title=\{t\("CRM\.noContacts"\)\}/);
  assert.match(read("app/system/tomas-ui/CrmKitParts.tsx"), /\{failed \? <LoadError message=\{states\.failed\} retryLabel=\{states\.retry\} onRetry=\{onRetry\} \/> : null\}/);
  // Each Add follows the right its API asks for: a contact crm.contact.write (sales-customers.ts), a customer master.write
  // (CustomerModal saves through POST /api/v1/master/customers). Edit and delete of rows stay on crm.contact.write.
  const directory = people.slice(people.indexOf("export function CustomerDirectory"));
  assert.match(directory, /const writable = bootstrap\.permissions\.includes\("crm\.contact\.write"\),\s*addsCustomers = bootstrap\.permissions\.includes\("master\.write"\);/);
  // One Add button, for the list on show (sales lean 2026-11-28): Add customer on Companies, Add contact on Contacts.
  assert.match(
    directory,
    /\{\(state\.show === "companies" && addsCustomers\) \|\| \(state\.show === "contacts" && writable\) \? \(\s*<div className="flex flex-wrap items-center gap-2 self-end" data-guide="crm\.directory\.add">\s*\{state\.show === "companies" \? \(/,
  );
  assert.match(read("app/system/production/AdminAnalyticsScreens.tsx"), /customer \? `\/api\/v1\/master\/customers\/\$\{customer\.id\}` : "\/api\/v1\/master\/customers"/);
  assert.match(read("backend-node/src/routes/master.ts"), /app\.post\("\/api\/v1\/master\/customers", async \(request, reply\) => \{\s*await users\.demandPermission\(request, "master\.write"\);/);
  // A new contact from the directory picks its customer; from a customer's page it is chosen already (site and main
  // contact rules stay the contact form's and the API's).
  assert.match(directory, /contact=\{\{ customerId: "" \}\}/);
  assert.match(people, /<ContactEditor bootstrap=\{bootstrap\} contact=\{\{ customerId \}\}/);
  for (const key of ["CRM.directorySearch", "CRM.directorySearchHint", "CRM.companies", "CRM.reach", "CRM.matchesInContacts", "CRM.clearSearch", "CRM.introDirectory"])
    for (const lang of ["en", "th", "jp"]) assert.ok(CRM_COPY[key]?.[lang]?.trim(), `${key} ${lang}`);
});
