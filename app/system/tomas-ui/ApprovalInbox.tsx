"use client";
/*
 * Approvals (รออนุมัติ): the unified inbox beside the Dashboard (owner design 2026-11-28, "เมนูรออนุมัติ"), on @tomas-tc/ui
 * as the CRM pages are. One row per document and the decision waiting on the signed-in person, overdue first, from
 * Estimate Cost review, the PR approval route, plan change requests and signature steps (GET /api/v1/approvals/inbox).
 *
 * The screen decides nothing: every row is a link to its source, where the module's own approve, reject, send-back,
 * reason and audit trail apply, and there is no bulk approval. The type and due filters are on the address, so Back from
 * a source returns to the same list, which reads the inbox again (the count and the rows come from that one answer).
 * It starts on the person's own queue; a team view is not offered until a team scope exists in the sources' rules.
 */
import { Badge, Button, NamedIcon, Notice } from "@tomas-tc/ui";
import { useEffect, useState } from "react";
import type { BootstrapData } from "../api-client";
import { approvalAddress, loadApprovalInbox, summarizeApprovals, type ApprovalInbox as Inbox, type ApprovalItem, type ApprovalKind, type ApprovalSummary } from "../approval-inbox-client";
import { APPROVAL_KINDS, daysUntil, dueBand } from "../../../backend-node/src/approval-inbox-model";
import { useLanguage, useT } from "../i18n";
import { choiceLink, useLinkedState } from "../screen-link";
import { estimateBusinessDate } from "../../../lib/estimate-ux";
import { formatDay, formatMoment } from "../production/crm-records";
import { Chips, EmptyBlock, LoadingRows, Section } from "./CrmKitParts";
import { TONE_BADGE, type KitTone } from "./tones";
import { TomasUi } from "./TomasUi";

const KIND_TONE: Record<ApprovalKind, KitTone> = { estimate: "violet", purchase: "blue", plan: "amber", sign: "green" };
const KIND_LINK = choiceLink(["all", ...APPROVAL_KINDS] as const);
const DUE_LINK = choiceLink(["all", "overdue"] as const);
const BUSINESS_TIME_ZONE = process.env.NEXT_PUBLIC_BUSINESS_TIME_ZONE ?? "Asia/Bangkok";

export type ApprovalInboxProps = {
  bootstrap: BootstrapData;
  /** The shell's menu badge and dashboard entry follow the list's own answer. */
  onSummary: (summary: ApprovalSummary) => void;
};

