/*
 * Projects > Plan > Person-days (owner 2026-12-09): a card per person, one line per row of theirs with its period, the
 * planned days (typed here, saved on its own), the days used from the hours confirmed in My Work and how far through it is.
 * "+ Add work" puts the person on a row of the plan, or writes a new row under a heading, in one line. Outsourced manpower
 * has a card of its own as people × days. The day-by-day People table is still one button away.
 */
import { useMemo, useState } from "react";
import { ApiClientError, apiRequest } from "../api-client";
import { currentLocale, useT } from "../i18n";
import { Icon } from "../ui";
import { workingDays } from "../../../lib/resource-planning";
import { flatten, outsourceRows, parsePlanDays, personDayCards, type PersonDaysRow } from "../../../lib/plan-person-days";
import type { ProjectSchedule, ScheduleTask } from "./PlanningPricingScreens";
import "./plan-person-days.css";

type Props = {
  schedule: ProjectSchedule;
  canEdit: boolean;
  meId: number;
  today: string;
  notify: (message: string) => void;
  onReload: () => Promise<void>;
  onOpenTask: (taskId: number) => void;
  onDaily: () => void;
  ensureMembers: (userIds: number[]) => Promise<void>;
};

const figure = (value: number) => new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 1 }).format(value);
const span = (start: string | null, finish: string | null) => {
  if (!start) return "—";
  const format = new Intl.DateTimeFormat(currentLocale(), { day: "numeric", month: "short" });
  const from = format.format(new Date(`${start.slice(0, 10)}T00:00:00`));
  return !finish || finish.slice(0, 10) === start.slice(0, 10) ? from : `${from} – ${format.format(new Date(`${finish.slice(0, 10)}T00:00:00`))}`;
};
const isConflict = (error: unknown) => error instanceof ApiClientError && error.status === 409;

/** The whole row as the plan's PUT takes it, with the change on top (the same body PlanSheet.tsx sends). */
function putBody(task: ScheduleTask, scheduleVersion: string | null, patch: { planManDays?: number; picUserIds?: number[] }) {
  return {
    scheduleVersion,
    rowVersion: task.rowVersion,
    parentId: task.parentId,
    sortOrder: task.sortOrder,
    kind: task.kind,
    name: task.name,
    isMilestone: task.isMilestone,
    visibility: task.visibility,
    planStart: task.storedPlanStart === undefined ? task.planStart : task.storedPlanStart,
    planDays: task.planDays,
    startMode: task.startMode,
    predecessorId: task.predecessorId,
    lagDays: task.lagDays,
    extraLinks: task.startMode === "linked" ? (task.extraLinks ?? []) : [],
    picUserIds: patch.picUserIds ?? task.pics.map((pic) => pic.id),
    picExternal: task.picExternal ?? "",
    planManDays: patch.planManDays ?? (Number(task.planManDays) || 0),
    ...(task.kind === "phase" ? {} : { discipline: task.discipline ?? null }),
  };
}

