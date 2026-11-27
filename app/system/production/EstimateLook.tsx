"use client";
/*
 * The one look of the Estimating screens: the Pegasus ERP presentation (lib/estimate-look.ts). The owner retired the old
 * screen and its V1 / V2 switch on 2026-11-27, so this only wraps an Estimating screen in .pge, where estimate-v2.css
 * draws it. Nothing is read from or written to browser storage; everything in estimate-v2.css stays under .pge, so no
 * rule reaches another screen.
 */
import { useEffect, type ReactNode } from "react";
import { useLanguage } from "../i18n";
import "./estimate-v2.css";

/** Text in the reader's language for the few words the Estimating parts show. */
export function useLookCopy(): (th: string, en: string, jp: string) => string {
  const { lang } = useLanguage();
  return (th, en, jp) => (lang === "TH" ? th : lang === "JP" ? jp : en);
}

export function EstimateLookScope({ children }: { children: ReactNode }) {
  // Portalled menus (item lookups) sit outside .pge; this mark lets estimate-v2.css give them the same look.
  useEffect(() => {
    document.documentElement.dataset.estLook = "pegasus";
    return () => {
      delete document.documentElement.dataset.estLook;
    };
  }, []);
  return <div className="pge">{children}</div>;
}
