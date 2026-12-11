import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript-api";

const source = readFileSync(new URL("../app/system/production/InquiryScreens.tsx", import.meta.url), "utf8");
const ast = ts.createSourceFile("InquiryScreens.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const entry = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "InquiryCreate");
const compiled = ts.transpileModule(`${entry.getText(ast)}\nexports.Screen = InquiryCreate;`, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
function nodes(tree) {
  if (!tree || typeof tree !== "object") return [];
  if (Array.isArray(tree)) return tree.flatMap(nodes);
  return [tree, ...nodes(tree.props?.children)];
}
function harness() {
  const slots = [],
    writes = [],
    opened = [];
  let cursor = 0;
  let effects = [];
  const runtime = { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) };
  const globals = {
    require: () => runtime,
    confirmDialog: async () => globalThis.window.confirm(),
    exports: {},
    useState: (initial) => {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
      return [
        slots[index],
        (next) => {
          slots[index] = typeof next === "function" ? next(slots[index]) : next;
        },
      ];
    },
    useRef: (initial = null) => ({ current: initial }),
    useEffect: (effect) => effects.push(effect),
    useUiText: () => (key) => key,
    // The owner list reads every held role (backend-node/src/user-roles.ts).
    ESTIMATE_OWNER_ROLES: ["Engineer"],
    hasRole: (person, ...codes) => codes.some((code) => (person.roles ?? [person.role]).includes(code)),
    futureDate: () => "2026-11-01",
    today: () => "2026-10-18",
    PROJECT_TYPES: ["IoT"],
    INTEREST_GRADES: [],
    FILE_CATEGORIES: [],
    MAX_FILE_BYTES: 50_000_000,
    ATTACHMENT_TYPES_HINT: "accepted file types",
    apiRequest: async () => [],
    createInquiry: async (body) => {
      writes.push(body);
      return { id: 91, number: "INQ-91" };
    },
    uploadInquiryAttachment: async () => {},
    assignmentDeliveryNote: () => "",
    toError: String,
    ...Object.fromEntries(
      [
        "Suspense",
        "Icon",
        "InquiryCreateActions",
        "InquiryCreateProjectFields",
        "InquiryCreateBasics",
        "InquiryCreateDetails",
        "InquiryCreateSource",
        "InquiryCreateAttachments",
        "ExistingRfqWork",
        "InquiryCustomerFields",
        "EndUserCompanyField",
      ].map((name) => [name, name]),
    ),
  };
  new Function(...Object.keys(globals), compiled)(...Object.values(globals));
  const props = {
    bootstrap: { user: { id: 7, name: "Sales" }, team: [{ id: 8, name: "Engineer", role: "Engineer" }], customers: [], permissions: [] },
    notify: () => {},
    refreshBootstrap: async () => {},
    onCreated: (id) => opened.push(id),
    onBack: () => opened.push("closed"),
  };
  const render = () => {
    cursor = 0;
    effects = [];
    return globals.exports.Screen(props);
  };
  const find = (type, predicate = () => true) => nodes(render()).find((node) => node.type === type && predicate(node.props));
  const fill = () => {
    find("InquiryCustomerFields").props.onChange(5, "Customer contact");
    find("InquiryCreateProjectFields").props.onName("Factory monitoring");
    find("InquiryCreateProjectFields").props.onType("IoT");
  };
  const submit = async () => {
    render().props.onSubmit({ preventDefault() {} });
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };
  // Runs the latest render's effects against a stand-in document and returns its keydown listener.
  const keydown = () => {
    let listener = null;
    globalThis.document = { addEventListener: (_, handler) => (listener = handler), removeEventListener() {} };
    render();
    for (const effect of effects) effect();
    return listener;
  };
  return { render, find, fill, submit, keydown, writes, opened };
}

const opportunity = {
  id: 42,
  opportunityNo: "OPP-42",
  customerId: 5,
  name: "Factory monitoring",
  rowVersion: "version42",
  need: "Track machines",
  scope: "Line A",
  salesOwnerName: "Sales",
  technicalOwnerId: 8,
};

test("RFQ intake creates one Inquiry with the selected opportunity identity", async () => {
  const app = harness();
  app.fill();
  app.find("ExistingRfqWork").props.onSelect(opportunity);
  await app.submit();
  assert.equal(app.writes.length, 1);
  assert.equal(app.writes[0].opportunityId, 42);
  assert.equal(app.writes[0].opportunityRowVersion, "version42");
  assert.equal(app.writes[0].projectType, "IoT");
  assert.equal(app.writes[0].requirement, "Track machines");
  assert.deepEqual(app.opened, [91]);
});

test("clearing a selected opportunity keeps the intake but submits no CRM relationship", async () => {
  const app = harness();
  app.fill();
  app.find("ExistingRfqWork").props.onSelect(opportunity);
  app.find("InquiryCreateSource").props.unlink();
  await app.submit();
  assert.equal(app.writes.length, 1);
  assert.equal(app.writes[0].projectName, opportunity.name);
  assert.equal("opportunityId" in app.writes[0], false);
  assert.equal("opportunityRowVersion" in app.writes[0], false);
});

test("opening a matched Inquiry respects draft confirmation and creates nothing", async () => {
  const previous = globalThis.window;
  try {
    const app = harness();
    app.fill();
    globalThis.window = { confirm: () => false };
    await app.find("ExistingRfqWork").props.onOpen(77);
    assert.deepEqual(app.opened, []);
    globalThis.window.confirm = () => true;
    await app.find("ExistingRfqWork").props.onOpen(77);
    assert.deepEqual(app.opened, [77]);
    assert.deepEqual(app.writes, []);
  } finally {
    globalThis.window = previous;
  }
});

test("the intake is a dialog over the list; closing asks first once something was typed (owner 2026-12-11)", async () => {
  const previous = globalThis.window;
  try {
    const app = harness();
    const root = app.render();
    assert.equal(root.type, "form");
    assert.equal(root.props.role, "dialog");
    assert.equal(root.props["aria-modal"], "true");
    // An untouched form closes at once, without a question.
    let asked = 0;
    globalThis.window = { confirm: () => (asked++, false) };
    await app.find("InquiryCreateActions").props.onBack();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    assert.deepEqual([asked, app.opened], [0, ["closed"]]);
    // A typed form asks; "No" keeps it open, "Yes" closes it.
    app.opened.length = 0;
    app.fill();
    await app.find("InquiryCreateActions").props.onBack();
    for (let i = 0; i < 5; i++) await Promise.resolve();
    assert.deepEqual([asked, app.opened], [1, []]);
    globalThis.window.confirm = () => (asked++, true);
    // Escape inside the dialog does the same; a key from a portalled picker (outside the dialog's DOM) is left alone.
    const press = app.keydown();
    const key = (inDialog) => ({ key: "Escape", defaultPrevented: false, preventDefault() {}, target: { closest: () => (inDialog ? {} : null) } });
    press(key(false));
    press({ ...key(true), defaultPrevented: true });
    for (let i = 0; i < 5; i++) await Promise.resolve();
    assert.deepEqual(app.opened, []);
    press(key(true));
    for (let i = 0; i < 5; i++) await Promise.resolve();
    assert.deepEqual([asked, app.opened], [2, ["closed"]]);
  } finally {
    globalThis.window = previous;
    delete globalThis.document;
  }
});
