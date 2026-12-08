import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { documentSource } from "../lib/project-documents.ts";

const root = new URL("../", import.meta.url);
const source = async (path) => (await readFile(new URL(path, root), "utf8")).replace(/\r\n/g, "\n");

test("a project document's source comes from the handover remark or the plan export (task doc 5.5)", () => {
  // The remarks project-handover.ts writes: a copied attachment, and a snapshot made when the project was created.
  const copied = (type, no) => `Source: ${type} ${no}; attachment 4; version 1; category Drawing. Copied when project was created.`;
  assert.equal(documentSource({ remark: copied("Inquiry", "INQ-26-014"), documentType: "Drawing" }), "inquiry");
  assert.equal(documentSource({ remark: copied("SalesIntake", "SI-26-003"), documentType: "Drawing" }), "inquiry");
  assert.equal(documentSource({ remark: copied("SiteVisit", "SV-26-031"), documentType: "Photo" }), "siteVisit");
  assert.equal(documentSource({ remark: copied("SupplierQuotation", "Q-77"), documentType: "Supplier quotation" }), "estimate");
  assert.equal(documentSource({ remark: "Source: Inquiry INQ-26-014. Snapshot when project was created.", documentType: "Specification" }), "inquiry");
  assert.equal(documentSource({ remark: "Source: Estimate E-26-112 revision 2. Snapshot when project was created.", documentType: "Estimate cost" }), "estimate");
  assert.equal(documentSource({ remark: "Source: SiteVisitReport R-26-009 revision 1; SiteVisit SV-26-031. Snapshot when project was created.", documentType: "Report" }), "siteVisit");
  // The customer schedule export (PlanSheet.tsx); a hand upload that only shares its type stays an upload.
  assert.equal(documentSource({ remark: "Exported from the plan on 2026-11-24", documentType: "Customer schedule" }), "plan");
  assert.equal(documentSource({ remark: null, documentType: "Customer schedule" }), "upload");
  assert.equal(documentSource({ remark: "Inquiry notes typed by hand later", documentType: "Note" }), "upload");
  assert.equal(documentSource({ remark: "Source: somewhere else", documentType: "Drawing" }), "upload");
  assert.equal(documentSource({ remark: "sent to customer", documentType: "Drawing" }), "upload");
});

test("the project page's Documents tab: folders with counts, sources, search and many files at once", async () => {
  // Drawn on @tomas-tc/ui (owner 2026-11-25), loaded with the tab so the kit stays out of the first load.
  const tab = await source("app/system/tomas-ui/ProjectDocumentsTab.tsx");
  const core = await source("app/system/production/CoreScreens.tsx");
  assert.match(core, /const ProjectDocumentsTab = lazy\(\(\) => import\("\.\.\/tomas-ui\/ProjectDocumentsTab"\)/);
  assert.match(core, /shownTab === "documents" \? <ProjectDocumentsTab project=\{item\} canWrite=\{canWrite\} notify=\{notify\} \/> : null/);
  // The documents dialog on the list shares the same folders.
  assert.match(core, /import \{ PROJECT_DOCUMENT_FOLDERS \} from "\.\.\/\.\.\/\.\.\/lib\/project-documents";/);
  assert.match(tab, /<ReasonDialog[\s\S]*?destructive[\s\S]*?onSubmit=\{\(reason\) => void withdraw\(reason\)\}/, "withdrawing asks why");
  for (const mark of ["projectDocs.folders", "projectDocs.sources", "projectDocs.drop"]) assert.ok(tab.includes(`data-guide="${mark}"`), mark);
  assert.match(tab, /<input\s+ref=\{picker\}\s+type="file"\s+multiple/);
  // One file at a time, each with its own folder and type; a refused one says why and the rest go on.
  assert.match(tab, /for \(const item of ready\) \{/);
  assert.match(tab, /uploadProjectDocument\(project\.id, \{ file: item\.file, folderCode: item\.folderCode, documentType: item\.documentType\.trim\(\) \}\)/);
  assert.doesNotMatch(tab, /className=\{[^}]*"empty"/, "the app's .empty class would turn a folder into a placeholder box");
});

test("the folder list holds the folders with files, and the uploader still offers all twenty (owner 2026-12-08)", async () => {
  const tab = await source("app/system/tomas-ui/ProjectDocumentsTab.tsx");
  // Twenty folders at nought pushed the uploader off a new project's screen.
  assert.match(tab, /const usedFolders = useMemo\(\(\) => PROJECT_DOCUMENT_FOLDERS\.filter\(\(\[code\]\) => counts\.get\(code\) \|\| code === folder\), \[counts, folder\]\);/);
  const nav = tab.slice(tab.indexOf('aria-label={t("ProjectDocs.folders")}'), tab.indexOf('<div className="grid min-w-0 content-start gap-3">'));
  assert.match(nav, /\{usedFolders\.map\(\(\[code, name\]\) => \(/, "the folder list is drawn from the folders that hold something");
  assert.doesNotMatch(nav, /PROJECT_DOCUMENT_FOLDERS\.map/, "and not from all of them");
  // The folder being filtered on stays listed, or pressing it again would be the only way back and it would be gone.
  assert.match(tab, /code === folder/);
  // And the box around them is as tall as the folders in it, not stretched to the files beside it.
  assert.match(tab, /<div className="grid items-start gap-3 md:grid-cols-\[18rem_minmax\(0,1fr\)\]">/);
  // A file still goes into any of the twenty: the choice on each uploaded row is the whole list.
  const rows = tab.slice(tab.indexOf('aria-label={t("ProjectDocs.folder")}'));
  assert.match(rows.slice(0, 600), /PROJECT_DOCUMENT_FOLDERS\.map\(\(\[code, name\]\) => \(/, "the uploader offers every folder");
});
