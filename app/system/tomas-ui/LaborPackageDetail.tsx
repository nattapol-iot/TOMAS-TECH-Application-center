"use client";
/*
 * A labor package's details and its draft form on @tomas-tc/ui (owner follow-up 2026-11-28: the Labor Packages page
 * creates and edits packages with the kit). The package's state, code and revision, what to do next, the package
 * information (code, name, description when it is a draft or a copy; read-only otherwise) and each activity as a card
 * (activity, who and level, people, duration, ERP group) — cards fit a phone. The actions are the ones the page always
 * had: make a draft copy of a published package, discard changes, cancel a copy, save the draft, publish for the team
 * (publishing needs master.write). LaborPackageMaster.tsx keeps the data, the requests and its own words (t).
 */
import { Badge, Button, Input, Label, NamedIcon, Notice, OptionSelect, Textarea } from "@tomas-tc/ui";
import { useId } from "react";
import type { LaborPackageInput } from "../api-client";
import { TomasUi } from "./TomasUi";
import { TONE_BADGE } from "./tones";
import { numberInput, shownNumber, useTri } from "./EstimateKitParts";

const ERP_CATEGORIES = ["Hardware", "Software", "Service", "Installation", "License", "Maintenance", "Training"] as const;
type Line = LaborPackageInput["lines"][number];