export function PlanPersonDays({ schedule, canEdit, meId, today, notify, onReload, onOpenTask, onDaily, ensureMembers }: Props) {
  const t = useT();
  const [mine, setMine] = useState(false);
  const [adding, setAdding] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const cards = useMemo(() => personDayCards(schedule.tasks, today), [schedule.tasks, today]);
  const outsourced = useMemo(() => outsourceRows(schedule.tasks), [schedule.tasks]);
  const shown = mine ? cards.filter((card) => card.id === meId) : cards;
  const plan = cards.reduce((sum, card) => sum + card.plan, 0);
  const used = cards.reduce((sum, card) => sum + card.used, 0);
  const budget = schedule.manHours?.budgetManDays ?? null;

  const save = async (task: ScheduleTask, patch: { planManDays?: number; picUserIds?: number[] }) => {
    setBusy(true);
    try {
      if (patch.picUserIds) await ensureMembers(patch.picUserIds);
      await apiRequest(`/api/v1/schedule/tasks/${task.id}`, { method: "PUT", body: JSON.stringify(putBody(task, schedule.scheduleVersion, patch)) });
      await onReload();
      return true;
    } catch (failure) {
      notify(isConflict(failure) ? t("People.conflict") : failure instanceof Error ? failure.message : String(failure));
      if (isConflict(failure)) await onReload().catch(() => undefined);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const create = async (personId: number, parentId: number, name: string, start: string, finish: string, days: number) => {
    setBusy(true);
    try {
      await ensureMembers([personId]);
      await apiRequest(`/api/v1/projects/${schedule.projectId}/schedule/tasks`, {
        method: "POST",
        body: JSON.stringify({
          scheduleVersion: schedule.scheduleVersion,
          parentId,
          beforeId: null,
          sortOrder: 0,
          kind: "task",
          name,
          isMilestone: false,
          visibility: "Internal",
          planStart: start,
          planDays: Math.max(1, workingDays(start, finish, schedule.holidays ?? []).length),
          startMode: "manual",
          predecessorId: null,
          lagDays: 0,
          extraLinks: [],
          picUserIds: [personId],
          picExternal: "",
          planManDays: days,
        }),
      });
      await onReload();
      return true;
    } catch (failure) {
      notify(isConflict(failure) ? t("People.conflict") : failure instanceof Error ? failure.message : String(failure));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ppd" data-guide="plan.personDays" aria-busy={busy}>
      <div className="ppd-head">
        <strong>{t("PersonDays.title")}</strong>
        <span className="ppd-total">
          {t("PersonDays.plan")} {figure(plan)} {t("days")} · {t("PersonDays.used")} {figure(used)} {t("days")}
          {budget !== null ? (
            <span className="muted">
              {" "}
              · {t("PersonDays.budget")} {figure(budget * 8)} {t("PersonDays.hours")} ({figure(budget)} {t("days")})
            </span>
          ) : null}
        </span>
        <span className="ppd-note muted">{t("PersonDays.usedFrom")}</span>
        <span className="ppd-seg" role="group" aria-label={t("PersonDays.whose")}>
          <button type="button" aria-pressed={!mine} onClick={() => setMine(false)}>
            {t("PersonDays.everyone")}
          </button>
          <button type="button" aria-pressed={mine} onClick={() => setMine(true)}>
            {t("PersonDays.mine")}
          </button>
        </span>
        <button type="button" className="btn ghost sm" data-guide="plan.daily" onClick={onDaily} title={t("PersonDays.dailyHint")}>
          <Icon name="table" />
          {t("People.view")}
        </button>
      </div>
      {!shown.length && !outsourced.length ? <p className="ppd-empty muted">{t(mine ? "PersonDays.noneMine" : "PersonDays.none")}</p> : null}
      {shown.map((card) => (
        <section key={card.id} className="ppd-card" data-person={card.id}>
          <header>
            <b>{card.name}</b>
            <span className="ppd-count">{t("PersonDays.rows").replace("{n}", String(card.rows.length))}</span>
            <span className="ppd-sum">
              {t("PersonDays.plan")} <b>{figure(card.plan)}</b> {t("days")} · {t("PersonDays.used")} <b>{figure(card.used)}</b> {t("days")}
            </span>
            {canEdit ? (
              <button type="button" className="btn default sm" data-guide="plan.addWork" disabled={busy} onClick={() => setAdding(adding === card.id ? null : card.id)}>
                <Icon name="plus" />
                {t("PersonDays.add")}
              </button>
            ) : null}
          </header>
          <table>
            <thead>
              <tr>
                <th>{t("Task")}</th>
                <th>{t("PersonDays.period")}</th>
                <th className="num">{t("PersonDays.planDays")}</th>
                <th className="num">{t("PersonDays.usedDays")}</th>
                <th>{t("PersonDays.against")}</th>
                <th className="num">%</th>
              </tr>
            </thead>
            <tbody>
              {card.rows.map((row) => (
                <Line key={row.task.id} row={row} canEdit={canEdit && !busy} onOpen={() => onOpenTask(row.task.id)} onPlan={(days) => save(row.task as ScheduleTask, { planManDays: days })} />
              ))}
              {adding === card.id ? (
                <AddLine
                  schedule={schedule}
                  personId={card.id}
                  today={today}
                  busy={busy}
                  onCancel={() => setAdding(null)}
                  onAssign={async (task, days) => {
                    if (await save(task, { picUserIds: [...task.pics.map((pic) => pic.id), card.id], ...(days !== null ? { planManDays: days } : {}) })) setAdding(null);
                  }}
                  onCreate={async (parentId, name, start, finish, days) => {
                    if (await create(card.id, parentId, name, start, finish, days)) setAdding(null);
                  }}
                />
              ) : null}
            </tbody>
          </table>
        </section>
      ))}
      {outsourced.length && !mine ? (
        <section className="ppd-card ppd-out" data-guide="plan.outsourceCard">
          <header>
            <b>{t("PersonDays.outsource")}</b>
            <span className="ppd-count">{t("PersonDays.contractor")}</span>
            <span className="ppd-sum">
              {t("PersonDays.plan")} <b>{figure(outsourced.reduce((sum, row) => sum + row.plan, 0))}</b> {t("PersonDays.personDays")}
            </span>
          </header>
          <table>
            <thead>
              <tr>
                <th>{t("Task")}</th>
                <th>{t("PersonDays.period")}</th>
                <th className="num">{t("PersonDays.peopleTimesDays")}</th>
                <th className="num">{t("PersonDays.planDays")}</th>
              </tr>
            </thead>
            <tbody>
              {outsourced.map((row) => (
                <tr key={row.task.id}>
                  <td>
                    <button type="button" className="ppd-name" onClick={() => onOpenTask(row.task.id)}>
                      <span className="muted">{row.task.wbs}</span> {row.task.name}
                    </button>
                    {row.supplier ? <span className="ppd-supplier">{row.supplier}</span> : null}
                  </td>
                  <td className="muted">{span(row.task.planStart, row.task.planFinish)}</td>
                  <td className="num">{row.days ? `${row.people} × ${row.days}` : "—"}</td>
                  <td className="num">{figure(row.plan)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  );
}

function Line({ row, canEdit, onOpen, onPlan }: { row: PersonDaysRow; canEdit: boolean; onOpen: () => void; onPlan: (days: number) => Promise<boolean> }) {
  const t = useT();
  const [text, setText] = useState<string | null>(null);
  const commit = async () => {
    if (text === null) return;
    const days = parsePlanDays(text);
    if (days === null || days === row.plan) return setText(null);
    if (await onPlan(days)) setText(null);
  };
  const fill = row.plan > 0 ? Math.min(100, (row.used / row.plan) * 100) : 0;
  return (
    <tr className={row.over ? "over" : undefined}>
      <td>
        <button type="button" className="ppd-name" onClick={onOpen}>
          <span className="muted">{row.task.wbs}</span> {row.task.name}
        </button>
        {row.late ? <span className="ppd-late">{t("PersonDays.late")}</span> : null}
        {row.sharedWith > 1 ? <span className="ppd-shared">{t("PersonDays.shared").replace("{n}", String(row.sharedWith))}</span> : null}
      </td>
      <td className="muted">{span(row.task.planStart, row.task.planFinish)}</td>
      <td className="num">
        {canEdit ? (
          <input
            className="ppd-input"
            inputMode="decimal"
            aria-label={`${t("PersonDays.planDays")} · ${row.task.wbs} ${row.task.name}`}
            value={text ?? String(row.plan)}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setText(event.currentTarget.value)}
            onBlur={() => void commit()}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
              if (event.key === "Escape") setText(null);
            }}
          />
        ) : (
          figure(row.plan)
        )}
      </td>
      <td className={`num${row.over ? " red" : ""}`}>{figure(row.used)}</td>
      <td>
        <span className="ppd-meter">
          <span className="ppd-track">
            <i style={{ width: `${fill}%` }} />
          </span>
          <span className="ppd-ratio">{row.over ? t("PersonDays.over").replace("{n}", figure(row.over)) : `${figure(row.used)}/${figure(row.plan)}`}</span>
        </span>
      </td>
      <td className="num">
        <span className={`ppd-pct${row.percent >= 100 ? " done" : row.percent > 0 ? " on" : ""}`}>{row.percent}</span>
      </td>
    </tr>
  );
}

function AddLine({
  schedule,
  personId,
  today,
  busy,
  onCancel,
  onAssign,
  onCreate,
}: {
  schedule: ProjectSchedule;
  personId: number;
  today: string;
  busy: boolean;
  onCancel: () => void;
  onAssign: (task: ScheduleTask, days: number | null) => Promise<void>;
  onCreate: (parentId: number, name: string, start: string, finish: string, days: number) => Promise<void>;
}) {
  const t = useT();
  const rows = useMemo(() => flatten(schedule.tasks) as ScheduleTask[], [schedule.tasks]);
  const open = rows.filter((task) => task.kind !== "phase" && task.laborSource !== "Outsourced" && !task.pics.some((pic) => pic.id === personId) && !task.managedByResourcePlan);
  const headings = rows.filter((task) => task.kind === "phase");
  const [pick, setPick] = useState(open[0] ? `task:${open[0].id}` : headings[0] ? `new:${headings[0].id}` : "");
  const [name, setName] = useState("");
  const [start, setStart] = useState(today);
  const [finish, setFinish] = useState(today);
  const [days, setDays] = useState("");
  const chosen = pick.startsWith("task:") ? rows.find((task) => task.id === Number(pick.slice(5))) : undefined;
  const planDays = parsePlanDays(days);
  const ready = chosen ? days.trim() === "" || planDays !== null : pick.startsWith("new:") && name.trim() !== "" && start <= finish && planDays !== null;
  const submit = () => {
    if (!ready || busy) return;
    if (chosen) void onAssign(chosen, days.trim() === "" ? null : planDays);
    else void onCreate(Number(pick.slice(4)), name.trim(), start, finish, planDays ?? 0);
  };
  return (
    <tr className="ppd-add">
      <td>
        <select aria-label={t("PersonDays.pick")} value={pick} onChange={(event) => setPick(event.currentTarget.value)}>
          {open.length ? (
            <optgroup label={t("PersonDays.fromPlan")}>
              {open.map((task) => (
                <option key={task.id} value={`task:${task.id}`}>
                  {task.wbs} {task.name}
                </option>
              ))}
            </optgroup>
          ) : null}
          {headings.length ? (
            <optgroup label={t("PersonDays.newUnder")}>
              {headings.map((task) => (
                <option key={task.id} value={`new:${task.id}`}>
                  + {task.wbs} {task.name}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
        {chosen ? null : <input className="ppd-new" aria-label={t("PersonDays.newName")} placeholder={t("PersonDays.newName")} value={name} onChange={(event) => setName(event.currentTarget.value)} />}
      </td>
      <td>
        {chosen ? (
          <span className="muted">{span(chosen.planStart, chosen.planFinish)}</span>
        ) : (
          <span className="ppd-dates">
            <input type="date" aria-label={t("Schedule.planStart")} value={start} onChange={(event) => setStart(event.currentTarget.value)} />
            <input type="date" aria-label={t("Schedule.planFinish")} value={finish} min={start} onChange={(event) => setFinish(event.currentTarget.value)} />
          </span>
        )}
      </td>
      <td className="num">
        <input
          className="ppd-input"
          inputMode="decimal"
          aria-label={t("PersonDays.planDays")}
          placeholder={chosen ? String(Number(chosen.planManDays) || 0) : "0"}
          value={days}
          onChange={(event) => setDays(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
            if (event.key === "Escape") onCancel();
          }}
        />
      </td>
      <td className="num muted">0</td>
      <td className="ppd-add-actions" colSpan={2} title={t("PersonDays.addHint")}>
        <button type="button" className="btn primary sm" disabled={!ready || busy} onClick={submit}>
          {t("PersonDays.addButton")}
        </button>
        <button type="button" className="btn ghost sm" aria-label={t("Cancel")} onClick={onCancel}>
          <Icon name="x" />
        </button>
      </td>
    </tr>
  );
}
