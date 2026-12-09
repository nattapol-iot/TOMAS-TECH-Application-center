"use client";

import { lazy, Suspense, useState } from "react";
import { applyLaborPackage, createLaborPackageFromEstimate, type BootstrapData, type EstimateCostWorkspace } from "../api-client";
import { useT } from "../i18n";
import { LocalizedText } from "../LocalizedText";
import { Field, Icon, Modal } from "../ui";
import { estimateApplyOwnerId } from "../../../lib/estimate-ux";
import type { EstimateDiscipline } from "../../../lib/estimate-disciplines";
import type { LaborCostType } from "../../../lib/labor-master";
import type { LaborPackageApply } from "../tomas-ui/EstimateLaborPackageDialog";

/* The entry-time half of the labor lane: pull a whole work package out of the library, adjust the people and the
   duration, and see what the estimate will actually be charged before anything is written.

   Nothing here decides a price. Internal rates come from GET /api/v1/labor-rates and are re-resolved by the server at
   apply time, so the dialog shows a preview of the real value rather than a second opinion about it. */

const errorText = (error: unknown) => (error instanceof Error ? error.message : "The request could not be completed.");

/* The picker is on @tomas-tc/ui (UX audit 2026-11-28: it must fit a 360/390 px phone) and loads with the dialog. */
const EstimateLaborPackageDialog = lazy(() => import("../tomas-ui/EstimateLaborPackageDialog").then((module) => ({ default: module.EstimateLaborPackageDialog })));

/**
 * Apply a published labor package (tomas-ui/EstimateLaborPackageDialog.tsx draws it).
 *
 * Every stored default is editable there, and each line is costed against the live master rate for its own level,
 * department and cost type. A line the server would reject is blocked with the reason, and the whole apply waits: the
 * estimator fixes it or skips it on purpose. This wrapper sends the apply: an assigned engineer may only add a line in
 * their own name; only the estimate owner, an engineering manager or an administrator may write one for somebody else.
 */
export function ApplyLaborPackageModal({
  workspace,
  currentUserId,
  suppliers,
  onClose,
  onApplied,
  onManageLibrary,
  discipline,
}: {
  workspace: EstimateCostWorkspace;
  currentUserId: number;
  suppliers: BootstrapData["suppliers"];
  /** The labor-sheet section the package is applied from. */
  discipline?: EstimateDiscipline;
  busy: boolean;
  onClose: () => void;
  onApplied: (message: string) => Promise<void>;
  /* Maintaining the library is a different act on different data, so it sits apart from the actions that write to
     this estimate. */
  onManageLibrary?: () => void;
}) {
  const apply = async (input: LaborPackageApply) => {
    const result = await applyLaborPackage(workspace.header.id, {
      packageId: input.packageId,
      ownerId: estimateApplyOwnerId(workspace.capabilities, workspace.header.ownerId, currentUserId),
      package: input.package,
      discipline,
      lines: input.lines,
      estimateRowVersion: workspace.header.rowVersion,
    });
    await onApplied(`${result.lines} activity line(s) added from ${result.reference}`);
    onClose();
  };
  return (
    <Suspense fallback={null}>
      <EstimateLaborPackageDialog workspace={workspace} suppliers={suppliers} onApply={apply} onClose={onClose} onManageLibrary={onManageLibrary} />
    </Suspense>
  );
}

/**
 * The other half: a work package that turned out well becomes a library draft.
 *
 * It captures the activities, the levels, the effort and the ERP category the
 * estimator already chose — publishing it stays a master-data act.
 */
