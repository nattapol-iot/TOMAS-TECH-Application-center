"use client";
/* Projects > Overview in Timeline mode: the same filtered, sorted projects as the list, one line per project from the
   overview fields (no schedule fetch): a card (customer · number, name · dates, health and manager) and the plan's main
   headings as coloured, named phases (owner 2026-11-26), or one bar while it has none. A project's tasks load only when it is
   expanded. Clicking a project opens its plan; clicking a task opens the plan on that task. A task
   search (task name or person) finds rows across every project in scope and opens just those. The
   whole block, sort controls included, can go full screen; opening a plan leaves full screen first.
   "Original plan" draws each phase's last frozen baseline as a grey line under it, and the year list shows one calendar
   year, January to December, or two with the 2-year range; the column list draws the range daily to quarterly (owner
   2026-11-27).
   Card Schedule look (owner 2026-12-09): one short line per project, its name and % on one bar coloured by health, the
   days past its due date hatched up to today; "Phases" colours the same line by the plan's main headings instead, a
   heading not reached yet pale. The choice is remembered per person. */

import { useCallback, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { calendarYearWindow, GANTT_LONG_ZOOMS, ganttColumns, ganttSpan, ganttUnitChoices, ganttWindow, ganttYears, shiftGanttAnchor, type GanttUnit } from "../../../lib/gantt";
import { customerShort, PHASE_KEY, phaseColor } from "../../../lib/gantt-phase-colors";
import { projectLate } from "../../../lib/project-portfolio";
import { apiRequest } from "../api-client";
import { currentLocale, useT } from "../i18n";
import { searchScheduleTasks, type ProjectOverviewItem } from "../project-overview-client";
import { Icon } from "../ui";
import { useFullscreen } from "../use-fullscreen";
import { GanttChart, GanttLegend, GanttToolbar, scheduleTone, type GanttRowSpec, type GanttSegment, type GanttZoomChoice } from "./GanttChart";
import type { ProjectSchedule, ScheduleTask } from "./PlanningPricingScreens";
import { PROJECT_HEALTH_TONE } from "./ProjectPlanFields";

/** Loads and opens up to this many projects at once, so one click cannot fire a request per project in the company. */
const EXPAND_LIMIT = 20;

/** The bar's fill for each health, as the health chips above the timeline show it. */
const HEALTH_FILL: Record<string, string> = { green: "var(--green)", amber: "var(--amber)", red: "var(--red)", slate: "var(--n-400)", blue: "var(--blue)" };
type ColorBy = "status" | "phase";
function readColorBy(key: string | undefined): ColorBy {
  if (!key) return "status";
  try {
    return window.localStorage.getItem(key) === "phase" ? "phase" : "status";
  } catch {
    return "status";
  }
}

type LoadedSchedule = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; schedule: ProjectSchedule };
type TaskSearch = { query: string; matches: Map<number, Set<number>>; truncated: boolean } | { query: string; error: string };

const taskMatches = (task: ScheduleTask, hits: Set<number>): boolean => hits.has(task.id) || task.children.some((child) => taskMatches(child, hits));

