"use client";
/* A project's Cost tab (owner request 2026-11-21, for Leaders and above): what its Estimate cost gave and what the
   work has taken - Hardware and Outsource against the purchase requests (THB), People against the plan in hours of
   work (owner 2026-11-23: no money for people), in all and by labor discipline (Electrical, Mechanical, Software,
   Installation). Read-only. The all-projects list was removed (owner 2026-12-09): the project list marks the projects
   over or near budget instead (CoreScreens.tsx budgetFlags).
   Pegasus look (pegasus-design DESIGN.md 0.2 dialogs over navigation, 0.3 lists, C.2 summary bar, C.4 meter,
   D.5 badge, D.7 data table) through the app's own components under .pg-skin. The API side is
   backend-node/src/project-cost.ts; the shapes and the sums are in project-cost-model.ts. */

import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import type { CostCell, CostView } from "../tomas-ui/ProjectCostView";
import { apiRequest } from "../api-client";
import { useT } from "../i18n";
import { Badge, Icon, toneOf, LoadingBlock } from "../ui";
import {
  budgetLeft,
  budgetShare,
  budgetState,
  costTotals,
  budgeted,
  laborState,
  shortAmount,
  type BudgetState,
  type LaborDiscipline,
  type LaborFigures,
  type Unbudgeted,
  type ProjectCostDetail,
  type ProjectCostItem,
  type ProjectCostOverview,
  type PurchaseCost,
} from "../../../backend-node/src/project-cost-model";
import "./pegasus-skin.css";
import "./project-cost.css";

/* Numbers read the same in every language: right-aligned, tabular, en-US grouping (DESIGN.md E.1). */
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const days = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const DASH = "–";
const money = (value: number | null) => (value === null ? DASH : whole.format(value));
/* People are counted in hours of work (owner 2026-11-23): the API's man-days read as hours, 8 hours a man-day. */
const HOURS_PER_MAN_DAY = 8;
const hours = (manDays: number | null) => (manDays === null ? DASH : days.format(manDays * HOURS_PER_MAN_DAY));
/** Man-days the plan put on or before today that nobody has confirmed: what the forecast cannot see yet (UX audit 2026-11-26). */
const unconfirmedToDate = (figures: { toDateManDays: number | null; actualManDays: number }) => (figures.toDateManDays === null ? 0 : Math.max(0, figures.toDateManDays - figures.actualManDays));
const toError = (error: unknown) => (error instanceof Error ? error.message : "The request could not be completed.");

