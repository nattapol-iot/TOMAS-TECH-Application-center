"use client";
/*
 * Parts the Estimate Cost dialogs on @tomas-tc/ui share (UX audit 2026-11-28, owner: "ใช้ Tomas UI แบบหน้า CRM").
 *
 * The dialog shell is CRM's own (CrmDialog: one Save, one Cancel, a changed form asks before closing, the opener gets the
 * focus back, and on a phone the dialog stays on the screen). Here: a labelled field whose hint and error are tied to
 * its control, the supplier picker (CRM's EntityPicker over the supplier register), the "waiting for price" mark and the
 * three-language words of these dialogs. No old app component is rendered inside these parts.
 */
import { Badge, Label } from "@tomas-tc/ui";
import type { ReactNode } from "react";
import { ApiClientError, type BootstrapData } from "../api-client";
import { useLanguage } from "../i18n";
import { supplierPickerOptions, pickerValueOf, pickedId } from "../../../lib/estimate-picker-options";
import type { CrmFailure } from "../production/crm-records";
import { EntityPicker } from "./CrmForms";

export type Tri = (th: string, en: string, ja: string) => string;
/** The words of these dialogs, in the language the app shows now. */
export function useTri(): Tri {
  const { lang } = useLanguage();
  return (th, en, ja) => (lang === "TH" ? th : lang === "JP" ? ja : en);
}
export function useMoney() {
  const { lang } = useLanguage();
  const locale = lang === "TH" ? "th-TH" : lang === "JP" ? "ja-JP" : "en-GB";
  return (value: number) => new Intl.NumberFormat(locale, { style: "currency", currency: "THB", maximumFractionDigits: 2 }).format(Number.isFinite(value) ? value : 0);
}

/** The ids a field's control points at with aria-describedby: its hint and, when there is one, its error. */
export const describedBy = (id: string, hint?: unknown, error?: unknown) => [error ? `${id}-error` : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;

/** A label, its control, one line of help and the error under it (CRM's field layout). */
export function KitField({
  id,
  label,
  required,
  hint,
  error,
  wide,
  guide,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  wide?: boolean;
  guide?: string;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "grid min-w-0 content-start gap-1.5 sm:col-span-2" : "grid min-w-0 content-start gap-1.5"} data-guide={guide}>
      <Label htmlFor={id}>
        {label}
        {required ? (
          <span aria-hidden="true" className="text-destructive">
            {" "}
            *
          </span>
        ) : null}
      </Label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-destructive text-xs">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A supplier from the register, found by name, code or ERP code; an unlisted chosen one stays visible as inactive. */
export function SupplierPicker({
  id,
  value,
  suppliers,
  onChange,
  required,
  invalid,
  describedBy: described,
  ariaLabel,
  disabled,
}: {
  id: string;
  value: number | null | undefined;
  suppliers: BootstrapData["suppliers"];
  onChange: (supplierId: number | undefined) => void;
  required?: boolean;
  invalid?: boolean;
  /** The id of the message that says what is wrong, when one is shown. */
  describedBy?: string;
  ariaLabel: string;
  disabled?: boolean;
}) {
  const tri = useTri();
  const options = supplierPickerOptions(suppliers, value, (missing) => `${tri("ผู้ขาย #", "Supplier #", "仕入先 #")}${missing} ${tri("(ไม่ใช้งานแล้ว)", "(inactive)", "(無効)")}`).map((option) => ({
    value: option.value,
    label: option.label,
    detail: option.detail,
    keywords: option.searchText,
  }));
  return (
    <EntityPicker
      id={id}
      value={pickerValueOf(value)}
      options={options}
      ariaLabel={ariaLabel}
      placeholder={tri("พิมพ์ชื่อหรือรหัสผู้ขาย", "Type a supplier name or code", "仕入先の名称またはコードを入力")}
      required={required}
      clearable={!required}
      disabled={disabled}
      invalid={invalid}
      describedBy={described}
      onChange={(next) => onChange(pickedId(next))}
    />
  );
}

/** A zero-price line: visibly waiting for its price, never shown as priced. */
export function WaitingForPrice({ className }: { className?: string }) {
  const tri = useTri();
  return (
    <Badge variant="outline" className={`border-amber-300 bg-amber-50 text-amber-800 ${className ?? ""}`}>
      {tri("รอราคา", "Waiting for price", "価格待ち")}
    </Badge>
  );
}

/** A refused save as the dialog shows it: the API's own words, and a reload link on a 409. */
export function failureOf(error: unknown, tri: Tri): CrmFailure {
  if (error instanceof ApiClientError) {
    if (error.status === 409) return { key: tri("ข้อมูลเปลี่ยนไปแล้ว", "The estimate changed in the meantime.", "見積がその間に変更されました。"), detail: error.message, conflict: true };
    if (error.status === 403) return { key: tri("บัญชีนี้ไม่มีสิทธิ์บันทึกรายการนี้", "This account may not save this line.", "このアカウントではこの明細を保存できません。"), detail: error.message };
    return { key: tri("บันทึกไม่สำเร็จ", "Could not save.", "保存できませんでした。"), detail: error.message };
  }
  return { key: tri("บันทึกไม่สำเร็จ", "Could not save.", "保存できませんでした。"), detail: error instanceof Error ? error.message : String(error) };
}

/** Focus the first field named in errors (by its control id), after React has drawn the errors. */
export function focusFirst(formId: string, order: readonly string[], errors: Record<string, string>) {
  const first = order.find((key) => errors[key]) ?? Object.keys(errors)[0];
  if (first) setTimeout(() => document.getElementById(`${formId}-${first}`)?.focus(), 0);
}

/** Whole numbers and up to four decimals, as decimal(19,4) stores them. */
export const fourDecimals = (value: number) => Math.abs(value * 10000 - Math.round(value * 10000)) <= Math.max(1e-7, Number.EPSILON * Math.abs(value * 10000));
/** An <input type="number"> value: NaN while empty, so a required number can say it is missing. */
export const numberInput = (raw: string) => (raw.trim() === "" ? Number.NaN : Number(raw));
export const shownNumber = (value: number) => (Number.isFinite(value) ? String(value) : "");