export function ApprovalInbox({ bootstrap, onSummary }: ApprovalInboxProps) {
  const t = useT(),
    { lang } = useLanguage();
  // Names unique to this view (screen-link.ts): "kind" and "due".
  const [kind, setKind] = useLinkedState<"all" | ApprovalKind>("kind", "all", KIND_LINK, { remember: false });
  const [due, setDue] = useLinkedState<"all" | "overdue">("due", "all", DUE_LINK, { remember: false });
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setFailed(false);
      void loadApprovalInbox()
        .then((answer) => {
          if (cancelled) return;
          setInbox(answer);
          onSummary(summarizeApprovals(answer));
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // Read once per screen visit and on Refresh; onSummary is the shell's setter.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [revision, bootstrap.user.id]);

  const today = inbox?.today ?? estimateBusinessDate(new Date(), BUSINESS_TIME_ZONE);
  const items = inbox?.items ?? [];
  const offered = APPROVAL_KINDS.filter((value) => inbox && inbox.sources[value] !== "none");
  const failedKinds = APPROVAL_KINDS.filter((value) => inbox?.sources[value] === "failed");
  // A remembered or linked kind this person no longer decides shows everything instead.
  const activeKind = kind !== "all" && inbox && !offered.includes(kind) ? "all" : kind;
  const overdue = items.filter((item) => dueBand(item.due, today) === "overdue");
  const ofKind = activeKind === "all" ? items : items.filter((item) => item.kind === activeKind);
  const shown = due === "overdue" ? ofKind.filter((item) => dueBand(item.due, today) === "overdue") : ofKind;
  const kindLabel = (value: ApprovalKind) => t(`Approvals.kind.${value}`);
  const chips = [
    { key: "all", label: t("Approvals.all"), value: items.length, tone: "slate" as KitTone },
    ...offered.map((value) => ({ key: value, label: kindLabel(value), value: items.filter((item) => item.kind === value).length, tone: KIND_TONE[value] })),
  ];

  const dueText = (item: ApprovalItem) => {
    const days = daysUntil(item.due, today);
    if (days === null) return { text: t("Approvals.noDue"), tone: "text-muted-foreground" };
    if (days < 0) return { text: t("Approvals.dueOverdue").replace("{n}", String(-days)), tone: "font-semibold text-red-700" };
    if (days === 0) return { text: t("Approvals.dueToday"), tone: "font-semibold text-amber-700" };
    if (days === 1) return { text: t("Approvals.dueTomorrow"), tone: "text-foreground" };
    return { text: t("Approvals.dueIn").replace("{n}", String(days)), tone: "text-foreground" };
  };
  const stageText = (item: ApprovalItem) => {
    if (item.stage === "pr-step") return t("Approvals.stage.pr-step").replace("{name}", item.stageName ? t(item.stageName) : "—");
    if (item.stage === "more-days") return t("Approvals.stage.more-days").replace("{n}", String(item.days ?? 0));
    if (item.stage === "sign")
      return t("Approvals.stage.sign")
        .replace("{n}", String(item.stepNo ?? 1))
        .replace("{total}", String(item.stepCount ?? 1));
    return t(`Approvals.stage.${item.stage}`);
  };
  const waitedDays = (item: ApprovalItem) => {
    if (!item.submittedAt) return null;
    const sent = estimateBusinessDate(new Date(item.submittedAt), BUSINESS_TIME_ZONE);
    const days = daysUntil(sent, today);
    return days === null ? null : Math.max(0, -days);
  };

  return (
    <TomasUi>
      <div className="grid gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid min-w-0 gap-1">
            <h1 className="text-xl font-semibold text-foreground">{t("Nav.approvals")}</h1>
            <p className="text-sm text-muted-foreground">{t("Approvals.subtitle")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" disabled={loading} onClick={() => setRevision((value) => value + 1)}>
              <NamedIcon name="refresh-cw" className="size-4" />
              {t("Refresh")}
            </Button>
            <Button asChild variant="ghost">
              <a href="#/dashboard">
                <NamedIcon name="layout-dashboard" className="size-4" />
                {t("Approvals.backDashboard")}
              </a>
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" role="status" aria-live="polite" data-guide="approvals.summary">
          <strong className="font-semibold text-foreground">{inbox ? t("Approvals.summary").replace("{n}", String(items.length)) : t("Approvals.loading")}</strong>
          {inbox ? (
            <button
              type="button"
              aria-pressed={due === "overdue"}
              disabled={!overdue.length && due !== "overdue"}
              onClick={() => setDue(due === "overdue" ? "all" : "overdue")}
              className="inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors hover:bg-muted disabled:opacity-50 aria-pressed:border-red-300 aria-pressed:bg-red-50 aria-pressed:text-red-800"
            >
              <span className={overdue.length ? "text-red-700" : "text-muted-foreground"}>{t("Approvals.overdueCount").replace("{n}", String(overdue.length))}</span>
            </button>
          ) : null}
        </div>

        {failed ? (
          <div role="alert">
            <Notice tone="error">
              <span>{t("Approvals.loadFailed")}</span>{" "}
              <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setRevision((value) => value + 1)}>
                {t("Try again")}
              </Button>
            </Notice>
          </div>
        ) : null}
        {failedKinds.length ? (
          <div role="alert" data-guide="approvals.partial">
            <Notice tone="warning">
              <span>{t("Approvals.sourceFailed").replace("{kinds}", failedKinds.map(kindLabel).join(", "))}</span>{" "}
              <Button type="button" variant="link" size="sm" className="h-auto p-0" onClick={() => setRevision((value) => value + 1)}>
                {t("Try again")}
              </Button>
            </Notice>
          </div>
        ) : null}

        <Section
          title={t("Approvals.myQueue")}
          subtitle={t("Approvals.myQueueHint")}
          guide="approvals.queue"
          flush
          actions={
            inbox && offered.length > 1 ? (
              <Chips
                label={t("Approvals.kindFilter")}
                items={chips}
                active={activeKind === "all" ? "all" : activeKind}
                onPick={(key) => setKind((key || "all") as "all" | ApprovalKind)}
                guide="approvals.kinds"
              />
            ) : null
          }
        >
          {!inbox && loading ? <LoadingRows label={t("Approvals.loading")} /> : null}
          {inbox && !shown.length ? (
            <EmptyBlock
              icon="circle-check"
              title={t(items.length ? "Approvals.emptyFilter" : "Approvals.empty")}
              hint={t(items.length ? "Approvals.emptyFilterHint" : "Approvals.emptyHint")}
              action={
                items.length ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setKind("all");
                      setDue("all");
                    }}
                  >
                    {t("Approvals.showAll")}
                  </Button>
                ) : undefined
              }
            />
          ) : null}
          {shown.length ? (
            <ul className={loading ? "divide-y opacity-60 transition-opacity" : "divide-y"} aria-label={t("Approvals.myQueue")} aria-busy={loading || undefined} data-guide="approvals.list">
              {shown.map((item) => {
                const dueLabel = dueText(item);
                const waited = waitedDays(item);
                return (
                  <li key={item.key}>
                    <a
                      href={approvalAddress(item.link)}
                      className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left text-foreground no-underline transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary max-[460px]:px-3"
                      aria-label={`${kindLabel(item.kind)} · ${item.number} · ${item.title} · ${dueLabel.text}`}
                    >
                      <span className="grid min-w-0 gap-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className={TONE_BADGE[KIND_TONE[item.kind]]}>
                            {kindLabel(item.kind)}
                          </Badge>
                          <span className="text-xs text-muted-foreground">{stageText(item)}</span>
                        </span>
                        <strong className="text-sm font-semibold wrap-anywhere">{item.title || item.number}</strong>
                        <small className="text-xs wrap-anywhere text-muted-foreground">
                          <span className="font-mono">{item.number}</span>
                          {item.requester ? ` · ${t("Approvals.requester")} ${item.requester}` : ""}
                          {item.context ? ` · ${item.context}` : ""}
                        </small>
                        <small className="text-xs text-muted-foreground">
                          {item.submittedAt ? t("Approvals.submitted").replace("{date}", formatMoment(item.submittedAt, lang)) : t("Approvals.submittedUnknown")}
                          {waited !== null ? ` · ${t("Approvals.waited").replace("{n}", String(waited))}` : ""}
                        </small>
                      </span>
                      <span className="grid justify-items-end gap-0.5 text-right">
                        <span className={`text-xs ${dueLabel.tone}`}>{dueLabel.text}</span>
                        {item.due ? <small className="text-[11px] text-muted-foreground">{formatDay(item.due, lang)}</small> : null}
                      </span>
                      <NamedIcon name="chevron-right" className="size-4 text-muted-foreground" />
                    </a>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <p className="border-t bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground" data-guide="approvals.note">
            {t("Approvals.note")}
          </p>
        </Section>
      </div>
    </TomasUi>
  );
}