export function ProjectPortfolioGantt({
  rows,
  today,
  canReadSchedule,
  includeClosed = false,
  openProjectSchedule,
  controls,
  storageKey,
}: {
  rows: ProjectOverviewItem[];
  today: string;
  canReadSchedule: boolean;
  includeClosed?: boolean;
  openProjectSchedule?: (id: number, taskId?: number) => void;
  /** Drawn above the zoom bar, inside the full-screen area (the portfolio's sort). */
  controls?: ReactNode;
  /** Where the status / phases choice is kept for this person; without it the choice lasts for the visit. */
  storageKey?: string;
}) {
  const t = useT();
  // The ref apart from the state: React Compiler treats an object holding a ref as a ref and refuses its state reads.
  const { ref: fullscreenRef, ...fullscreen } = useFullscreen<HTMLDivElement>();
  // The plan opens on another tab, so full screen ends first; otherwise it would keep covering the page.
  const openPlan = openProjectSchedule
    ? (id: number, taskId?: number) => {
        void fullscreen.exit();
        openProjectSchedule(id, taskId);
      }
    : undefined;
  // A year shows most projects' phases whole; the week view is a press away.
  const [zoom, setZoom] = useState<GanttZoomChoice>("year");
  // The bar's colour: the project's health (one bar with its name), or its plan's main headings.
  const [colorBy, setColorByState] = useState<ColorBy>(() => readColorBy(storageKey));
  const setColorBy = (next: ColorBy) => {
    setColorByState(next);
    if (!storageKey) return;
    try {
      window.localStorage.setItem(storageKey, next);
    } catch {
      /* storage blocked: the choice lasts for this visit only */
    }
  };
  // Each phase's original plan (its last frozen baseline) as a grey line under it.
  const [showBaseline, setShowBaseline] = useState(false);
  // The colour key, under the bar when asked for; most people know it after a first look.
  const [showLegend, setShowLegend] = useState(false);
  // A calendar year picked from the list, January to December; null is the window around the anchor.
  const [year, setYear] = useState<number | null>(null);
  // What a column stands for, when picked; null, or a unit the range cannot show readably, is the range's own.
  const [unit, setUnit] = useState<GanttUnit | null>(null);
  const dayText = useMemo(() => new Intl.DateTimeFormat(currentLocale(), { day: "numeric", month: "short", timeZone: "UTC" }), []);
  const day = (iso: string | null) => (iso ? dayText.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : null);
  const [anchor, setAnchor] = useState(today);
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set());
  const [schedules, setSchedules] = useState<Map<number, LoadedSchedule>>(() => new Map());
  const [taskQuery, setTaskQuery] = useState("");
  const [search, setSearch] = useState<TaskSearch | null>(null);
  const [searching, setSearching] = useState(false);
  const baseWindow = useMemo(() => (year !== null ? calendarYearWindow(year, zoom === "twoYears" ? 2 : 1) : ganttWindow(zoom === "fit" ? "year" : zoom, anchor)), [year, zoom, anchor]);
  const unitChoices = useMemo(() => ganttUnitChoices(baseWindow), [baseWindow]);
  const shownUnit: GanttUnit = unit !== null && unitChoices.includes(unit) ? unit : baseWindow.columns[0]!.kind;
  const range = useMemo(() => (shownUnit === baseWindow.columns[0]!.kind ? baseWindow : { ...baseWindow, columns: ganttColumns(baseWindow, shownUnit) }), [baseWindow, shownUnit]);
  const yearText = useMemo(() => new Intl.DateTimeFormat(currentLocale(), { year: "numeric", timeZone: "UTC" }), []);
  // The years the projects shown run through, this year included; a year the arrows stepped to stays listed.
  const yearOptions = useMemo(() => {
    const years = ganttYears(
      rows.flatMap((item) => [item.planStart, item.planFinish, item.targetDelivery]),
      today,
    );
    if (year !== null && !years.includes(year)) years.push(year);
    return years.sort((a, b) => a - b).map((value) => ({ value, label: yearText.format(new Date(Date.UTC(value, 0, 1))) }));
  }, [rows, today, yearText, year]);
  // A picked year stays for Year and 2 years (one or two calendar years); a shorter range or Today leaves it. The arrows
  // step a year at a time while one is picked.
  const changeZoom = (next: GanttZoomChoice) => {
    if (next !== "year" && next !== "twoYears") setYear(null);
    setZoom(next);
  };
  const pickYear = (next: number | null) => {
    setYear(next);
    if (next !== null) setZoom((current) => (current === "twoYears" ? current : "year"));
  };

  const load = useCallback(
    async (projectId: number) => {
      setSchedules((current) => new Map(current).set(projectId, { status: "loading" }));
      try {
        const schedule = await apiRequest<ProjectSchedule>(`/api/v1/projects/${projectId}/schedule`);
        setSchedules((current) => new Map(current).set(projectId, { status: "ready", schedule }));
      } catch (failure) {
        setSchedules((current) => new Map(current).set(projectId, { status: "error", message: failure instanceof Error ? failure.message : t("Could not load") }));
      }
    },
    [t],
  );
  const open = (projectIds: number[]) => {
    setExpanded(new Set(projectIds));
    for (const id of projectIds) {
      const loaded = schedules.get(id);
      if (!loaded || loaded.status === "error") void load(id);
    }
  };
  const expandable = rows.filter((item) => canReadSchedule && item.taskCount > 0);
  const toggle = (projectId: number) => {
    const opening = !expanded.has(projectId);
    setExpanded((current) => {
      const next = new Set(current);
      if (opening) next.add(projectId);
      else next.delete(projectId);
      return next;
    });
    const loaded = schedules.get(projectId);
    if (opening && (!loaded || loaded.status === "error")) void load(projectId);
  };
  // Only the latest search may land: Clear, or a newer search, makes an answer still in flight stale.
  const searchSequence = useRef(0);
  const runSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = taskQuery.trim();
    if (query.length < 2) return;
    const request = ++searchSequence.current;
    setSearching(true);
    try {
      const result = await searchScheduleTasks(query, includeClosed);
      if (request !== searchSequence.current) return;
      const matches = new Map<number, Set<number>>();
      for (const match of result.matches) matches.set(match.projectId, (matches.get(match.projectId) ?? new Set()).add(match.taskId));
      setSearch({ query, matches, truncated: result.truncated });
      // Open the matching projects that this view shows, in its order.
      open(
        rows
          .filter((item) => matches.has(item.id))
          .slice(0, EXPAND_LIMIT)
          .map((item) => item.id),
      );
    } catch (failure) {
      if (request === searchSequence.current) setSearch({ query, error: failure instanceof Error ? failure.message : t("Could not load") });
    } finally {
      if (request === searchSequence.current) setSearching(false);
    }
  };
  const clearSearch = () => {
    searchSequence.current += 1;
    setSearching(false);
    setSearch(null);
    setTaskQuery("");
    setExpanded(new Set());
  };
  const hits = search && "matches" in search ? search.matches : null;
  const visibleRows = hits ? rows.filter((item) => hits.has(item.id)) : rows;

  const ganttRows: GanttRowSpec[] = [];
  for (const item of visibleRows) {
    const isOpen = expanded.has(item.id);
    const phases = item.phases ?? [];
    const customer = customerShort(item.customerName);
    const percent = Math.round(Number(item.progress) || 0);
    const tone = PROJECT_HEALTH_TONE[item.health ?? "No plan"] ?? "slate";
    const dates = item.planStart && item.planFinish ? `${day(item.planStart)} – ${day(item.planFinish)}` : null;
    const late = projectLate(item, today);
    const lateText = late ? t("Gantt.daysLate").replace("{n}", String(late.days)) : null;
    const barText = `${item.name} · ${percent}%`;
    // A bar too short for its name carries it just after its end instead.
    const span = ganttSpan(item.planStart, item.planFinish, range);
    const roomy = Boolean(span && span.width >= 22);
    const usePhases = colorBy === "phase" && phases.length > 0;
    const segments: GanttSegment[] = usePhases
      ? phases.map((phase, index) => {
          const color = phaseColor(phase.name, index);
          return {
            key: `phase:${item.id}:${phase.id}`,
            start: phase.start,
            finish: phase.finish,
            tone: "blue" as const,
            label: phase.name,
            color: color.fill,
            ink: color.ink,
            faded: Boolean(phase.start && phase.start > today),
            title: `${phase.name} · ${day(phase.start)} – ${day(phase.finish)} · ${phase.progress}%${
              phase.baselineStart && phase.baselineFinish ? ` · ${t("Gantt.baseline")} ${day(phase.baselineStart)} – ${day(phase.baselineFinish)}` : ""
            }`,
            ...(showBaseline ? { baselineStart: phase.baselineStart ?? null, baselineFinish: phase.baselineFinish ?? null } : {}),
            ...(openPlan ? { onOpen: () => openPlan(item.id, phase.id) } : {}),
          };
        })
      : item.planStart && item.planFinish
        ? [
            {
              key: `bar:${item.id}`,
              start: item.planStart,
              finish: item.planFinish,
              tone,
              label: roomy ? barText : "\u00a0",
              color: HEALTH_FILL[tone] ?? "var(--n-400)",
              ink: "var(--surface)",
              title: `${item.number} · ${barText}${dates ? ` · ${dates}` : ""}`,
              ...(openPlan ? { onOpen: () => openPlan(item.id) } : {}),
            },
          ]
        : [];
    const noteText = [usePhases ? `${percent}%` : roomy ? null : barText, lateText].filter(Boolean).join(" · ");
    // After the bar, the overdue tail at today, or in phase mode the last heading (headings can run past the plan's finish).
    const lastPhase = phases.reduce<string | null>((last, phase) => (phase.finish && (!last || phase.finish > last) ? phase.finish : last), null);
    const barEnd = usePhases && lastPhase && (!item.planFinish || lastPhase > item.planFinish) ? lastPhase : item.planFinish;
    const noteAt = late && (!barEnd || today > barEnd) ? today : barEnd;
    ganttRows.push({
      key: `project:${item.id}`,
      depth: 0,
      kind: "project",
      compact: true,
      label: (
        <>
          {usePhases ? <i className="portfolio-dot" style={{ background: HEALTH_FILL[tone] }} title={t(`ProjectHealth.${item.health ?? "No plan"}`)} aria-hidden="true" /> : null}
          <b>{customer || item.number}</b>
          {customer ? <span className="mono muted"> · {item.number}</span> : null}
        </>
      ),
      accent: tone,
      ...(segments.length ? { oneLane: true, segments } : {}),
      ...(late
        ? { alerts: [{ key: `late:${item.id}`, start: late.from, finish: today, tone: "overdue" as const, title: `${lateText ?? ""} · ${t("Gantt.legendTarget")} ${day(late.from) ?? ""}` }] }
        : {}),
      ...(noteText && noteAt ? { note: { at: noteAt, text: noteText, ...(late ? { tone: "red" as const } : {}) } } : {}),
      expandable: canReadSchedule && item.taskCount > 0,
      expanded: isOpen,
      onToggle: () => toggle(item.id),
      ...(openPlan ? { onOpen: () => openPlan(item.id) } : {}),
      start: item.planStart,
      finish: item.planFinish,
      // The customer's date as a small flag on the line (the hatched tail shows it once it has passed).
      target: item.targetDelivery,
      progress: Number(item.progress),
      tone,
      title: `${item.number} · ${item.name} · ${item.managerName} · ${t(`ProjectHealth.${item.health ?? "No plan"}`)} · ${item.planStart ?? "—"} → ${item.planFinish ?? "—"} · ${percent}%`,
    });
    if (!isOpen) continue;
    const loaded = schedules.get(item.id);
    if (!loaded || loaded.status === "loading") {
      ganttRows.push({ key: `loading:${item.id}`, depth: 1, kind: "task", label: t("Loading…"), start: null, finish: null, tone: "slate", title: t("Loading…"), placeholder: t("Loading…") });
      continue;
    }
    if (loaded.status === "error") {
      ganttRows.push({ key: `error:${item.id}`, depth: 1, kind: "task", label: loaded.message, start: null, finish: null, tone: "red", title: loaded.message, placeholder: loaded.message });
      continue;
    }
    const projectHits = hits?.get(item.id) ?? null;
    const visit = (tasks: ScheduleTask[], depth: number) => {
      for (const task of tasks) {
        // Under a search, only the matching rows and the rows above them.
        if (projectHits && !taskMatches(task, projectHits)) continue;
        ganttRows.push({
          key: `task:${item.id}:${task.id}`,
          depth,
          kind: task.kind === "phase" ? "phase" : task.children.length ? "phase" : "task",
          label: (
            <>
              <span className="mono">{task.wbs}</span> {task.name}
            </>
          ),
          meta: [task.pics.map((pic) => pic.name).join(", ") || task.picExternal, t(task.status)].filter(Boolean).join(" · "),
          ...(openPlan ? { onOpen: () => openPlan(item.id, task.id) } : {}),
          start: task.planStart,
          finish: task.planFinish,
          progress: Number(task.percentComplete),
          tone: scheduleTone(task, today),
          forecastFinish: task.forecastFinish,
          baselineStart: task.baselineStart,
          baselineFinish: task.baselineFinish,
          milestone: task.isMilestone,
          selected: Boolean(projectHits?.has(task.id)),
          title: `${task.wbs} ${task.name} · ${task.planStart ?? "—"} → ${task.planFinish ?? "—"} · ${Math.round(Number(task.percentComplete) || 0)}%`,
        });
        visit(task.children, depth + 1);
      }
    };
    visit(loaded.schedule.tasks, 1);
  }
  const hiddenMatches = hits ? [...hits.keys()].filter((id) => !rows.some((item) => item.id === id)).length : 0;
  // Counted in the projects shown, so both figures describe the same rows; hidden ones are reported apart.
  const shownTaskMatches = hits ? visibleRows.reduce((sum, item) => sum + (hits.get(item.id)?.size ?? 0), 0) : 0;
  const notOpened = hits ? Math.max(0, visibleRows.length - EXPAND_LIMIT) : 0;

  return (
    <div ref={fullscreenRef} className={`portfolio-gantt${fullscreen.active ? " is-fullscreen" : ""}${fullscreen.overlay ? " is-overlay" : ""}`}>
      {/* One row (owner 2026-11-27: "ตรงนี้มันรกๆมากเลย"): what is shown and in which order on the left, the task search and
          the display toggles on the right, every control 32 px; the colour key opens from its own button. */}
      <div className="portfolio-gantt-bar">
        <div className="portfolio-gantt-group">
          {controls}
          <GanttToolbar
            compact
            zoom={zoom}
            onZoom={changeZoom}
            onShift={(direction) => (year !== null ? setYear(year + direction) : setAnchor((value) => shiftGanttAnchor(zoom === "fit" ? "year" : zoom, value, direction)))}
            onToday={() => {
              setYear(null);
              setAnchor(today);
            }}
            zooms={GANTT_LONG_ZOOMS}
            year={{ value: year, options: yearOptions, onChange: pickYear }}
            unit={{ value: shownUnit, options: unitChoices, onChange: setUnit }}
          />
        </div>
        <div className="portfolio-gantt-group">
          {canReadSchedule ? (
            <form
              className="portfolio-gantt-search"
              role="search"
              onSubmit={(event) => {
                void runSearch(event);
              }}
            >
              <Icon name="search" />
              <input
                type="search"
                value={taskQuery}
                maxLength={100}
                onChange={(event) => setTaskQuery(event.target.value)}
                placeholder={t("Gantt.taskSearchShort")}
                aria-label={t("Gantt.taskSearch")}
                title={t("Gantt.taskSearchHint")}
                disabled={searching}
              />
              {search ? (
                <button className="icon-btn" type="button" onClick={clearSearch} aria-label={t("Gantt.clearSearch")} title={t("Gantt.clearSearch")}>
                  <Icon name="x" />
                </button>
              ) : null}
            </form>
          ) : null}
          {/* Open the projects shown, or close every open one: one button that says which it will do. */}
          {canReadSchedule ? (
            expanded.size ? (
              <button type="button" className="btn ghost sm" onClick={() => setExpanded(new Set())}>
                <Icon name="minus" />
                {t("Gantt.collapseAll")}
              </button>
            ) : (
              <button
                type="button"
                className="btn ghost sm"
                disabled={!expandable.length || Boolean(hits)}
                title={expandable.length > EXPAND_LIMIT ? t("Gantt.expandLimit").replace("{n}", String(EXPAND_LIMIT)) : undefined}
                onClick={() => open(expandable.slice(0, EXPAND_LIMIT).map((item) => item.id))}
              >
                <Icon name="plus" />
                {t("Gantt.expandVisible")}
              </button>
            )
          ) : null}
          <div className="portfolio-color-by" role="group" aria-label={t("Gantt.colorBy")} title={t("Gantt.colorByHint")} data-guide="project.colorBy">
            {(["status", "phase"] as const).map((value) => (
              <button key={value} type="button" className="btn ghost sm" aria-pressed={colorBy === value} onClick={() => setColorBy(value)}>
                {t(value === "status" ? "Gantt.colorStatus" : "Gantt.colorPhase")}
              </button>
            ))}
          </div>
          <button type="button" className="btn ghost sm" data-guide="project.baseline" aria-pressed={showBaseline} title={t("Gantt.baselineHint")} onClick={() => setShowBaseline(!showBaseline)}>
            <Icon name="compare" />
            {t("Gantt.baseline")}
          </button>
          <button
            type="button"
            className="btn ghost sm icon-only"
            data-guide="project.legend"
            aria-pressed={showLegend}
            aria-label={t("Gantt.legend")}
            title={t("Gantt.legend")}
            onClick={() => setShowLegend(!showLegend)}
          >
            <Icon name="help" />
          </button>
          <button
            type="button"
            className="btn ghost sm icon-only"
            aria-pressed={fullscreen.active}
            aria-label={t(fullscreen.active ? "Gantt.exitFullScreen" : "Gantt.fullScreen")}
            title={t(fullscreen.active ? "Gantt.exitFullScreen" : "Gantt.fullScreen")}
            onClick={() => {
              void fullscreen.toggle();
            }}
          >
            <Icon name={fullscreen.active ? "minimize" : "maximize"} />
          </button>
        </div>
      </div>
      {/* Phase mode names its colours on a thin row of their own, so the toolbar stays one line. */}
      {colorBy === "phase" ? (
        <div className="portfolio-phase-key" data-guide="project.phaseKey">
          {PHASE_KEY.map((kind) => (
            <span key={kind.key}>
              <i style={{ background: kind.fill }} aria-hidden="true" />
              {t(`Gantt.phaseKind.${kind.key}`)}
            </span>
          ))}
          <span className="muted">{t("Gantt.phaseFaded")}</span>
          <span>
            <i className="overdue" aria-hidden="true" />
            {t("Gantt.overdueKey")}
          </span>
        </div>
      ) : null}
      {showLegend ? <GanttLegend baseline={expanded.size > 0 || showBaseline} target /> : null}
      {search && ("error" in search || hits) ? (
        <p className="portfolio-gantt-status">
          {"error" in search ? (
            <span className="danger-text" role="alert">
              {search.error}
            </span>
          ) : (
            <span className="muted" role="status">
              {t("Gantt.searchResult").replace("{tasks}", String(shownTaskMatches)).replace("{projects}", String(visibleRows.length))}
              {hiddenMatches ? ` · ${t("Gantt.searchHidden").replace("{n}", String(hiddenMatches))}` : ""}
              {notOpened ? ` · ${t("Gantt.expandLimit").replace("{n}", String(EXPAND_LIMIT))}` : ""}
              {search.truncated ? ` · ${t("Gantt.searchTruncated")}` : ""}
            </span>
          )}
        </p>
      ) : null}
      <GanttChart rows={ganttRows} range={range} today={today} sideHeader="Gantt.projectColumn" label="Gantt.portfolioLabel" />
    </div>
  );
}
