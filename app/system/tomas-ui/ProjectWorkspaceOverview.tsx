"use client";

import { Badge, Button } from "@tomas-tc/ui";
import { useEffect, useState } from "react";
import { portfolioDeliveryMonths, projectDeliveryDay } from "../../../lib/project-workspace";
import { currentLocale, useLanguage } from "../i18n";
import type { ProjectOverviewItem } from "../project-overview-client";
import { loadIssueBatches, type IssueBatchList } from "../production/issue-batch-client";
import { TomasUi } from "./TomasUi";

export function ProjectWorkspaceOverview({
  projects,
  today,
  onOpenProject,
  onOpenTimeline,
  onOpenPunchlist,
  onOpenIssue,
}: {
  projects: readonly ProjectOverviewItem[];
  today: string;
  onOpenProject: (project: ProjectOverviewItem) => void;
  onOpenTimeline: () => void;
  onOpenPunchlist?: () => void;
  onOpenIssue?: (id: number) => void;
}) {
  const { t } = useLanguage();
  const currentYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(currentYear);
  const [length, setLength] = useState<12 | 24>(12);
  const [picked, setPicked] = useState<string | null>(null);
  const [issues, setIssues] = useState<IssueBatchList | null>(null);
  const [issueError, setIssueError] = useState(false);
  const [issueRetry, setIssueRetry] = useState(0);
  const canSeeIssues = onOpenPunchlist !== undefined;
  useEffect(() => {
    if (!canSeeIssues) return;
    let active = true;
    void loadIssueBatches({ tab: "open", search: "", projectId: null, page: 1, pageSize: 6 }).then(
      (result) => {
        if (active) setIssues(result);
      },
      () => {
        if (active) setIssueError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [canSeeIssues, issueRetry]);
  const months = portfolioDeliveryMonths(projects, year, length);
  const month = months.find((entry) => entry.id === picked) ?? months.find((entry) => entry.id === today.slice(0, 7)) ?? months.find((entry) => entry.projects.length > 0) ?? months[0]!;
  const max = Math.max(1, ...months.map((entry) => entry.projects.length));
  const years = [...new Set([year, currentYear - 1, currentYear, currentYear + 1, ...projects.map((project) => Number(projectDeliveryDay(project)?.slice(0, 4))).filter(Number.isFinite)])].sort(
    (a, b) => a - b,
  );
  const locale = currentLocale();
  const yearFormat = new Intl.DateTimeFormat(locale, { year: "numeric", timeZone: "UTC" });
  const monthFormat = new Intl.DateTimeFormat(locale, { month: "short", year: "2-digit", timeZone: "UTC" });
  const dateFormat = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  const dayLabel = (day: string) => dateFormat.format(new Date(`${day.slice(0, 10)}T00:00:00Z`));

  return (
    <TomasUi className="project-workspace-overview">
      <div className={canSeeIssues ? "grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1.8fr)_minmax(18rem,1fr)]" : "grid min-w-0 gap-3"}>
        <section className="grid min-w-0 content-start gap-4 rounded-lg border bg-card p-4" data-guide="project.workspaceDelivery">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="grid gap-1">
              <h2 className="text-base font-semibold">{t("ProjectWorkspace.delivery")}</h2>
              <p className="text-xs text-muted-foreground">{t("ProjectWorkspace.deliveryHelp")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select className="rounded-md border bg-background px-2 py-1 text-sm" aria-label={t("ProjectWorkspace.year")} value={year} onChange={(event) => setYear(Number(event.target.value))}>
                {years.map((value) => (
                  <option key={value} value={value}>
                    {yearFormat.format(new Date(Date.UTC(value, 0, 1)))}
                  </option>
                ))}
              </select>
              <select
                className="rounded-md border bg-background px-2 py-1 text-sm"
                aria-label={t("ProjectWorkspace.range")}
                value={length}
                onChange={(event) => setLength(event.target.value === "24" ? 24 : 12)}
              >
                <option value="12">{t("ProjectWorkspace.oneYear")}</option>
                <option value="24">{t("ProjectWorkspace.twoYears")}</option>
              </select>
              <Button size="sm" variant="outline" onClick={onOpenTimeline}>
                {t("Portfolio.viewTimeline")}
              </Button>
            </div>
          </div>
          <div className="min-w-0 overflow-x-auto">
            <div className="flex gap-1" role="group" aria-label={t("ProjectWorkspace.delivery")}>
              {months.map((entry) => (
                <button
                  type="button"
                  key={entry.id}
                  aria-pressed={month.id === entry.id}
                  onClick={() => setPicked(entry.id)}
                  className="flex min-w-12 flex-1 flex-col items-center gap-1 rounded-md px-1 py-2 text-xs hover:bg-muted aria-pressed:bg-primary/10"
                >
                  <span className="font-semibold tabular-nums">{entry.projects.length}</span>
                  <span className="flex h-12 w-4 items-end overflow-hidden rounded-sm bg-muted" aria-hidden="true">
                    <span className="w-full rounded-sm bg-primary/70" style={{ height: `${(entry.projects.length / max) * 100}%` }} />
                  </span>
                  <span className="whitespace-nowrap text-muted-foreground">{monthFormat.format(entry.date)}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="min-w-0 border-t pt-3">
            <h3 className="mb-2 text-sm font-medium">{monthFormat.format(month.date)}</h3>
            {month.projects.length ? (
              <ul className="max-h-60 divide-y overflow-y-auto">
                {month.projects.map(({ project, day }) => (
                  <li key={project.id} className="flex items-start justify-between gap-2 py-2">
                    <button type="button" className="min-w-0 text-left text-sm font-medium text-primary hover:underline" onClick={() => onOpenProject(project)}>
                      <span className="block break-words">{project.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {project.number} · {project.customerName}
                      </span>
                    </button>
                    <span className="shrink-0 whitespace-nowrap text-xs text-muted-foreground">{dayLabel(day)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{t("ProjectWorkspace.emptyMonth")}</p>
            )}
          </div>
        </section>
        {canSeeIssues ? (
          <section className="grid min-w-0 content-start gap-3 rounded-lg border bg-card p-4" data-guide="project.workspaceIssues">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-base font-semibold">{t("ProjectWorkspace.latestIssues")}</h2>
              <Button variant="outline" size="sm" onClick={onOpenPunchlist}>
                {t("ProjectWorkspace.allIssues")}
              </Button>
            </div>
            {issues ? (
              <>
                <div>
                  <Badge variant="outline">{t("ProjectWorkspace.issueCount").replace("{n}", String(issues.tabs.open))}</Badge>
                </div>
                {issues.items.length ? (
                  <ul className="divide-y">
                    {issues.items.map((item) => (
                      <li className="grid min-w-0 gap-1 py-2" key={item.id}>
                        <button
                          type="button"
                          className="w-fit max-w-full text-left text-sm font-medium text-primary hover:underline"
                          onClick={() => (onOpenIssue ? onOpenIssue(item.id) : onOpenPunchlist?.())}
                        >
                          {item.batchNo}
                        </button>
                        <span className="break-words text-sm">{item.projectName || item.externalProject || item.customerName}</span>
                        <span className="text-xs text-muted-foreground">{item.reportedOn ? dayLabel(item.reportedOn) : "—"}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">{t("ProjectWorkspace.issueEmpty")}</p>
                )}
              </>
            ) : issueError ? (
              <div className="grid gap-2 text-sm">
                <span role="alert">{t("Could not load")}</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setIssueError(false);
                    setIssueRetry((value) => value + 1);
                  }}
                >
                  {t("Retry")}
                </Button>
              </div>
            ) : (
              <p role="status" className="text-sm text-muted-foreground">
                {t("Loading…")}
              </p>
            )}
          </section>
        ) : null}
      </div>
    </TomasUi>
  );
}
