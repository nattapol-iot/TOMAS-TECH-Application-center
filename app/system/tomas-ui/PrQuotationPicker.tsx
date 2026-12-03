"use client";

import { Button, Checkbox, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Label } from "@tomas-tc/ui";
import { useState } from "react";
import { useT } from "../i18n";
import { TomasUi } from "./TomasUi";
import { KitDialogFrame } from "./VisibleFrame";

export type QuotationLineOption = { id: number; quotationNumber: string; lineNumber: string; category: string; description: string };

export default function PrQuotationPicker({
  lines,
  ids,
  item,
  rowNumber,
  onClose,
  onApply,
}: {
  lines: QuotationLineOption[];
  ids: number[];
  item: string;
  rowNumber: number;
  onClose: () => void;
  onApply: (ids: number[]) => void;
}) {
  const t = useT();
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState(() => new Set(lines.filter((line) => ids.includes(line.id)).map((line) => line.id)));
  const [opener] = useState(() => document.activeElement);
  const words = search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const matches = lines.filter(({ quotationNumber, lineNumber, category, description }) => {
    const candidate = `${quotationNumber} ${lineNumber} ${category} ${description}`.toLocaleLowerCase();
    return words.every((word) => candidate.includes(word));
  });
  const toggle = (id: number, checked: boolean) =>
    setChosen((previous) => {
      const next = new Set(previous);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <TomasUi>
      <KitDialogFrame>
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) onClose();
          }}
        >
          <DialogContent
            className="flex max-h-[calc(100%-2rem)] flex-col gap-3 sm:max-w-lg"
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
            <Input value={search} onChange={(event) => setSearch(event.target.value)} aria-label={t("PRQT.search")} placeholder={t("PRQT.search")} />
            <ul className="min-h-0 flex-1 overflow-y-auto rounded-md border">
              {matches.slice(0, 100).map((line) => (
                <li key={line.id} className="border-b last:border-b-0">
                  <Label className="flex min-h-12 cursor-pointer items-start gap-3 p-2.5">
                    <Checkbox checked={chosen.has(line.id)} onCheckedChange={(checked) => toggle(line.id, checked === true)} />
                    <span className="grid min-w-0 gap-1 break-words">
                      <span>
                        {line.quotationNumber} · {line.lineNumber}
                      </span>
                      <span className="text-muted-foreground text-xs">{[line.description, line.category].filter(Boolean).join(" · ")}</span>
                    </span>
                  </Label>
                </li>
              ))}
              {matches.length === 0 ? <li className="text-muted-foreground p-3 text-sm">{t("PRQT.noResults")}</li> : null}
              {matches.length > 100 ? <li className="text-muted-foreground p-3 text-sm">{t("PRQT.refine")}</li> : null}
            </ul>
            <DialogFooter>
              <span className="text-muted-foreground self-center text-sm" aria-live="polite">
                {t("PRQT.count")} {chosen.size}
              </span>
              <Button type="button" variant="outline" onClick={onClose}>
                {t("Cancel")}
              </Button>
              <Button type="button" onClick={() => onApply([...chosen])}>
                {t("PRQT.apply")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </KitDialogFrame>
    </TomasUi>
  );
}
