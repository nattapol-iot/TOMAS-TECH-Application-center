"use client";

import { Button, Collapsible, CollapsibleContent, CollapsibleTrigger, Input, Label, NamedIcon, Notice, OptionSelect, Textarea } from "@tomas-tc/ui";
import { useId, useState, type ReactNode, type RefObject } from "react";
import { ApiClientError, updateInquiryProjectType, type BootstrapData, type CreateInquiryInput, type InquiryDetail, type InquirySummary } from "../api-client";
import type { CrmRecord } from "../production/CrmScreens";
import { useT } from "../i18n";
import { CrmDialog, EntityPicker } from "./CrmForms";
import { Section } from "./CrmKitParts";
import { TomasUi } from "./TomasUi";

export function InquiryProjectTypeModal({
  detail,
  projectTypes,
  onClose,
  onReload,
  onSaved,
}: {
  detail: Pick<InquiryDetail, "id" | "number" | "projectType" | "rowVersion">;
  projectTypes: readonly string[];
  onClose: () => void;
  onReload: () => Promise<void>;
  onSaved: (updated: { projectType: string; rowVersion: string }) => void;
}) {
  const t = useT();
  const formId = useId();
  const [projectType, setProjectType] = useState(detail.projectType);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ key: string; detail?: string; conflict?: boolean } | null>(null);
  const canSave = Boolean(projectType && projectType !== detail.projectType && !failure?.conflict);
  const save = async () => {
    if (busy || !canSave) return;
    setBusy(true);
    setFailure(null);
    try {
      onSaved(await updateInquiryProjectType(detail.id, { projectType, rowVersion: detail.rowVersion }));
    } catch (error) {
      const conflict = error instanceof ApiClientError && error.status === 409;
      setFailure(conflict ? { key: "Inquiry.projectTypeChanged", conflict } : { key: "CRM.error", detail: error instanceof Error ? error.message : undefined });
    } finally {
      setBusy(false);
    }
  };
  return (
    <CrmDialog
      title={t("Inquiry.editProjectType")}
      description={detail.number}
      size="sm"
      fitVisibleViewport
      dirty={false}
      busy={busy}
      failure={failure}
      formId={formId}
      saveGuide="inquiry.projectTypeSave"
      submitDisabled={!canSave}
      onClose={onClose}
      onReload={() => {
        onClose();
        void onReload();
      }}
      onSubmit={() => void save()}
    >
      <KitLabel label={t("Project type")} hint={t("Inquiry.projectTypeHint")} guide="inquiry.projectTypeSelect">
        {(id) => (
          <OptionSelect
            id={id}
            value={projectType || null}
            placeholder={t("Select project type")}
            disabled={busy || failure?.conflict}
            options={[...new Set([detail.projectType, ...projectTypes])].filter(Boolean).map((type) => ({ value: type, label: type }))}
            onChange={(value) => {
              if (value != null) setProjectType(String(value));
            }}
          />
        )}
      </KitLabel>
    </CrmDialog>
  );
}

export function InquiryCreateHeader({ busy, onBack }: { busy: boolean; onBack: () => void }) {
  const t = useT();
  return (
    <TomasUi>
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
        <Button variant="ghost" size="sm" type="button" className="self-start" disabled={busy} onClick={onBack}>
          <NamedIcon name="arrow-left" /> {t("CRM.rfqTitle")}
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-foreground">{t("CRM.receiveRfq")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("CRM.receiveRfqHint")}</p>
        </div>
      </div>
    </TomasUi>
  );
}

export function InquiryCreateActions({ busy, canSave, error, uploadStatus, onBack }: { busy: boolean; canSave: boolean; error: string; uploadStatus: string; onBack: () => void }) {
  const t = useT();
  return (
    <TomasUi>
      <div className="grid gap-2 rounded-md border bg-card p-3 shadow-sm">
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {busy ? (
            <p role="status" className="mr-auto text-sm text-muted-foreground">
              {uploadStatus || t("CRM.savingInquiry")}
            </p>
          ) : null}
          <Button variant="outline" type="button" disabled={busy} onClick={onBack}>
            {t("Cancel")}
          </Button>
          <Button type="submit" disabled={busy || !canSave} data-guide="inquiry.save">
            <NamedIcon name="check" /> {t(busy ? "CRM.savingInquiry" : "CRM.saveInquiry")}
          </Button>
        </div>
      </div>
    </TomasUi>
  );
}

