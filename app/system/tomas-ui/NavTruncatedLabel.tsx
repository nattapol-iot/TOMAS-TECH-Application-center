"use client";

import { TruncatedText } from "@tomas-tc/ui";
import { TomasUi } from "./TomasUi";
import type { NavTruncatedLabelProps } from "./shell-controls.types";

export function NavTruncatedLabel({ text }: NavTruncatedLabelProps) {
  return (
    <TomasUi className="min-w-0 flex-1 overflow-hidden">
      <TruncatedText text={text} lines={1} className="block truncate" />
    </TomasUi>
  );
}
