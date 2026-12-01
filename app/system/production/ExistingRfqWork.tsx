"use client";

import { lazy, Suspense, useEffect, useState } from "react";
import { apiRequest, type BootstrapData, type InquirySummary, type PagedResult } from "../api-client";
import { useT } from "../i18n";
import type { CrmRecord } from "./CrmScreens";

const InquiryRelatedWork = lazy(() => import("../tomas-ui/InquiryCreate").then((module) => ({ default: module.InquiryRelatedWork })));

type Matches = { opportunities: CrmRecord[]; inquiries: InquirySummary[] };

export function ExistingRfqWork({
  bootstrap,
  customerId,
  name,
  onSelect,
  onOpen,
  disabled,
}: {
  bootstrap: BootstrapData;
  customerId: number;
  name: string;
  onSelect: (row: CrmRecord) => void;
  onOpen: (id: number) => void;
  disabled: boolean;
}) {
  const t = useT();
  const [result, setResult] = useState<{ key: string; matches: Matches | null } | null>(null);
  const [revision, setRevision] = useState(0);
  const search = name.trim();
  const key = JSON.stringify([customerId, search, revision]);
  const canRead = bootstrap.permissions.includes("crm.read");
  const canConvert = bootstrap.permissions.includes("crm.convert");
  useEffect(() => {
    if (!customerId) return;
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      const query = new URLSearchParams({ customerId: String(customerId), search, pageSize: "10" });
      const init = { signal: request.signal };
      void Promise.all([
        canRead ? apiRequest<{ items: CrmRecord[] }>(`/api/v1/crm/opportunities?${query}`, init, 12000) : Promise.resolve({ items: [] }),
        apiRequest<PagedResult<InquirySummary>>(`/api/v1/inquiries?${query}`, init, 12000),
      ])
        .then(([opportunities, inquiries]) => {
          if (!request.signal.aborted) setResult({ key, matches: { opportunities: opportunities.items, inquiries: inquiries.items } });
        })
        .catch(() => {
          if (!request.signal.aborted) setResult({ key, matches: null });
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [customerId, search, key, canRead]);
  const current = result?.key === key ? result : null;
  return (
    <Suspense fallback={<p role="status">{t("Loading…")}</p>}>
      <InquiryRelatedWork
        customerId={customerId}
        inquiries={current?.matches?.inquiries}
        opportunities={current?.matches?.opportunities}
        failed={current !== null && current.matches === null}
        canConvert={canConvert}
        disabled={disabled}
        onSelect={onSelect}
        onOpen={onOpen}
        onRetry={() => setRevision((value) => value + 1)}
      />
    </Suspense>
  );
}
