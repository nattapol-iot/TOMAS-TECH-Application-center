"use client";
/*
 * A project's Overview tab on one screen (owner 2026-12-09, after the Card Schedule demo: "น้องๆในทีมเห็นแค่นี้ก็เพียงพอ"):
 * - one status line: progress against where it should be today, how far behind, delivery, rows to chase, man-hours,
 *   day requests, and the PM and lead;
 * - the Master Plan headings as coloured bars on one timeline with their %, a late heading outlined red, and under them
 *   who does what: each person's rows as "row · % · used/plan days" (8 confirmed hours = 1 day);
 * - on the right, the customer's payment stages, the hours confirmed this week, the latest changes one line per task,
 *   and small counts of documents, purchase requests and open issues, each a way to where they are handled.
 * ProjectOverviewTab (CoreScreens.tsx) reads the data; this draws it. Money is never shown here.
 */
import type { ReactNode } from "react";
import { ganttColumns, ganttFitWindow, ganttSpan, ganttUnitChoices } from "../../../lib/gantt";
import { phaseColor } from "../../../lib/gantt-phase-colors";
import { currentLocale, useT } from "../i18n";
import { Icon } from "../ui";
import { GanttChart, type GanttRowSpec, type GanttSegment } from "./GanttChart";
import type { ScheduleTask } from "./PlanningPricingScreens";
import { useProjectCopy } from "./ProjectScope";
import "./project-overview-board.css";

const HOURS_PER_DAY = 8;

export type BoardHeading = { id: number; name: string; planStart: string | null; planFinish: string | null; progress: number | null; late: boolean };
export type BoardPerson = { id: number; name: string; role: string; weekHours: number };
export type BoardActivity = { key: string; actor: string; task: string; text: string; at: string; more: number };
export type BoardStatusItem = { key: string; label: string; value: ReactNode; note?: string; tone?: "red" | "amber" | "green"; title?: string; onSelect: () => void };

/** Rows that carry work: no sub rows under them, not a heading, not a milestone. */
export function workRows(tasks: readonly ScheduleTask[]): ScheduleTask[] {
  const parents = new Set(tasks.map((task) => task.parentId).filter((id): id is number => id !== null));
  return tasks.filter((task) => !parents.has(task.id) && task.kind !== "phase" && !task.isMilestone && task.planStart && task.planFinish);
}

/** The heading (top row) each row sits under, so a person's bar takes its heading's colour. */
export function rootOf(tasks: readonly ScheduleTask[]): Map<number, number> {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const roots = new Map<number, number>();
  for (const task of tasks) {
    let current: ScheduleTask | undefined = task;
    const seen = new Set<number>();
    while (current && current.parentId !== null && byId.has(current.parentId) && !seen.has(current.id)) {
      seen.add(current.id);
      current = byId.get(current.parentId);
    }
    roots.set(task.id, current?.id ?? task.id);
  }
  return roots;
}

/**
 * The latest changes, one line per person and task (owner 2026-12-09: "รวมการแก้ของงานเดียวกันเป็นบรรทัดเดียว"): the newest
 * change of each pair, and how many more there were. Entries come newest first.
 */
export function groupActivity<Entry extends { id: number; actor: string; task: string | null; at: string }>(
  entries: readonly Entry[],
  describe: (entry: Entry) => string,
  wholePlan: string,
  limit = 5,
): BoardActivity[] {
  const groups = new Map<string, BoardActivity>();
  for (const entry of entries) {
    const key = `${entry.actor}\u0000${entry.task ?? ""}`;
    const group = groups.get(key);
    if (group) group.more += 1;
    else groups.set(key, { key: `${entry.id}`, actor: entry.actor, task: entry.task ?? wholePlan, text: describe(entry), at: entry.at, more: 0 });
  }
  return [...groups.values()].slice(0, limit);
}

/** Lines a person gets on the Overview before the rest is counted as "+N more". */
const PERSON_ROW_LIMIT = 5;

/**
 * A person's rows for the Overview: unfinished ones first by start date (what they are on now and next), then finished
 * ones, newest first; at most `limit`, and how many were left out.
 */