export function InquiryCreateProjectFields({
  name,
  projectType,
  requirement,
  types,
  linked,
  busy,
  onName,
  onType,
  onRequirement,
}: {
  name: string;
  projectType: string;
  requirement: string;
  types: readonly string[];
  linked: boolean;
  busy: boolean;
  onName: (value: string) => void;
  onType: (value: string) => void;
  onRequirement: (value: string) => void;
}) {
  const t = useT();
  const id = useId();
  return (
    <TomasUi>
      <Section title={t("Inquiry.createProject")} flush>
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          <div className="grid min-w-0 gap-2" data-guide="inquiry.projectName">
            <Label htmlFor={`${id}-name`}>{t("Project Name")} *</Label>
            <Input id={`${id}-name`} required maxLength={300} value={name} readOnly={linked} disabled={busy} onChange={(event) => onName(event.target.value)} />
          </div>
          <div className="grid min-w-0 gap-2" data-guide="inquiry.createProjectType">
            <Label htmlFor={`${id}-type`}>{t("Project type")}</Label>
            <OptionSelect
              id={`${id}-type`}
              value={projectType}
              disabled={busy}
              options={types.map((type) => ({ value: type, label: type }))}
              onChange={(value) => {
                if (value != null) onType(String(value));
              }}
            />
          </div>
          <div className="grid min-w-0 gap-2 sm:col-span-2" data-guide="inquiry.requirement">
            <Label htmlFor={`${id}-requirement`}>{t("Customer Requirement")}</Label>
            <Textarea id={`${id}-requirement`} maxLength={20000} rows={3} value={requirement} readOnly={linked} disabled={busy} onChange={(event) => onRequirement(event.target.value)} />
          </div>
        </div>
      </Section>
    </TomasUi>
  );
}

export function InquiryFieldGroup({ title, children }: { title: string; children: ReactNode }) {
  const t = useT();
  return (
    <TomasUi>
      <Section title={t(title)} flush>
        <div className="grid gap-4 p-4 md:grid-cols-2">{children}</div>
      </Section>
    </TomasUi>
  );
}

type PickOption = { value: string; label: string; detail?: string; keywords?: string };

export function InquiryCustomerControls({
  customerId,
  customers,
  contact,
  contactOptions,
  contactKey,
  contactDetail,
  disabled,
  loading,
  error,
  onCustomer,
  onContact,
  onName,
  onAddCustomer,
  onAddContact,
  reload,
}: {
  customerId: string;
  customers: PickOption[];
  contact: string;
  contactOptions: PickOption[];
  contactKey: string;
  contactDetail?: string;
  disabled?: boolean;
  loading: boolean;
  error: string;
  onCustomer: (value: string) => void;
  onContact: (value: string) => void;
  onName: (value: string) => void;
  onAddCustomer?: () => void;
  onAddContact?: () => void;
  reload: () => void;
}) {
  const t = useT();
  const id = useId();
  return (
    <InquiryFieldGroup title="Inquiry.createCustomer">
      <div className="grid min-w-0 content-start gap-2" data-guide="inquiry.customer">
        <Label htmlFor={`${id}-customer`}>{t("บริษัทที่รับงานด้วย / Contracting customer *")}</Label>
        <EntityPicker
          id={`${id}-customer`}
          ariaLabel={t("บริษัทที่รับงานด้วย / Contracting customer *")}
          required
          value={customerId}
          options={customers}
          onChange={onCustomer}
          disabled={disabled}
          placeholder={t("CRM.searchCustomer")}
        />
        {onAddCustomer ? (
          <Button className="justify-self-start" variant="outline" size="sm" type="button" disabled={disabled} onClick={onAddCustomer}>
            <NamedIcon name="plus" />
            {t("Inquiry.newCustomer")}
          </Button>
        ) : null}
      </div>
      <div className="grid min-w-0 content-start gap-2">
        <Label htmlFor={`${id}-contact`}>{t("ผู้ติดต่อของเรื่องนี้")}</Label>
        <OptionSelect
          id={`${id}-contact`}
          value={contactKey || null}
          options={contactOptions}
          disabled={disabled || !customerId || loading}
          placeholder={t(!customerId ? "Inquiry.chooseCustomerFirst" : loading ? "Inquiry.loadingContacts" : "Inquiry.chooseContact")}
          onChange={(value) => onContact(String(value ?? ""))}
        />
        <Input
          aria-label={t("ชื่อผู้ติดต่อสำหรับ Inquiry นี้")}
          disabled={disabled || !customerId}
          maxLength={200}
          placeholder={t("ชื่อผู้ติดต่อ (กรอกเฉพาะเรื่องนี้ได้)")}
          value={contact}
          onChange={(event) => onName(event.target.value)}
        />
        {contactDetail ? <p className="break-words text-xs text-muted-foreground">{contactDetail}</p> : null}
        {onAddContact ? (
          <Button className="justify-self-start" variant="outline" size="sm" type="button" disabled={disabled} onClick={onAddContact}>
            <NamedIcon name="plus" />
            {t("Inquiry.newContact")}
          </Button>
        ) : null}
        {error ? (
          <Notice tone="warning">
            <span>{error}</span>{" "}
            <Button variant="ghost" size="sm" type="button" onClick={reload}>
              {t("Try again")}
            </Button>
          </Notice>
        ) : null}
      </div>
    </InquiryFieldGroup>
  );
}