/** A thin bar of the used share with an optional marker on the same scale (C.4); red once over, amber when near. */
function Meter({
  budget,
  used,
  marker,
  label,
  plain,
}: {
  budget: number | null;
  used: number | null;
  marker?: number | null | undefined;
  label: string;
  /** A share that is not a budget: always the primary colour. */ plain?: boolean;
}) {
  const share = budgetShare(budget, used),
    state = plain ? "within" : budgetState(budget, used);
  if (share === null) return <span className="pc-meter none" aria-hidden="true" />;
  const mark = marker === undefined ? null : budgetShare(budget, marker);
  return (
    <span className={`pc-meter ${state}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)} aria-label={label}>
      <i style={{ width: `${share}%` }} />
      {mark !== null ? <b style={{ left: `${mark}%` }} /> : null}
    </span>
  );
}

/** One cell of the totals bar (C.2): label with a hint on the right, the headline figure short with the exact value on hover. */
function TotalCell({
  label,
  hint,
  value,
  exactValue,
  sub,
  tone,
}: {
  label: string;
  hint?: string | undefined;
  value: string;
  exactValue?: string | undefined;
  sub?: ReactNode;
  tone?: BudgetState | undefined;
}) {
  return (
    <div className={`pc-total${tone ? ` ${tone}` : ""}`}>
      <div className="pc-total-top">
        <dt>{label}</dt>
        {hint ? <dd className="pc-total-hint">{hint}</dd> : null}
      </div>
      <dd className="pc-total-value" title={exactValue}>
        {value}
      </dd>
      {sub ? <dd className="pc-total-sub">{sub}</dd> : null}
    </div>
  );
}

const shortMoney = (value: number | null) => (value === null ? DASH : shortAmount(value));
/* Past ten times its budget a percentage says nothing more (an Estimate with 8 hours against a 13,552-hour plan read
   169400%): the figures beside it carry the size. */
const sharePercent = (budget: number | null, used: number | null) => {
  if (budget === null || used === null || budget <= 0) return undefined;
  const percent = Math.round((used / budget) * 100);
  return percent > 999 ? ">999%" : `${percent}%`;
};

/** Totals of the rows on show for what is bought: requested / budget, with what is ordered. People have their own bar below (LaborBar). */
function TotalsBar({ items, guide, single }: { items: ProjectCostItem[]; guide?: string; /** One project's own bar: no count of projects. */ single?: boolean }) {
  const t = useT();
  const totals = useMemo(() => costTotals(items), [items]);
  const bought = (label: string, group: PurchaseCost) => (
    <TotalCell
      label={t(label)}
      hint={sharePercent(group.budget, group.requested)}
      tone={budgetState(group.budget, group.requested)}
      value={`${shortMoney(group.requested)} / ${shortMoney(group.budget)}`}
      exactValue={`${t("Cost.requested")} ${group.requested === null ? DASH : exact.format(group.requested)} / ${t("Cost.budget")} ${group.budget === null ? DASH : exact.format(group.budget)}`}
      sub={
        <>
          {t("Cost.ordered")} {money(group.ordered)}
        </>
      }
    />
  );
  return (
    <dl className="pc-totals" aria-label={t("Cost.totals")} data-guide={guide}>
      {single ? null : <TotalCell label={t("Cost.projects")} value={whole.format(totals.projects)} />}
      {bought("Cost.hardware", totals.hardware)}
      {bought("Cost.outsource", totals.outsource)}
    </dl>
  );
}

/**
 * People by labor discipline (owner 2026-11-21): one cell for all labor and one per discipline, each planned / budget
 * hours with what the plan puts on or before today. Money shows only if the route ever sends it again (laborMoney).
 * On the list a cell is also the switch for the table's People columns; pressed again it returns to all labor.
 */
function LaborBar({
  items,
  access,
  active,
  onPick,
  guide,
}: {
  items: ProjectCostItem[];
  access: ProjectCostOverview["access"];
  active?: LaborDiscipline | null;
  onPick?: ((discipline: LaborDiscipline | null) => void) | undefined;
  guide?: string;
}) {
  const t = useT();
  const totals = useMemo(() => costTotals(items), [items]);
  const cells: { key: LaborDiscipline | null; label: string; figures: LaborFigures & Unbudgeted }[] = [
    { key: null, label: t("Cost.allLabor"), figures: totals.labor },
    ...totals.disciplines.map((entry) => ({ key: entry.discipline, label: t(`Cost.discipline.${entry.discipline}`), figures: entry })),
  ];
  return (
    <div className="pc-labor" role="group" aria-label={t("Cost.laborBy")} data-guide={guide}>
      {cells.map(({ key, label, figures }) => {
        // Against budget only where there is one; the plan of projects with no budget is said on its own line.
        // With no budget anywhere (one project without one, say) the plan is shown whole, as before.
        const inBudget = figures.budgetManDays === null ? figures : budgeted(figures);
        const state = laborState(inBudget),
          percent = sharePercent(inBudget.budgetManDays, inBudget.plannedManDays);
        const body = (
          <>
            <span className="pc-total-top">
              <span className="pc-labor-label">{label}</span>
              {percent ? <span className="pc-total-hint">{percent}</span> : null}
            </span>
            <span className="pc-total-value">
              {hours(inBudget.plannedManDays)} / {hours(figures.budgetManDays)} <small>{t("Cost.hoursUnit")}</small>
            </span>
            {figures.budgetManDays !== null && figures.unbudgetedManDays > 0 ? (
              <span className="pc-total-sub" title={t("Cost.unbudgetedHint")}>
                {t("Cost.unbudgeted")} {hours(figures.unbudgetedManDays)}
              </span>
            ) : null}
            <span className="pc-total-sub" title={t("Cost.toDateHint")}>
              {t("Cost.toDate")} {hours(figures.toDateManDays)}
            </span>
            <span className="pc-total-sub pc-actual" title={`${t("Cost.actualHint")} ${t("Cost.forecastHint")}`}>
              {t("Cost.actual")} {hours(figures.actualManDays)} · {t("Cost.forecast")} {hours(figures.forecastManDays)}
            </span>
            {unconfirmedToDate(figures) >= 1 / HOURS_PER_MAN_DAY ? (
              <span className="pc-total-sub pc-unconfirmed">{t("Cost.forecastUnconfirmed").replace("{hours}", hours(unconfirmedToDate(figures)))}</span>
            ) : null}
            {access.laborMoney ? (
              <span
                className="pc-total-sub"
                title={`${t("Cost.planned")} ${figures.plannedCost === null ? DASH : exact.format(figures.plannedCost)} / ${t("Cost.budget")} ${figures.budgetCost === null ? DASH : exact.format(figures.budgetCost)}`}
              >
                {t("Cost.cost")} {shortMoney(figures.plannedCost)} / {shortMoney(figures.budgetCost)}
              </span>
            ) : null}
          </>
        );
        return onPick ? (
          <button key={key ?? "all"} type="button" className={`pc-total pc-labor-cell ${state}`} aria-pressed={(active ?? null) === key} onClick={() => onPick((active ?? null) === key ? null : key)}>
            {body}
          </button>
        ) : (
          <div key={key ?? "all"} className={`pc-total pc-labor-cell ${state}`}>
            {body}
          </div>
        );
      })}
    </div>
  );
}

/** One project's cost detail: fetched once per project, and fetched again on Retry. */
function useProjectCostDetail(projectId: number) {
  const [detail, setDetail] = useState<ProjectCostDetail | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void apiRequest<ProjectCostDetail>(`/api/v1/projects/${projectId}/cost`)
      .then((answer) => {
        if (!cancelled) {
          setDetail(answer);
          setError("");
        }
      })
      .catch((failure) => {
        if (!cancelled) setError(toError(failure));
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, attempt]);
  return { detail, error, setError, retry: () => setAttempt((value) => value + 1) };
}

/** Task doc 5.2: the same breakdown on the project page's Cost tab. */
export function ProjectCostPanel({ projectId }: { projectId: number }) {
  return (
    <div className="pc-panel">
      <ProjectCostPage {...useProjectCostDetail(projectId)} />
    </div>
  );
}

const COST_VIEWS: CostView[] = ["overview", "tasks", "people", "bought"];

/** The estimate's bought categories (estimate-assignment-queue.ts names them the same way); "" is a line typed on the request. */
const PURCHASE_CATEGORY: Record<string, string> = { "01": "Hardware", "02": "Software", "03": "Electrical", "04": "Mechanical", "05": "Robot", "07": "Outsource", "": "Cost.typedLine" };

// The tab's views on @tomas-tc/ui (owner 2026-11-25), loaded with the tab so the kit stays out of the first load.
const ProjectCostView = lazy(() => import("../tomas-ui/ProjectCostView").then((module) => ({ default: module.ProjectCostView })));

/**
 * Task doc 6.1: the project page's Cost tab. A row of views, four figures that each open their view, the team's man-days
 * over time beside the split by discipline, and tables by task and by person. What was bought shows over time and by
 * category (task doc 6.2), with the breakdown the cost list's dialog shows under it. Money appears only where the
 * viewer's access allows it (project-cost-model.ts). Drawn on @tomas-tc/ui (tomas-ui/ProjectCostView.tsx).
 */
function ProjectCostPage(cost: ReturnType<typeof useProjectCostDetail>) {
  const t = useT();
  const [view, setView] = useState<CostView>("overview");
  const detail = cost.detail;
  if (!detail) return <ProjectCostBody {...cost} />;
  const { project, access, hoursPerManDay } = detail;
  const labor = project.labor;
  const days = (value: number | null) => (value === null ? DASH : `${Math.round(value * 10) / 10}`);
  const bought = (item: PurchaseCost) => (item.requested === null ? DASH : `${shortAmount(item.requested)}${item.budget ? ` / ${shortAmount(item.budget)}` : ""}`);
  const over = (used: number | null, budget: number | null) => used !== null && budget !== null && budget > 0 && used > budget;
  // An Estimate with no labor hours has nothing to set the people against: say so, not "0 / -" (owner 2026-12-09).
  const noHoursBudget = !labor.budgetManDays;
  const cells: CostCell[] = [
    {
      key: "hardware",
      label: t("Cost.hardware"),
      value: access.purchases ? bought(project.hardware) : DASH,
      note: t(access.budget ? "Cost.cellRequestedOfBudget" : "Cost.requested"),
      view: "bought",
      ...(over(project.hardware.requested, project.hardware.budget) ? { tone: "red" as const } : {}),
    },
    {
      key: "outsource",
      label: t("Cost.outsource"),
      value: access.purchases ? bought(project.outsource) : DASH,
      note: t(access.budget ? "Cost.cellRequestedOfBudget" : "Cost.requested"),
      view: "bought",
      ...(over(project.outsource.requested, project.outsource.budget) ? { tone: "red" as const } : {}),
    },
    {
      key: "actual",
      label: t("Cost.cellActual"),
      value: noHoursBudget ? days(labor.actualManDays) : `${days(labor.actualManDays)} / ${days(labor.budgetManDays)}`,
      note: t(noHoursBudget ? "Cost.noHoursBudget" : "Cost.cellManDays"),
      view: "people",
      ...(over(labor.actualManDays, labor.budgetManDays) ? { tone: "red" as const } : {}),
    },
    {
      key: "forecast",
      label: t("Cost.cellForecast"),
      value: noHoursBudget ? days(labor.forecastManDays) : `${days(labor.forecastManDays)} / ${days(labor.budgetManDays)}`,
      // Hours planned to date that nobody has confirmed: the forecast cannot see them, so the cell says so.
      note:
        unconfirmedToDate(labor) >= 1 / HOURS_PER_MAN_DAY
          ? t("Cost.forecastUnconfirmed").replace("{hours}", hours(unconfirmedToDate(labor)))
          : t(noHoursBudget ? "Cost.noHoursBudget" : "Cost.cellManDays"),
      view: "overview",
      ...(over(labor.forecastManDays, labor.budgetManDays) || unconfirmedToDate(labor) >= 1 / HOURS_PER_MAN_DAY ? { tone: "amber" as const } : {}),
    },
  ];
  const purchases = detail.purchases;
  const purchaseBudget = access.budget ? (project.hardware.budget ?? 0) + (project.outsource.budget ?? 0) || null : null;
  const categoryName = (category: string) => t(PURCHASE_CATEGORY[category] ?? category);
  const splitTotal = purchases ? purchases.categories.reduce((sum, item) => sum + (item.budget ?? 0), 0) : 0;
  return (
    <>
      <Suspense fallback={<LoadingBlock />}>
        <ProjectCostView
          views={{ label: t("Cost.views"), options: COST_VIEWS.map((value) => ({ value, label: t(`Cost.view.${value}`) })), value: view, onChange: setView }}
          cells={cells}
          curve={{
            title: t("Cost.curveTitle"),
            empty: t("Cost.noCurve"),
            points: (detail.curve ?? []).map((point) => ({ week: point.week, planned: point.plannedManDays, actual: point.actualManDays })),
            today: detail.today,
            budget: labor.budgetManDays,
            forecast: labor.forecastManDays,
            keys: { planned: t("Cost.planned"), actual: t("Cost.actual"), budget: t("Cost.budget"), forecast: t("Cost.forecast") },
          }}
          disciplines={{
            title: t("Cost.byDiscipline"),
            unit: t("Cost.inManDays").replace("{hours}", String(hoursPerManDay)),
            // The Estimate's labor lines with no discipline: where that part of the budget comes from (UX audit 2026-11-26).
            ...((labor.disciplines.find((row) => row.discipline === "Unassigned")?.budgetManDays ?? 0) > 0
              ? { note: t("Cost.unclassifiedBudget").replace("{days}", days(labor.disciplines.find((row) => row.discipline === "Unassigned")!.budgetManDays)) }
              : {}),
            table: {
              empty: t("Cost.noPlan"),
              head: ["", t("Cost.budget"), t("Cost.planned"), t("Cost.actual"), t("Cost.forecast")],
              numbersFrom: 1,
              rows: labor.disciplines.map((row) => ({
                key: row.discipline,
                cells: [t(`Cost.discipline.${row.discipline}`), days(row.budgetManDays), days(row.plannedManDays), days(row.actualManDays), days(row.forecastManDays)],
                over: over(row.forecastManDays, row.budgetManDays),
              })),
            },
          }}
          tasks={{
            empty: t("Cost.noPlan"),
            head: [t("Cost.colPlanRow"), t("Cost.colPeriod"), "%", t("Cost.planned"), t("Cost.toDate"), t("Cost.outsourcedMd"), ...(access.laborMoney ? [t("Cost.colPlannedCost")] : [])],
            numbersFrom: 2,
            rows: detail.plan.map((row) => ({
              key: String(row.id),
              cells: [
                row.name,
                row.planStart && row.planFinish ? `${row.planStart} – ${row.planFinish}` : DASH,
                `${Math.round(row.percentComplete)}%`,
                days(row.plannedManDays),
                days(row.toDateManDays),
                row.outsourcedManDays ? days(row.outsourcedManDays) : DASH,
                ...(access.laborMoney ? [row.plannedCost === null ? DASH : shortAmount(row.plannedCost)] : []),
              ],
            })),
          }}
          people={{
            empty: t("Cost.noHours"),
            head: [t("Cost.person"), t("Cost.colDiscipline"), t("Cost.hours"), t("Cost.manDays"), t("Cost.daysConfirmed"), t("Cost.lastDay")],
            numbersFrom: 2,
            rows: (detail.people ?? []).map((person) => ({
              key: String(person.id),
              cells: [
                person.name,
                t(`Cost.discipline.${person.discipline}`),
                String(Math.round(person.hours * 10) / 10),
                days(person.hours / hoursPerManDay),
                String(person.days),
                person.lastDay ?? DASH,
              ],
            })),
          }}
          bought={
            purchases
              ? {
                  amount: shortAmount,
                  curve: {
                    title: t("Cost.purchaseTitle"),
                    empty: t("Cost.noRequests"),
                    points: purchases.curve.map((point) => ({ week: point.week, requested: point.requested, ordered: point.ordered })),
                    budget: purchaseBudget,
                    window: purchases.window,
                    today: detail.today,
                    keys: { requested: t("Cost.requested"), ordered: t("Cost.ordered"), budget: t("Cost.budget"), window: t("Cost.needByWindow") },
                  },
                  categories: {
                    title: t("Cost.byCategory"),
                    splitLabel: t("Cost.budgetSplit"),
                    split:
                      splitTotal > 0
                        ? purchases.categories
                            .filter((item) => (item.budget ?? 0) > 0)
                            .map((item) => ({
                              key: item.category || "typed",
                              category: item.category,
                              share: (item.budget ?? 0) / splitTotal,
                              title: `${categoryName(item.category)} ${shortAmount(item.budget ?? 0)}`,
                            }))
                        : [],
                    table: {
                      empty: t("Cost.noRequests"),
                      head: ["", t("Cost.budget"), t("Cost.requested"), t("Cost.ordered")],
                      numbersFrom: 1,
                      rows: purchases.categories.map((item) => ({
                        key: item.category || "typed",
                        category: item.category,
                        cells: [
                          `${item.category ? `${item.category} · ` : ""}${categoryName(item.category)}`,
                          item.budget === null ? DASH : shortAmount(item.budget),
                          shortAmount(item.requested),
                          shortAmount(item.ordered),
                        ],
                        over: item.budget !== null && item.requested > item.budget,
                      })),
                    },
                  },
                }
              : null
          }
        />
      </Suspense>
      {/* What was bought by Module, with its purchase requests: the cost list's breakdown, the app's own. */}
      {view === "bought" ? <ProjectCostBody {...cost} /> : null}
    </>
  );
}

function ProjectCostBody({ detail, error, setError, retry }: ReturnType<typeof useProjectCostDetail>) {
  const t = useT();
  const project = detail?.project,
    access = detail?.access;
  const moduleTotal = (pick: (row: ProjectCostDetail["modules"][number]) => number | null) => {
    const values = (detail?.modules ?? []).map(pick).filter((value): value is number => value !== null);
    return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
  };
  const span = (start: string | null, finish: string | null) => (start && finish ? `${start} – ${finish}` : DASH);
  return (
    <>
      {error ? (
        <div className="callout danger" role="alert">
          <Icon name="alertTriangle" />
          <span>
            <strong>{t("Could not load")}</strong> {error}
          </span>
          <button
            className="btn ghost sm"
            type="button"
            onClick={() => {
              setError("");
              retry();
            }}
          >
            <Icon name="refresh" />
            {t("Try again")}
          </button>
        </div>
      ) : null}
      {!detail || !project || !access ? (
        error ? null : (
          <div className="pc-skeleton pc-skeleton-table" role="status" aria-label={t("Cost.loading")} />
        )
      ) : (
        <>
          <TotalsDetail detail={detail} />
          <section className="pc-section" data-guide="cost.hardware">
            <h3>{t("Cost.detailHardware")}</h3>
            <p>{t("Cost.detailHardwareHint")}</p>
            {detail.modules.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t("Cost.colModule")}</th>
                      <th className="num">{t("Cost.budget")}</th>
                      <th className="num">{t("Cost.requested")}</th>
                      <th className="pc-col-bar" />
                      <th className="num">{t("Cost.approved")}</th>
                      <th className="num">{t("Cost.ordered")}</th>
                      <th className="num">{t("Cost.left")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.modules.map((row) => {
                      const left = budgetLeft(row.budget, row.requested);
                      return (
                        <tr key={row.module}>
                          <td>{row.module}</td>
                          <td className="num">{money(row.budget)}</td>
                          <td className="num">{money(row.requested)}</td>
                          <td className="pc-col-bar">
                            <Meter budget={row.budget} used={row.requested} label={row.module} />
                          </td>
                          <td className="num">{money(row.approved)}</td>
                          <td className="num">{money(row.ordered)}</td>
                          <td className={`num${left !== null && left < 0 ? " pc-over" : ""}`}>{money(left)}</td>
                        </tr>
                      );
                    })}
                    <tr className="pc-sum">
                      <td>{t("Cost.total")}</td>
                      <td className="num">{money(moduleTotal((row) => row.budget))}</td>
                      <td className="num">{money(moduleTotal((row) => row.requested))}</td>
                      <td className="pc-col-bar" />
                      <td className="num">{money(moduleTotal((row) => row.approved))}</td>
                      <td className="num">{money(moduleTotal((row) => row.ordered))}</td>
                      <td className="num">
                        {money(
                          budgetLeft(
                            moduleTotal((row) => row.budget),
                            moduleTotal((row) => row.requested),
                          ),
                        )}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="pc-empty">{t("Cost.noModules")}</p>
            )}
            {access.purchases ? (
              <>
                <h4>{t("Cost.detailRequests")}</h4>
                {detail.requests.length ? (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>{t("Cost.colRequestNo")}</th>
                          <th>{t("Cost.colStatus")}</th>
                          <th>{t("Cost.colUnit")}</th>
                          <th>{t("Cost.colNeedBy")}</th>
                          <th className="num">{t("Cost.colLines")}</th>
                          <th className="num">{t("Cost.colAmount")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.requests.map((row) => (
                          <tr key={row.id}>
                            <td>
                              <strong>{row.number}</strong>
                            </td>
                            <td>
                              <Badge tone={toneOf(row.status)}>{row.status}</Badge>
                            </td>
                            <td>{row.unit ?? DASH}</td>
                            <td>{row.requiredDate ?? DASH}</td>
                            <td className="num">{whole.format(row.lines)}</td>
                            <td className="num">{money(row.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="pc-empty">{t("Cost.noRequests")}</p>
                )}
              </>
            ) : null}
          </section>
          <section className="pc-section" data-guide="cost.people">
            <h3>{t("Cost.detailPeople")}</h3>
            <p>
              {t("Cost.disciplineRule")}
              {project.labor.source === "manual" ? ` ${t("Cost.manualBudget")}: ${hours(project.labor.budgetManDays)} ${t("Cost.hoursUnit")}.` : ""}
              {project.labor.dailyRate !== null ? ` ${t("Cost.dailyRate")}: ${money(project.labor.dailyRate)}.` : ""}
            </p>
            {project.labor.disciplines.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t("Cost.colDiscipline")}</th>
                      <th className="num">{t("Cost.colBudgetMd")}</th>
                      <th className="num">{t("Cost.colPlanned")}</th>
                      <th className="pc-col-bar" />
                      <th className="num">{t("Cost.colToDate")}</th>
                      <th className="num" title={t("Cost.actualHint")}>
                        {t("Cost.colActual")}
                      </th>
                      <th className="num" title={t("Cost.forecastHint")}>
                        {t("Cost.colForecast")}
                      </th>
                      <th className="num">{t("Cost.colLeftMd")}</th>
                      {access.laborMoney ? (
                        <>
                          <th className="num">{t("Cost.colBudgetCost")}</th>
                          <th className="num">{t("Cost.colPlannedCost")}</th>
                          <th className="num">{t("Cost.colToDateCost")}</th>
                          <th className="num">{t("Cost.colActualCost")}</th>
                          <th className="num">{t("Cost.colForecastCost")}</th>
                        </>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ...project.labor.disciplines.map((row) => ({ key: row.discipline as string, label: t(`Cost.discipline.${row.discipline}`), figures: row as LaborFigures, sum: false })),
                      { key: "total", label: t("Cost.total"), figures: project.labor as LaborFigures, sum: true },
                    ].map(({ key, label, figures, sum }) => {
                      const left = budgetLeft(figures.budgetManDays, figures.plannedManDays);
                      return (
                        <tr key={key} className={sum ? "pc-sum" : undefined}>
                          <td>{label}</td>
                          <td className="num">{hours(figures.budgetManDays)}</td>
                          <td className="num">{hours(figures.plannedManDays)}</td>
                          <td className="pc-col-bar">{sum ? null : <Meter budget={figures.budgetManDays} used={figures.plannedManDays} marker={figures.toDateManDays} label={label} />}</td>
                          <td className="num">{hours(figures.toDateManDays)}</td>
                          <td className="num pc-actual">{hours(figures.actualManDays)}</td>
                          <td
                            className={`num${laborState(figures) === "over" && figures.forecastManDays !== null && figures.budgetManDays !== null && figures.forecastManDays > figures.budgetManDays ? " pc-over" : ""}`}
                          >
                            {hours(figures.forecastManDays)}
                          </td>
                          <td className={`num${left !== null && left < 0 ? " pc-over" : ""}`}>{hours(left)}</td>
                          {access.laborMoney ? (
                            <>
                              <td className="num">{money(figures.budgetCost)}</td>
                              <td className="num">{money(figures.plannedCost)}</td>
                              <td className="num">{money(figures.toDateCost)}</td>
                              <td className="num">{money(figures.actualCost)}</td>
                              <td className="num">{money(figures.forecastCost)}</td>
                            </>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="pc-empty">{t("Cost.noDisciplines")}</p>
            )}
            <h4>{t("Cost.detailPlan")}</h4>
            <p>
              {t("Cost.detailPlanHint")} {t("Cost.toDateHint")}
            </p>
            {detail.plan.length ? (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{t("Cost.colPlanRow")}</th>
                      <th>{t("Cost.colPeriod")}</th>
                      <th className="num">{t("Cost.colProgress")}</th>
                      <th className="num">{t("Cost.colPlanned")}</th>
                      <th className="num">{t("Cost.colToDate")}</th>
                      <th className="pc-col-bar" />
                      <th className="num">{t("Cost.outsourcedMd")}</th>
                      {access.laborMoney ? <th className="num">{t("Cost.colCost")}</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {detail.plan.map((row) => (
                      <tr key={row.id}>
                        <td className="wrap">{row.name}</td>
                        <td>{span(row.planStart, row.planFinish)}</td>
                        <td className="num">{Math.round(row.percentComplete)}%</td>
                        <td className="num">{hours(row.plannedManDays)}</td>
                        <td className="num">{hours(row.toDateManDays)}</td>
                        <td className="pc-col-bar">
                          <Meter budget={row.plannedManDays} used={row.toDateManDays} label={row.name} plain />
                        </td>
                        <td className="num">{row.outsourcedManDays ? hours(row.outsourcedManDays) : DASH}</td>
                        {access.laborMoney ? <td className="num">{money(row.plannedCost)}</td> : null}
                      </tr>
                    ))}
                    <tr className="pc-sum">
                      <td>{t("Cost.total")}</td>
                      <td />
                      <td />
                      <td className="num">{hours(project.labor.plannedManDays)}</td>
                      <td className="num">{hours(project.labor.toDateManDays)}</td>
                      <td className="pc-col-bar" />
                      <td className="num">{project.labor.outsourcedManDays ? hours(project.labor.outsourcedManDays) : DASH}</td>
                      {access.laborMoney ? <td className="num">{money(project.labor.plannedCost)}</td> : null}
                    </tr>
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="pc-empty">{t("Cost.noPlan")}</p>
            )}
          </section>
        </>
      )}
    </>
  );
}

/** The project's own totals on top of its dialog: the same two bars as the list, plus the estimate's whole cost. */
function TotalsDetail({ detail }: { detail: ProjectCostDetail }) {
  const t = useT();
  const { project, access } = detail;
  return (
    <>
      <TotalsBar items={[project]} single />
      <LaborBar items={[project]} access={access} />
      <p className="pc-detail-meta">
        {project.estimateNo ? (
          <span>
            {t("Cost.estimate")} <strong>{project.estimateNo}</strong>
          </span>
        ) : (
          <span>{t("Cost.noEstimate")}</span>
        )}
        {project.estimateTotal !== null ? (
          <span title={t("Cost.estimateTotalHint")}>
            {t("Cost.estimateTotal")} <strong>{exact.format(project.estimateTotal)}</strong>
          </span>
        ) : null}
        {project.requests !== null ? (
          <span>
            <strong>{whole.format(project.requests)}</strong> {t("Cost.requestCount")}
          </span>
        ) : null}
        {project.labor.unplannedRows ? (
          <span className="pc-warn">
            <Icon name="alertTriangle" />
            {whole.format(project.labor.unplannedRows)} {t("Cost.unplanned")}
          </span>
        ) : null}
      </p>
    </>
  );
}