export function personRows(rows: readonly ScheduleTask[], today: string, limit: number): { rows: ScheduleTask[]; hidden: number } {
  const open = rows.filter((row) => row.percentComplete < 100).sort((a, b) => (a.planStart ?? "").localeCompare(b.planStart ?? "") || a.id - b.id);
  const done = rows.filter((row) => row.percentComplete >= 100).sort((a, b) => (b.planFinish ?? "").localeCompare(a.planFinish ?? "") || a.id - b.id);
  // Finished work long past is history, not who does what: only the last 30 days of it.
  const recent = done.filter((row) => !row.planFinish || Date.parse(`${today}T00:00:00Z`) - Date.parse(`${row.planFinish}T00:00:00Z`) <= 30 * 86_400_000);
  const ordered = [...open, ...recent];
  return { rows: ordered.slice(0, limit), hidden: Math.max(0, ordered.length - limit) };
}

export function ProjectOverviewBoard({
  today,
  status,
  people,
  headings,
  tasks,
  target,
  payments,
  week,
  activity,
  counts,
  error,
  onPlan,
  onMembers,
}: {
  today: string;
  status: { items: BoardStatusItem[]; pm: string; lead: string | null };
  /** The PM, lead and members, with their roles; null while loading. */
  people: BoardPerson[] | null;
  headings: BoardHeading[] | null;
  /** The plan's rows, for who does what; null while loading or when the reader may not read the plan. */
  tasks: ScheduleTask[] | null;
  target: string | null;
  payments: { steps: { key: string; label: string; done: boolean }[]; onEdit: (() => void) | null };
  week: BoardPerson[] | null;
  activity: BoardActivity[] | null;
  counts: { key: string; label: string; value: number | null; onOpen: (() => void) | null }[];
  error: { message: string; retryLabel: string; onRetry: () => void } | null;
  onPlan: () => void;
  onMembers: () => void;
}) {
  const t = useT();
  const copy = useProjectCopy();
  const dayText = new Intl.DateTimeFormat(currentLocale(), { day: "numeric", month: "short", timeZone: "UTC" });
  const day = (iso: string | null) => (iso ? dayText.format(new Date(`${iso.slice(0, 10)}T00:00:00Z`)) : "–");
  const timeText = new Intl.DateTimeFormat(currentLocale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

  const shownHeadings = headings ?? [];
  const leaves = tasks ? workRows(tasks) : [];
  const roots = tasks ? rootOf(tasks) : new Map<number, number>();
  const headingIndex = new Map(shownHeadings.map((heading, index) => [heading.id, index]));
  const headingColor = (rootId: number | undefined, fallbackName: string) => {
    const index = rootId === undefined ? undefined : headingIndex.get(rootId);
    const heading = index === undefined ? undefined : shownHeadings[index];
    return phaseColor(heading?.name ?? fallbackName, index ?? 0);
  };
  const fit = ganttFitWindow([...shownHeadings.flatMap((heading) => [heading.planStart, heading.planFinish]), target, today], today);
  // A column a month reads best on this half-screen chart; a short plan keeps the window's own unit.
  const unit = ganttUnitChoices(fit).includes("month") ? "month" : (fit.columns[0]?.kind ?? "month");
  const range = { ...fit, columns: ganttColumns(fit, unit) };

  const rows: GanttRowSpec[] = [];
  rows.push({
    key: "section:plan",
    depth: 0,
    kind: "phase",
    compact: true,
    label: <span className="pov-section">{copy("แผนหลัก (ตามที่ตกลงกับลูกค้า)", "Master plan (as agreed with the customer)", "マスタープラン（顧客と合意）")}</span>,
    title: "",
    tone: "slate",
    start: null,
    finish: null,
    placeholder: "",
  });
  shownHeadings.forEach((heading, index) => {
    const color = phaseColor(heading.name, index);
    const percent = heading.progress === null ? null : Math.round(heading.progress);
    const segment: GanttSegment = {
      key: `heading:${heading.id}`,
      start: heading.planStart,
      finish: heading.planFinish,
      tone: "blue",
      label: percent === null ? " " : `${percent}%`,
      color: color.fill,
      ink: color.ink,
      faded: Boolean(heading.planStart && heading.planStart > today),
      late: heading.late,
      title: `${heading.name} · ${day(heading.planStart)} – ${day(heading.planFinish)}${percent === null ? "" : ` · ${percent}%`}`,
      onOpen: onPlan,
    };
    rows.push({
      key: `heading:${heading.id}`,
      depth: 0,
      kind: "task",
      compact: true,
      label: (
        <>
          <i className="pov-dot" style={{ background: color.fill }} aria-hidden="true" />
          {heading.name}
        </>
      ),
      status: heading.planStart ? `${day(heading.planStart)} – ${day(heading.planFinish)}` : copy("ยังไม่แตกแผน", "Not broken down", "未展開"),
      title: heading.name,
      tone: heading.late ? "red" : "blue",
      start: heading.planStart,
      finish: heading.planFinish,
      ...(heading.planStart ? { oneLane: true, segments: [segment] } : {}),
      placeholder: "",
    });
  });

  // Who does what: everyone on the project, and anyone else a row names; each person's rows in their heading's colour.
  const byPerson = new Map<number, { name: string; role: string | null; rows: ScheduleTask[] }>();
  for (const person of people ?? []) byPerson.set(person.id, { name: person.name, role: person.role === "Member" ? null : person.role, rows: [] });
  for (const row of leaves)
    for (const pic of row.pics) {
      const entry = byPerson.get(pic.id) ?? { name: pic.name, role: null, rows: [] };
      entry.rows.push(row);
      byPerson.set(pic.id, entry);
    }
  const working = [...byPerson.entries()].filter(([, entry]) => entry.rows.length || entry.role);
  if (tasks) {
    rows.push({
      key: "section:people",
      depth: 0,
      kind: "phase",
      compact: true,
      label: <span className="pov-section">{copy(`ใครทำอะไร · ${working.length} คน`, `Who does what · ${working.length}`, `担当 · ${working.length}人`)}</span>,
      title: "",
      tone: "slate",
      start: null,
      finish: null,
      placeholder: "",
    });
    for (const [id, entry] of working) {
      // A line per row, so a short bar's words never run over the next bar: the open rows by date, then the rest.
      const shown = personRows(entry.rows, today, PERSON_ROW_LIMIT);
      const segmentOf = (row: ScheduleTask): GanttSegment => {
        const color = headingColor(roots.get(row.id), row.name);
        const used = Math.round(((row.actualHours ?? 0) / HOURS_PER_DAY) * 10) / 10;
        const plan = Math.round((row.planManDays || 0) * 10) / 10;
        const late = row.percentComplete < 100 && Boolean(row.planFinish && row.planFinish < today);
        const text = `${row.wbs ? `${row.wbs} ` : ""}${row.name} · ${Math.round(row.percentComplete)}%${plan ? ` · ${used}/${plan} ${t("days")}` : ""}`;
        // About 4 px to 1% of this half-screen chart, and 6.5 px to a character: a bar too short for its words writes them after it.
        const span = ganttSpan(row.planStart, row.planFinish, range);
        return {
          key: `work:${id}:${row.id}`,
          labelOutside: !span || span.width < text.length * 1.6,
          start: row.planStart,
          finish: row.planFinish,
          tone: "blue" as const,
          label: text,
          color: color.fill,
          ink: color.ink,
          faded: row.percentComplete === 0 && Boolean(row.planStart && row.planStart > today),
          late,
          title: `${text} · ${day(row.planStart)} – ${day(row.planFinish)}`,
          onOpen: onPlan,
        };
      };
      const lines = shown.rows.length ? shown.rows : [null];
      lines.forEach((row, index) => {
        rows.push({
          key: `person:${id}:${row?.id ?? "none"}`,
          depth: 0,
          kind: "task",
          compact: true,
          label: index ? "" : entry.name,
          ...(!index && entry.role ? { status: entry.role } : {}),
          title: entry.name,
          tone: "blue",
          start: null,
          finish: null,
          ...(row ? { oneLane: true, segments: [segmentOf(row)] } : {}),
          placeholder: row ? "" : copy("ยังไม่มีงานในแผน", "No rows in the plan", "計画に作業なし"),
        });
      });
      if (shown.hidden)
        rows.push({
          key: `person:${id}:more`,
          depth: 0,
          kind: "task",
          compact: true,
          label: "",
          title: entry.name,
          tone: "blue",
          start: null,
          finish: null,
          placeholder: copy(`+ อีก ${shown.hidden} งาน · ดูในแผนงาน`, `+ ${shown.hidden} more · see the plan`, `ほか${shown.hidden}件 · 計画で表示`),
        });
    }
  }

  const paid = payments.steps.filter((step) => step.done).length;
  const weekMax = Math.max(40, ...(week ?? []).map((person) => person.weekHours));
  return (
    <div className="pov">
      <div className="pov-status" data-guide="projectPage.summary">
        {status.items.map((item) => (
          <button key={item.key} type="button" className={`pov-stat${item.tone ? ` ${item.tone}` : ""}`} title={item.title} onClick={item.onSelect}>
            <span className="pov-stat-label">{item.label}</span>
            <strong>{item.value}</strong>
            {item.note ? <small>{item.note}</small> : null}
          </button>
        ))}
        <span className="pov-people">
          <span className="muted">PM</span> <b>{status.pm}</b>
          {status.lead ? (
            <>
              <span className="muted"> · Lead</span> <b>{status.lead}</b>
            </>
          ) : null}
        </span>
      </div>
      {error ? (
        <div className="callout danger pov-error" role="alert">
          <Icon name="alertTriangle" />
          <span>{error.message}</span>
          <button type="button" className="btn sm" onClick={error.onRetry}>
            {error.retryLabel}
          </button>
        </div>
      ) : null}
      <div className="pov-body">
        <section className="pov-card pov-plan" data-guide="projectPage.boxes">
          <header>
            <h3>{copy("แผนหลักและคนในโครงการ", "Master plan and people", "マスタープランと担当者")}</h3>
            <span className="muted">
              {day(range.start)} – {day(range.end)}
            </span>
            <button type="button" className="btn sm" onClick={onPlan}>
              {t("ProjectPage.open.plan")}
              <Icon name="chevronRight" />
            </button>
          </header>
          {headings === null && !error ? <p className="muted pov-empty">{t("Loading…")}</p> : null}
          {headings !== null && !shownHeadings.length ? <p className="muted pov-empty">{copy("ยังไม่มีแผนงาน", "No plan yet", "計画はまだありません")}</p> : null}
          {shownHeadings.length ? <GanttChart rows={rows} range={range} today={today} sideHeader="Gantt.headingColumn" label="Gantt.planLabel" deliveryTarget={target} /> : null}
        </section>
        <aside className="pov-side">
          <section className="pov-card" data-box="payments">
            <header>
              <h3>{t("CRM.customerPayments")}</h3>
              <span className="muted">
                {paid}/{payments.steps.length}
              </span>
              {payments.onEdit ? (
                <button type="button" className="btn ghost sm" onClick={payments.onEdit}>
                  {copy("ติ๊กใน แก้ไขโครงการ", "Tick in Edit project", "案件の編集でチェック")}
                </button>
              ) : null}
            </header>
            <ol className="pov-steps">
              {payments.steps.map((step) => (
                <li key={step.key} className={step.done ? "done" : undefined}>
                  <i aria-hidden="true">{step.done ? <Icon name="check" /> : null}</i>
                  <span>{step.label}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="pov-card" data-box="team">
            <header>
              <h3>{copy("ชั่วโมงสัปดาห์นี้", "Hours this week", "今週の時間")}</h3>
              <span className="muted">{copy("ยืนยันแล้ว", "confirmed", "確定済み")}</span>
              <button type="button" className="btn ghost sm" onClick={onMembers}>
                {t("ProjectPage.open.team")}
              </button>
            </header>
            {week === null ? (
              <p className="muted pov-empty">{error ? "–" : t("Loading…")}</p>
            ) : (
              <ul className="pov-hours">
                {week.map((person) => (
                  <li key={person.id}>
                    <span className="pov-name">{person.name}</span>
                    <span className="pov-meter" aria-hidden="true">
                      <i style={{ width: `${Math.min(100, (person.weekHours / weekMax) * 100)}%` }} />
                    </span>
                    <span className="pov-num">{person.weekHours ? `${person.weekHours} ${t("Plan.mhHours")}` : "–"}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="pov-card pov-activity" data-box="activity">
            <header>
              <h3>{copy("ความเคลื่อนไหวล่าสุด", "Latest activity", "最近の動き")}</h3>
              <button type="button" className="btn ghost sm" onClick={onPlan}>
                {copy("ทั้งหมด", "All", "すべて")}
              </button>
            </header>
            {activity === null ? (
              <p className="muted pov-empty">{error ? "–" : t("Loading…")}</p>
            ) : activity.length ? (
              <ul>
                {activity.map((entry) => (
                  <li key={entry.key}>
                    <span className="pov-who">
                      <b>{entry.actor}</b> · {entry.task}
                    </span>
                    <small>
                      {entry.text}
                      {entry.more ? ` · ${copy(`+${entry.more} การแก้`, `+${entry.more} more`, `ほか${entry.more}件`)}` : ""} · {timeText.format(new Date(entry.at))}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted pov-empty">{copy("ยังไม่มีความเคลื่อนไหว", "Nothing yet", "まだありません")}</p>
            )}
          </section>
          <div className="pov-tiles">
            {counts.map((count) => (
              <button key={count.key} type="button" className="pov-tile" disabled={!count.onOpen} onClick={count.onOpen ?? undefined}>
                <span>{count.label}</span>
                <strong>{count.value ?? "–"}</strong>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