export function LaborPackageDetail({
  t,
  draft,
  status,
  revision,
  title,
  copying,
  dirty,
  saving,
  editable,
  canEditDraft,
  canPublish,
  onPatchHeader,
  onPatchLine,
  onSave,
  onStartCopy,
  onDiscard,
  onCancelCopy,
  onClose,
}: {
  t: (key: string) => string;
  draft: LaborPackageInput;
  status: string;
  revision?: number;
  title: string;
  copying: boolean;
  dirty: boolean;
  saving: boolean;
  editable: boolean;
  canEditDraft: boolean;
  canPublish: boolean;
  onPatchHeader: (change: Partial<LaborPackageInput>) => void;
  onPatchLine: (index: number, change: Partial<Line>) => void;
  onSave: (publish: boolean) => void;
  onStartCopy: () => void;
  onDiscard: () => void;
  onCancelCopy: () => void;
  onClose?: () => void;
}) {
  const tri = useTri();
  const formId = `labor-package-${useId().replace(/:/g, "")}`;
  const tone = status === "Active" ? "green" : status === "Draft" ? "amber" : "slate";
  const label = t(status === "Active" ? "Ready to use" : status === "Retired" ? "Retired" : "Draft");
  const missingHeader = !draft.code.trim() || !draft.name.trim();
  return (
    <TomasUi className="grid gap-3">
      <section className="bg-card grid min-w-0 gap-3 rounded-md border p-4" aria-labelledby={`${formId}-title`} data-guide="laborPackage.detail">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div className="grid min-w-0 gap-1">
            <h2 id={`${formId}-title`} className="text-base font-semibold break-words">
              {title}
            </h2>
            <span className="flex flex-wrap items-center gap-2 text-xs">
              <Badge variant="outline" className={TONE_BADGE[tone]}>
                {label}
              </Badge>
              <span className="font-mono break-all">{draft.code}</span>
              {revision !== undefined && !copying ? (
                <span className="text-muted-foreground">
                  {t("Revision")} {revision}
                </span>
              ) : null}
              {dirty ? (
                <span role="status" className="font-medium text-amber-800">
                  {t("Unsaved changes")}
                </span>
              ) : null}
            </span>
          </div>
          {onClose ? (
            <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={onClose}>
              {t("Close")}
            </Button>
          ) : null}
        </header>
        <Notice tone={status === "Active" && !copying ? "info" : "warning"}>
          {t(
            !copying && status === "Active"
              ? "This package is ready to use. Make a draft copy to change it."
              : !copying && status === "Retired"
                ? "This package is retired and is available for reference only."
                : "Review the activities, then save your draft or publish it for the team.",
          )}
        </Notice>

        <section className="grid gap-2" aria-label={t("Package information")}>
          <h3 className="text-sm font-semibold">{t("Package information")}</h3>
          {editable ? (
            <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor={`${formId}-code`}>
                  {t("Package code")}
                  <span aria-hidden="true" className="text-destructive">
                    {" "}
                    *
                  </span>
                </Label>
                <Input
                  id={`${formId}-code`}
                  maxLength={40}
                  aria-invalid={!draft.code.trim() || undefined}
                  value={draft.code}
                  onChange={(event) => onPatchHeader({ code: event.target.value.toUpperCase() })}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={`${formId}-name`}>
                  {t("Package name")}
                  <span aria-hidden="true" className="text-destructive">
                    {" "}
                    *
                  </span>
                </Label>
                <Input id={`${formId}-name`} maxLength={200} aria-invalid={!draft.name.trim() || undefined} value={draft.name} onChange={(event) => onPatchHeader({ name: event.target.value })} />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor={`${formId}-description`}>{t("Description")}</Label>
                <Textarea id={`${formId}-description`} rows={2} maxLength={1000} value={draft.description ?? ""} onChange={(event) => onPatchHeader({ description: event.target.value })} />
              </div>
            </div>
          ) : (
            <p className="text-sm">{draft.description || t("No description provided")}</p>
          )}
          <p className="flex flex-wrap gap-1.5 text-xs">
            <Badge variant="outline">{draft.costType}</Badge>
            <Badge variant="outline">{draft.department || t("All departments")}</Badge>
            <Badge variant="outline">{draft.projectType || t("All project types")}</Badge>
          </p>
        </section>

        <section className="grid gap-2" aria-label={t("Activity defaults")}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold">{t("Activity defaults")}</h3>
            <span className="text-muted-foreground text-xs">
              {draft.lines.length} {t("activities")}
            </span>
          </div>
          <p className="text-muted-foreground text-xs">{t("Defaults can be adjusted when applying this package to an estimate.")}</p>
          <ol className="grid gap-2">
            {draft.lines.map((line, index) => (
              <li key={index} className="grid gap-2 rounded-md border p-3" aria-label={line.activity || `${t("Activity")} ${index + 1}`}>
                {editable ? (
                  <label className="grid gap-1 text-xs">
                    {t("Activity")}
                    <Input maxLength={300} value={line.activity} onChange={(event) => onPatchLine(index, { activity: event.target.value })} />
                  </label>
                ) : (
                  <strong className="text-sm">{line.activity}</strong>
                )}
                <span className="text-muted-foreground text-xs">
                  {line.department} · {line.level} · {line.provider === "Supplier" ? tri("ค่าแรงผู้ขาย", "Supplier man-hour", "外注工数") : tri("วิศวกรในทีม", "In-house engineer", "社内エンジニア")}
                  {line.provider === "Supplier" && line.referenceDailyRate
                    ? ` · ${tri("อัตราอ้างอิง", "reference rate", "参考単価")} ${Number(line.referenceDailyRate).toLocaleString()} / ${tri("วัน", "day", "日")}`
                    : ""}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <label className="grid gap-1 text-xs">
                    {t("People")}
                    {editable ? (
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="0.01"
                        value={shownNumber(line.defaultEngineers ?? 1)}
                        onChange={(event) => onPatchLine(index, { defaultEngineers: numberInput(event.target.value) })}
                      />
                    ) : (
                      <span className="text-sm">{line.defaultEngineers ?? 1}</span>
                    )}
                  </label>
                  <label className="grid gap-1 text-xs">
                    {t(line.rateBasis === "Hourly" ? "Hours" : "Man-days")}
                    {editable ? (
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0.01"
                        step="0.01"
                        value={shownNumber(line.rateBasis === "Hourly" ? (line.defaultHours ?? Number.NaN) : (line.defaultManDays ?? 1))}
                        onChange={(event) => onPatchLine(index, line.rateBasis === "Hourly" ? { defaultHours: numberInput(event.target.value) } : { defaultManDays: numberInput(event.target.value) })}
                      />
                    ) : (
                      <span className="text-sm">{line.rateBasis === "Hourly" ? (line.defaultHours ?? "—") : (line.defaultManDays ?? 1)}</span>
                    )}
                  </label>
                  <div className="grid gap-1 text-xs">
                    <span>{t("ERP category")}</span>
                    {editable ? (
                      <OptionSelect
                        ariaLabel={`${t("ERP category")} ${line.activity}`}
                        value={line.defaultErpCategory ?? null}
                        options={ERP_CATEGORIES.map((category) => ({ value: category, label: category }))}
                        clearable
                        placeholder={t("Choose a category")}
                        onChange={(next) => onPatchLine(index, { defaultErpCategory: next == null ? null : String(next) })}
                      />
                    ) : (
                      <span className="text-sm">{line.defaultErpCategory || t("Choose a category")}</span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t pt-3" data-guide="laborPackage.actions">
          {saving ? (
            <span role="status" className="text-muted-foreground mr-auto flex items-center gap-2 text-xs">
              <NamedIcon name="loader-circle" className="size-4 animate-spin" />
              {t("Saving…")}
            </span>
          ) : null}
          {editable && missingHeader ? (
            <span className="text-destructive mr-auto text-xs">{tri("ใส่รหัสและชื่อชุดค่าแรงก่อนบันทึก", "Enter the package code and name before saving.", "保存前にコードと名称を入力してください。")}</span>
          ) : null}
          {!copying && status === "Active" && canEditDraft ? (
            <Button type="button" disabled={saving} onClick={onStartCopy} data-guide="laborPackage.copy">
              <NamedIcon name="copy" className="size-4" />
              {t("Create draft copy")}
            </Button>
          ) : null}
          {!copying && dirty && status === "Draft" ? (
            <Button type="button" variant="ghost" disabled={saving} onClick={onDiscard}>
              {t("Discard changes")}
            </Button>
          ) : null}
          {copying ? (
            <Button type="button" variant="ghost" disabled={saving} onClick={onCancelCopy}>
              {t("Cancel copy")}
            </Button>
          ) : null}
          {editable ? (
            <Button type="button" variant={canPublish && !copying ? "outline" : "default"} disabled={saving || missingHeader} onClick={() => onSave(false)} data-guide="laborPackage.saveDraft">
              <NamedIcon name="check" className="size-4" />
              {t("Save draft")}
            </Button>
          ) : null}
          {editable && !copying && canPublish ? (
            <Button type="button" disabled={saving || missingHeader} onClick={() => onSave(true)} data-guide="laborPackage.publish">
              <NamedIcon name="circle-check" className="size-4" />
              {t("Publish for team")}
            </Button>
          ) : null}
          {editable && !copying && !canPublish ? <p className="text-muted-foreground w-full text-right text-xs">{t("Ask a master-data editor to review and publish this draft.")}</p> : null}
        </footer>
      </section>
    </TomasUi>
  );
}
