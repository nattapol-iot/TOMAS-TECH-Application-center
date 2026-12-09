"use client";

import { Button, Checkbox, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label, NamedIcon, RadioGroup, RadioGroupItem } from "@tomas-tc/ui";
import { useId, useMemo, useState } from "react";
import { useT } from "../i18n";
import { TomasUi } from "./TomasUi";
import { KitDialogFrame } from "./VisibleFrame";

/**
 * A line of the project's customer quotations (QT) in the ERP. The quoted cost is the internal cost the QT line was priced on; the
 * customer's price never reaches the app.
 */
export type QuotationLineOption = {
  id: number;
  quotationNumber: string;
  lineNumber: string;
  category: string;
  description: string;
  quantity?: number | null;
  unit?: string;
  quotedCost?: number | null;
};

/** What a PR line says of the QT: the QT lines it is bought for, or that it is on no QT yet. */
export type QuotationChoice = { ids: number[]; none: boolean };

/** Lines drawn at once; search narrows the rest. */
const SHOWN = 200;
const figure = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 2 });
const searchText = (line: QuotationLineOption) => `${line.quotationNumber} ${line.lineNumber} ${line.category} ${line.description}`.toLocaleLowerCase();

/**
 * Choose the QT lines a PR line is bought for. Each QT is a group that opens to preview its lines with what they are, how many and their
 * quoted cost. With `allowNone`, the line can say it is on no QT yet instead (the server offers that only where such a line can be sent).
 */