export function InquiryEndUserControls({
  options,
  value,
  canUseCustomer,
  disabled,
  onChange,
  useCustomer,
  onAdd,
}: {
  options: PickOption[];
  value: number | null;
  canUseCustomer: boolean;
  disabled?: boolean;
  onChange: (id: number | null) => void;
  useCustomer: () => void;
  onAdd?: () => void;
}) {
  const t = useT();
  const id = useId();
  return (
    <TomasUi>
      <Section title={t("Inquiry.endUserSection")} guide="inquiry.endUser" flush>
        <div className="grid min-w-0 gap-2 p-4">
          <Label htmlFor={id}>{t("End user / บริษัทผู้ใช้งานปลายทาง")}</Label>
          <EntityPicker
            id={id}
            ariaLabel={t("End user / บริษัทผู้ใช้งานปลายทาง")}
            value={value ? String(value) : ""}
            options={options}
            disabled={disabled}
            placeholder={t("ยังไม่ระบุ / Not specified")}
            onChange={(next) => onChange(next ? Number(next) : null)}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={disabled || !canUseCustomer} onClick={useCustomer}>
              {t("บริษัทเดียวกับผู้ว่าจ้าง / Same customer")}
            </Button>
            {onAdd ? (
              <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={onAdd}>
                <NamedIcon name="plus" />
                {t("เพิ่มบริษัท / New company")}
              </Button>
            ) : null}
          </div>
        </div>
      </Section>
    </TomasUi>
  );
}

type SetForm = <K extends keyof CreateInquiryInput>(field: K, value: CreateInquiryInput[K]) => void;

export function InquiryCreateBasics({
  form,
  minDate,
  team,
  linked,
  busy,
  endUser,
  set,
}: {
  form: CreateInquiryInput;
  minDate: string;
  team: BootstrapData["team"];
  linked: boolean;
  busy: boolean;
  endUser: ReactNode;
  set: SetForm;
}) {
  const t = useT();
  return (
    <>
      {endUser}
      <InquiryFieldGroup title="Inquiry.createRouting">
        <KitLabel label={t("CRM.customerRfq")} hint={t("CRM.customerRfqHint")}>
          {(id) => <Input id={id} maxLength={100} disabled={busy} value={form.rfqNo} onChange={(event) => set("rfqNo", event.target.value)} />}
        </KitLabel>
        <KitLabel label={t("Sales Owner")}>
          {(id) => (
            <OptionSelect
              id={id}
              disabled={busy || linked}
              value={form.salesOwner ?? ""}
              options={[...new Set([form.salesOwner ?? "", ...team.map((member) => member.name)])].filter(Boolean).map((name) => ({ value: name, label: name }))}
              onChange={(value) => {
                if (value != null) set("salesOwner", String(value));
              }}
            />
          )}
        </KitLabel>
        <KitLabel label={t("กำหนดตอบกลับ / Estimate due")} guide="inquiry.due">
          {(id) => <Input id={id} type="date" required min={minDate} disabled={busy} value={form.dueDate} onChange={(event) => set("dueDate", event.target.value)} />}
        </KitLabel>
      </InquiryFieldGroup>
    </>
  );
}

