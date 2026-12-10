/*
 * Person-days on Projects > Plan (owner 2026-12-09, after the Card Schedule demo the team liked): a card per person with
 * each row's period, its planned days (the one figure typed here), the days used and how far through they are. Days used
 * come from the hours people confirmed on the row in My Work, 8 hours a day; nobody types them twice.
 */

export const HOURS_PER_PERSON_DAY = 8;

export type PersonDaysTask = {
  id: number;
  parentId: number | null;
  wbs: string;
  name: string;
  kind: "phase" | "task" | "detail";
  planStart: string | null;
  planFinish: string | null;
  planManDays: number;
  actualHours?: number;
  percentComplete: number;
  pics: { id: number; name: string; active?: boolean }[];
  picExternal?: string;
  laborSource?: string;
  laborSupplier?: string;
  peopleByDay?: number[];
  children?: PersonDaysTask[];
};

export type PersonDaysRow = {
  task: PersonDaysTask;
  plan: number;
  used: number;
  /** Days used past the plan; 0 when within it. */
  over: number;
  percent: number;
  /** How many of our people share the row; plan and used are the row's, not split. */
  sharedWith: number;
  late: boolean;
};
export type PersonDaysCard = { id: number; name: string; rows: PersonDaysRow[]; plan: number; used: number };
export type OutsourceRow = { task: PersonDaysTask; supplier: string; people: number; days: number; plan: number };

const round1 = (value: number) => Math.round(value * 10) / 10;

export function flatten(tasks: readonly PersonDaysTask[]): PersonDaysTask[] {
  const out: PersonDaysTask[] = [];
  const walk = (list: readonly PersonDaysTask[]) => {
    for (const task of list) {
      out.push(task);
      if (task.children?.length) walk(task.children);
    }
  };
  walk(tasks);
  return out;
}

export function personDaysRow(task: PersonDaysTask, today: string): Omit<PersonDaysRow, "sharedWith"> {
  const plan = round1(Number(task.planManDays) || 0);
  const used = round1((Number(task.actualHours) || 0) / HOURS_PER_PERSON_DAY);
  const percent = Math.round(Number(task.percentComplete) || 0);
  return {
    task,
    plan,
    used,
    over: plan > 0 && used > plan ? round1(used - plan) : 0,
    percent,
    late: percent < 100 && !!task.planFinish && task.planFinish.slice(0, 10) < today,
  };
}

/** One card per active person with rows, in the order people first appear in the plan; rows by start date. */
export function personDayCards(tasks: readonly PersonDaysTask[], today: string): PersonDaysCard[] {
  const cards = new Map<number, PersonDaysCard>();
  for (const task of flatten(tasks)) {
    if (task.kind === "phase" || task.laborSource === "Outsourced") continue;
    const people = task.pics.filter((pic) => pic.active !== false);
    for (const pic of people) {
      const card = cards.get(pic.id) ?? { id: pic.id, name: pic.name, rows: [], plan: 0, used: 0 };
      cards.set(pic.id, card);
      if (card.rows.some((row) => row.task.id === task.id)) continue;
      card.rows.push({ ...personDaysRow(task, today), sharedWith: people.length });
    }
  }
  for (const card of cards.values()) {
    card.rows.sort((a, b) => (a.task.planStart ?? "9999").localeCompare(b.task.planStart ?? "9999") || a.task.wbs.localeCompare(b.task.wbs, undefined, { numeric: true }));
    card.plan = round1(card.rows.reduce((sum, row) => sum + row.plan / row.sharedWith, 0));
    card.used = round1(card.rows.reduce((sum, row) => sum + row.used / row.sharedWith, 0));
  }
  return [...cards.values()];
}

/** Outsourced manpower rows (People table): people × days, against the plan's man-days. */
export function outsourceRows(tasks: readonly PersonDaysTask[]): OutsourceRow[] {
  return flatten(tasks)
    .filter((task) => task.kind !== "phase" && task.laborSource === "Outsourced")
    .map((task) => {
      const byDay = (task.peopleByDay ?? []).filter((count) => count > 0);
      return {
        task,
        supplier: task.laborSupplier || task.picExternal || "",
        people: byDay.length ? Math.max(...byDay) : 0,
        days: byDay.length,
        plan: round1(Number(task.planManDays) || 0),
      };
    });
}

/** The days typed in a plan cell: a number of days ≥ 0 with at most two decimals, or null when it is not one. */
export function parsePlanDays(text: string): number | null {
  const value = Number(text.trim().replace(",", "."));
  if (!text.trim() || !Number.isFinite(value) || value < 0 || value > 9999) return null;
  return Math.round(value * 100) / 100;
}