export default function PrQuotationPicker({
  lines,
  ids,
  none,
  allowNone,
  item,
  rowNumber,
  onClose,
  onApply,
}: {
  lines: QuotationLineOption[];
  ids: number[];
  none: boolean;
  allowNone: boolean;
  item: string;
  rowNumber: number;
  onClose: () => void;
  onApply: (choice: QuotationChoice) => void;
}) {
  const t = useT();
  const id = useId();
  const [search, setSearch] = useState("");
  const [noQt, setNoQt] = useState(allowNone && none);
  const [chosen, setChosen] = useState(() => new Set(lines.filter((line) => ids.includes(line.id)).map((line) => line.id)));
  const [opener] = useState(() => document.activeElement);
  // Each QT with its lines, in the order the ERP lists them.
  const quotations = useMemo(() => {
    const byNumber = new Map<string, QuotationLineOption[]>();
    for (const line of lines) byNumber.set(line.quotationNumber, [...(byNumber.get(line.quotationNumber) ?? []), line]);
    return [...byNumber].map(([number, rows]) => ({ number, rows }));
  }, [lines]);
  // A QT starts open when it holds a line already chosen, or when there are only one or two.
  const [open, setOpen] = useState(
    () => new Set(quotations.filter((quotation) => quotations.length <= 2 || quotation.rows.some((line) => ids.includes(line.id))).map((quotation) => quotation.number)),
  );
  const words = search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const shown = quotations
    .map((quotation) => ({ ...quotation, rows: words.length ? quotation.rows.filter((line) => words.every((word) => searchText(line).includes(word))) : quotation.rows }))
    .filter((quotation) => quotation.rows.length);
  const chosenLines = lines.filter((line) => chosen.has(line.id));
  const toggle = (lineId: number, checked: boolean) =>
    setChosen((previous) => {
      const next = new Set(previous);
      if (checked) next.add(lineId);
      else next.delete(lineId);
      return next;
    });
  const toggleOpen = (number: string) =>
    setOpen((previous) => {
      const next = new Set(previous);
      if (next.has(number)) next.delete(number);
      else next.add(number);
      return next;
    });
  let budget = SHOWN;
  let cut = false;

  return (
    <TomasUi>
      <KitDialogFrame>
        <Dialog
          open
          onOpenChange={(isOpen) => {
            if (!isOpen) onClose();
          }}
        >
          <DialogContent
            className="flex max-h-[calc(100%-2rem)] flex-col gap-3 sm:max-w-3xl"
            onCloseAutoFocus={(event) => {
              if (!(opener instanceof HTMLElement) || !opener.isConnected) return;
              event.preventDefault();
              opener.focus();
            }}
          >
            <DialogHeader className="min-w-0 pr-7">
              <DialogTitle>
                {t("PRQT.column")} · #{rowNumber}
              </DialogTitle>
              <DialogDescription>{t("PRQT.help")}</DialogDescription>
              {item ? (
                <p className="text-muted-foreground truncate text-sm" title={item}>
                  {item}
                </p>
              ) : null}
            </DialogHeader>
            {allowNone ? (
              <RadioGroup value={noQt ? "none" : "link"} onValueChange={(next) => setNoQt(next === "none")} aria-label={t("PRQT.column")} className="grid gap-2 sm:grid-cols-2">
                <div className="flex items-start gap-2 rounded-md border p-2.5">
                  <RadioGroupItem id={`${id}-link`} value="link" />
                  <Label htmlFor={`${id}-link`} className="grid gap-0.5 leading-snug font-normal">
                    <span>{t("PRQT.link")}</span>
                    <span className="text-muted-foreground text-xs">{t("PRQT.linkHelp")}</span>
                  </Label>
                </div>
                <div className="flex items-start gap-2 rounded-md border p-2.5">
                  <RadioGroupItem id={`${id}-none`} value="none" />
                  <Label htmlFor={`${id}-none`} className="grid gap-0.5 leading-snug font-normal">
                    <span>{t("PRQT.none")}</span>
                    <span className="text-muted-foreground text-xs">{t("PRQT.noneHelp")}</span>
                  </Label>
                </div>
              </RadioGroup>
            ) : null}
            {noQt ? null : (
              <>
                <Input value={search} onChange={(event) => setSearch(event.target.value)} aria-label={t("PRQT.search")} placeholder={t("PRQT.search")} />
                {chosenLines.length ? (
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t("PRQT.count")}>
                    {chosenLines.map((line) => (
                      <span key={line.id} className="bg-muted inline-flex max-w-full items-center gap-1 rounded px-2 py-0.5 text-xs" title={line.description}>
                        <span className="truncate">
                          {line.quotationNumber} · {line.lineNumber}
                        </span>
                        <button
                          type="button"
                          className="text-muted-foreground hover:text-foreground"
                          aria-label={`${t("PRQT.remove")} ${line.quotationNumber} · ${line.lineNumber}`}
                          onClick={() => toggle(line.id, false)}
                        >
                          <NamedIcon name="x" className="size-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                ) : null}
                <ul className="min-h-0 flex-1 overflow-y-auto rounded-md border">
                  {shown.map((quotation, index) => {
                    // A search opens every QT it finds lines in.
                    const expanded = words.length > 0 || open.has(quotation.number);
                    const picked = quotation.rows.filter((line) => chosen.has(line.id)).length;
                    const categories = [...new Set(quotation.rows.map((line) => line.category).filter(Boolean))].join(", ");
                    const rows = expanded ? quotation.rows.slice(0, budget) : [];
                    budget -= rows.length;
                    if (expanded && rows.length < quotation.rows.length) cut = true;
                    return (
                      <li key={quotation.number} className="border-b last:border-b-0">
                        <button
                          type="button"
                          className="bg-muted/40 hover:bg-muted flex w-full items-center gap-2 px-2.5 py-2 text-left"
                          aria-expanded={expanded}
                          aria-controls={`${id}-qt-${index}`}
                          disabled={words.length > 0}
                          onClick={() => toggleOpen(quotation.number)}
                        >
                          <NamedIcon name={expanded ? "chevron-down" : "chevron-right"} className="size-4 shrink-0" />
                          <span className="font-medium">{quotation.number}</span>
                          <span className="text-muted-foreground min-w-0 truncate text-xs">
                            {quotation.rows.length} {t("PRQT.lines")}
                            {categories ? ` · ${categories}` : ""}
                          </span>
                          {picked ? (
                            <span className="ml-auto shrink-0 text-xs font-medium">
                              {t("PRQT.count")} {picked}
                            </span>
                          ) : null}
                        </button>
                        {expanded ? (
                          <ul id={`${id}-qt-${index}`}>
                            {rows.map((line) => (
                              <li key={line.id} className="border-t">
                                <Label className="grid min-h-11 cursor-pointer grid-cols-[auto_3rem_minmax(0,1fr)_auto] items-start gap-x-3 px-2.5 py-2 font-normal">
                                  <Checkbox checked={chosen.has(line.id)} onCheckedChange={(checked) => toggle(line.id, checked === true)} />
                                  <span className="tabular-nums">{line.lineNumber}</span>
                                  <span className="grid min-w-0 gap-0.5 break-words">
                                    <span>{line.description || "—"}</span>
                                    {line.category ? <span className="text-muted-foreground text-xs">{line.category}</span> : null}
                                  </span>
                                  <span className="grid justify-items-end gap-0.5 text-xs whitespace-nowrap tabular-nums">
                                    {line.quantity !== null && line.quantity !== undefined ? (
                                      <span>
                                        {figure(line.quantity)} {line.unit ?? ""}
                                      </span>
                                    ) : null}
                                    {line.quotedCost !== null && line.quotedCost !== undefined ? (
                                      <span className="text-muted-foreground">
                                        {t("PRQT.cost")} {figure(line.quotedCost)}
                                      </span>
                                    ) : null}
                                  </span>
                                </Label>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    );
                  })}
                  {shown.length === 0 ? <li className="text-muted-foreground p-3 text-sm">{t("PRQT.noResults")}</li> : null}
                  {cut ? <li className="text-muted-foreground p-3 text-sm">{t("PRQT.refine")}</li> : null}
                </ul>
              </>
            )}
            <DialogFooter>
              {noQt ? null : (
                <span className="text-muted-foreground self-center text-sm" aria-live="polite">
                  {t("PRQT.count")} {chosen.size}
                </span>
              )}
              <Button type="button" variant="outline" onClick={onClose}>
                {t("Cancel")}
              </Button>
              <Button type="button" onClick={() => onApply(noQt ? { ids: [], none: true } : { ids: [...chosen], none: false })}>
                {t("PRQT.apply")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </KitDialogFrame>
    </TomasUi>
  );
}