function KitLabel({ label, hint, guide, children }: { label: string; hint?: string; guide?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="grid min-w-0 content-start gap-2" data-guide={guide}>
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export function InquiryCreateDetails({
  form,
  minDate,
  engineers,
  grades,
  linked,
  busy,
  set,
}: {
  form: CreateInquiryInput;
  minDate: string;
  engineers: BootstrapData["team"];
  grades: readonly { value: string; label: string }[];
  linked: boolean;
  busy: boolean;
  set: SetForm;
}) {
  const t = useT();
  return (
    <TomasUi>
      <Collapsible className="rounded-lg border border-border bg-card">
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" className="w-full justify-between p-4" data-guide="inquiry.more">
            {t("Inquiry.createMore")} <NamedIcon name="chevron-down" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="grid gap-4 border-t p-4 sm:grid-cols-2">
          <KitLabel label={t("Estimate Owner")}>
            {(id) => (
              <EntityPicker
                id={id}
                ariaLabel={t("Estimate Owner")}
                required
                value={String(form.estimateOwnerId || "")}
                disabled={busy}
                options={engineers.map((member) => ({ value: String(member.id), label: member.name, detail: member.department }))}
                onChange={(value) => set("estimateOwnerId", Number(value))}
              />
            )}
          </KitLabel>
          <KitLabel label={t("Priority")}>
            {(id) => (
              <OptionSelect
                id={id}
                disabled={busy}
                value={form.priority}
                options={["Low", "Normal", "High", "Urgent"].map((value) => ({ value, label: t(value) }))}
                onChange={(value) => {
                  if (value != null) set("priority", String(value));
                }}
              />
            )}
          </KitLabel>
          <KitLabel label={t("Project Probability")} hint={t("0% = unlikely, 100% = highly likely")}>
            {(id) => (
              <Input
                id={id}
                type="number"
                min={0}
                max={100}
                step={5}
                disabled={busy}
                value={form.projectProbability ?? 25}
                onChange={(event) => set("projectProbability", Number(event.target.value))}
              />
            )}
          </KitLabel>
          <KitLabel label={t("Customer Interest Grade")}>
            {(id) => (
              <OptionSelect
                id={id}
                disabled={busy}
                value={form.customerInterestGrade ?? "C"}
                options={[...grades]}
                onChange={(value) => {
                  if (value != null) set("customerInterestGrade", String(value));
                }}
              />
            )}
          </KitLabel>
          {(
            [
              ["qualificationNote", "Qualification Note", 2000],
              ["background", "Project Background", 20000],
              ["scopeSummary", "Scope Summary", 20000],
              ["technical", "Technical Requirement", 20000],
              ["remark", "Remark", 20000],
            ] as const
          ).map(([key, label, maxLength]) => (
            <KitLabel key={key} label={t(label)}>
              {(id) => (
                <Textarea
                  id={id}
                  rows={2}
                  maxLength={maxLength}
                  disabled={busy}
                  readOnly={linked && key === "scopeSummary"}
                  value={form[key] ?? ""}
                  onChange={(event) => set(key, event.target.value)}
                />
              )}
            </KitLabel>
          ))}
          <KitLabel label={t("Target Delivery")}>
            {(id) => <Input id={id} type="date" min={minDate} disabled={busy} value={form.targetDelivery} onChange={(event) => set("targetDelivery", event.target.value)} />}
          </KitLabel>
          {(
            [
              ["siteLocation", "Site Location"],
              ["standard", "Customer Standard"],
              ["special", "Special Requirement"],
            ] as const
          ).map(([key, label]) => (
            <KitLabel key={key} label={t(label)}>
              {(id) => (
                <Input
                  id={id}
                  disabled={busy}
                  maxLength={key === "siteLocation" ? 300 : undefined}
                  readOnly={linked && key === "siteLocation"}
                  value={form[key]}
                  onChange={(event) => set(key, event.target.value)}
                />
              )}
            </KitLabel>
          ))}
        </CollapsibleContent>
      </Collapsible>
    </TomasUi>
  );
}

export function InquiryCreateAttachments({
  fileRef,
  files,
  categories,
  busy,
  addFiles,
  changeCategory,
  remove,
}: {
  fileRef: RefObject<HTMLInputElement | null>;
  files: { file: File; category: string }[];
  categories: readonly string[];
  busy: boolean;
  addFiles: (files: FileList) => void;
  changeCategory: (index: number, category: string) => void;
  remove: (index: number) => void;
}) {
  const t = useT();
  return (
    <TomasUi>
      <Section title={t("Inquiry Attachments")} subtitle={t("PDF, Office, DWG/DXF, STEP/IGES, Outlook email, ZIP/RAR/7z or image — maximum 50 MB per file")} guide="inquiry.attach" flush>
        <div className="grid gap-3 p-4">
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            disabled={busy}
            onChange={(event) => {
              if (event.target.files) addFiles(event.target.files);
              event.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="min-h-16 w-full whitespace-normal border-dashed text-center"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              if (!busy) addFiles(event.dataTransfer.files);
            }}
          >
            <NamedIcon name="upload" /> {t("Drag and drop files here or click to browse")}
          </Button>
          {files.length > 0 ? (
            <ul className="grid gap-2">
              {files.map((entry, index) => (
                <li key={`${entry.file.name}-${index}`} className="grid min-w-0 gap-2 rounded-md border p-2">
                  <span className="text-sm break-all">{entry.file.name}</span>
                  <div className="flex min-w-0 gap-2">
                    <OptionSelect
                      ariaLabel={t("Category")}
                      value={entry.category}
                      disabled={busy}
                      options={categories.map((value) => ({ value, label: t(value) }))}
                      onChange={(value) => {
                        if (value != null) changeCategory(index, String(value));
                      }}
                    />
                    <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={`${t("Remove")} ${entry.file.name}`} onClick={() => remove(index)}>
                      <NamedIcon name="trash" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </Section>
    </TomasUi>
  );
}

export function InquiryRelatedWork({
  customerId,
  inquiries,
  opportunities,
  failed,
  canConvert,
  disabled,
  onOpen,
  onSelect,
  onRetry,
}: {
  customerId: number;
  inquiries?: InquirySummary[];
  opportunities?: CrmRecord[];
  failed: boolean;
  canConvert: boolean;
  disabled: boolean;
  onOpen: (id: number) => void;
  onSelect: (row: CrmRecord) => void;
  onRetry: () => void;
}) {
  const t = useT();
  return (
    <TomasUi>
      <Section title={t("CRM.existingRfqWork")} subtitle={t("CRM.existingRfqHint")} flush>
        <div className="grid gap-3 p-4 text-sm">
          {!customerId ? (
            <p className="text-muted-foreground">{t("CRM.chooseCustomerForMatches")}</p>
          ) : failed ? (
            <Notice tone="warning">
              {t("CRM.error")}{" "}
              <Button size="sm" variant="ghost" type="button" onClick={onRetry}>
                {t("Try again")}
              </Button>
            </Notice>
          ) : !inquiries || !opportunities ? (
            <p role="status" className="text-muted-foreground">
              {t("CRM.loading")}
            </p>
          ) : !inquiries.length && !opportunities.length ? (
            <p className="text-muted-foreground">{t("CRM.noExistingRfqWork")}</p>
          ) : (
            <>
              {inquiries.length ? <h3 className="font-medium">{t("CRM.existingInquiries")}</h3> : null}
              {inquiries.map((row) => (
                <div className="grid min-w-0 justify-items-start gap-2 rounded-md border p-2" key={row.id}>
                  <span className="break-words">
                    {row.number} · {row.projectName} · {t(row.status)}
                  </span>
                  <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onOpen(row.id)}>
                    {t("CRM.openExistingInquiry")}
                  </Button>
                </div>
              ))}
              {opportunities.length ? <h3 className="font-medium">{t("CRM.existingOpportunities")}</h3> : null}
              {opportunities.map((row) => {
                const linked = row.inquiryId && !["Approved", "Cancelled"].includes(String(row.inquiryStatus));
                const usable = canConvert && !["WON", "LOST", "ON_HOLD"].includes(String(row.stage));
                return (
                  <div className="grid min-w-0 justify-items-start gap-2 rounded-md border p-2" key={String(row.id)}>
                    <span className="break-words">
                      {String(row.opportunityNo)} · {String(row.name)} · {t(`CRM.${row.stage}`)}
                    </span>
                    {linked || usable ? (
                      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => (linked ? onOpen(Number(row.inquiryId)) : onSelect(row))}>
                        {t(linked ? "CRM.openInquiry" : "CRM.useOpportunity")}
                      </Button>
                    ) : null}
                  </div>
                );
              })}
              <p className="text-muted-foreground">{t("CRM.matchLimit")}</p>
            </>
          )}
        </div>
      </Section>
    </TomasUi>
  );
}

export function InquiryCreateSource({ source, busy, unlink }: { source: string | null; busy: boolean; unlink: () => void }) {
  const t = useT();
  return (
    <TomasUi>
      <div className="grid min-w-0 gap-2 rounded-lg border border-border bg-card p-4" data-guide="inquiry.crm" role="status">
        <div className="flex items-center gap-2 font-medium">
          <NamedIcon name="link" />
          {t(source ? "CRM.pendingOpportunity" : "CRM.noOpportunitySelected")}
        </div>
        {source ? <p className="text-sm break-words">{source}</p> : null}
        <p className="text-sm text-muted-foreground">{t(source ? "CRM.linkedIntakeHint" : "CRM.directSaveHint")}</p>
        {source ? (
          <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={busy} onClick={unlink}>
            {t("CRM.unlinkOpportunity")}
          </Button>
        ) : null}
      </div>
    </TomasUi>
  );
}
