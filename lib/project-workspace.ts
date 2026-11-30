type ProjectDelivery = { targetDelivery: string | null; planFinish: string | null };
export type ProjectListMode = "overview" | "list" | "cards" | "timeline";

export const projectDeliveryDay = (project: ProjectDelivery): string | null => project.targetDelivery || project.planFinish;

/** Calendar months in the selected window, with each project placed once at its delivery date. */
export function portfolioDeliveryMonths<T extends ProjectDelivery>(projects: readonly T[], year: number, length: 12 | 24) {
  const months = Array.from({ length }, (_, month) => {
    const date = new Date(Date.UTC(year, month, 1));
    return { date, id: date.toISOString().slice(0, 7), projects: [] as { project: T; day: string }[] };
  });
  const byMonth = new Map(months.map((month) => [month.id, month.projects]));
  for (const project of projects) {
    const day = projectDeliveryDay(project);
    if (day) byMonth.get(day.slice(0, 7))?.push({ project, day });
  }
  for (const month of months) month.projects.sort((a, b) => a.day.localeCompare(b.day));
  return months;
}