export function SaveLaborPackageModal({
  estimateId,
  packageName,
  costType,
  lineCount,
  busy,
  onClose,
  onSaved,
  onOpenSaved,
}: {
  estimateId: number;
  packageName: string;
  costType: LaborCostType;
  lineCount: number;
  busy: boolean;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
  onOpenSaved: (id: number) => void;
}) {
  const suggested = packageName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const [code, setCode] = useState(suggested ? `LP-${suggested}`.slice(0, 40) : "LP-PACKAGE");
  const [name, setName] = useState(packageName);
  const [savedPackage, setSavedPackage] = useState<{ id: number; code: string } | null>(null);
  const [department, setDepartment] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const localizeCopy = useT();
  const valid = Boolean(code.trim() && name.trim());

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const result = await createLaborPackageFromEstimate({
        estimateId,
        package: packageName,
        costType,
        code: code.trim().toUpperCase(),
        name: name.trim(),
        department: department.trim() || undefined,
        description: description.trim() || undefined,
      });
      setSavedPackage({ id: result.id, code: result.code });
      await onSaved(`Labor package ${result.code} drafted with ${result.lineCount} activity line(s)`);
    } catch (requestError) {
      setError(errorText(requestError));
    } finally {
      setSaving(false);
    }
  };

  if (savedPackage)
    return (
      <Modal
        title="Saved to the labor package library"
        size="sm"
        onClose={onClose}
        footer={
          <>
            <button className="btn ghost" type="button" onClick={onClose}>
              <LocalizedText text={"Close"} />
            </button>
            <button className="btn primary" type="button" onClick={() => onOpenSaved(savedPackage.id)}>
              <Icon name="layers" />
              <LocalizedText text={"Open the saved package"} />
            </button>
          </>
        }
      >
        <p>
          <strong>{savedPackage.code}</strong> <LocalizedText text={"is saved as a draft in the labor package library."} />
        </p>
        <p className="muted">
          <LocalizedText text={"Find it under Estimating library → Labor Packages. A draft cannot be pulled into an estimate until somebody publishes it as Active."} />
        </p>
        {error ? (
          <div className="info-strip amber" role="alert">
            <Icon name="alertTriangle" />
            <span>
              <LocalizedText text={"Saved, but the screen behind could not be refreshed:"} /> {error}
            </span>
          </div>
        ) : null}
      </Modal>
    );

  return (
    <Modal
      title="Save as labor package"
      subtitle={`${packageName} · ${lineCount} ${localizeCopy("activity lines")}`}
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" type="button" disabled={busy || saving} onClick={onClose}>
            <LocalizedText text={"Cancel"} />
          </button>
          <button
            aria-busy={saving}
            className="btn primary"
            type="button"
            disabled={!valid || busy || saving}
            onClick={() => {
              void save();
            }}
          >
            <Icon name="layers" />
            <LocalizedText text={saving ? "Saving…" : "Save to library"} />
          </button>
        </>
      }
    >
      {error ? (
        <div className="info-strip red">
          <Icon name="alertCircle" />
          <span>{error}</span>
        </div>
      ) : null}
      <div className="form-grid two">
        <Field label="Package code *">
          <input required maxLength={40} value={code} onChange={(event) => setCode(event.target.value)} placeholder={localizeCopy("e.g. LP-COMMISSIONING")} />
        </Field>
        <Field label="Package name *">
          <input required maxLength={200} value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Department">
          <input maxLength={100} value={department} onChange={(event) => setDepartment(event.target.value)} placeholder={localizeCopy("Leave blank for every department")} />
        </Field>
        <Field label="Cost type">
          <input value={costType} readOnly />
        </Field>
      </div>
      <Field label="Description">
        <textarea
          rows={3}
          maxLength={1000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder={localizeCopy("What kind of job is this package for, and what should someone know before pulling it in?")}
        />
      </Field>
      <div className="info-strip" style={{ marginTop: 10 }}>
        <Icon name="alertCircle" />
        <span>
          <LocalizedText
            text={
              "Rates are stored as a reference with the rate master row they came from. Applying the package re-reads the live rate, so an old rate card can never be copied into a new estimate. The package is saved as a draft; publishing it needs master data access."
            }
          />
        </span>
      </div>
    </Modal>
  );
}
