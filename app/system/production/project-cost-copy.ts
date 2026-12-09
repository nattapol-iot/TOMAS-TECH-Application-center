/**
 * Copy for the budget chips and badges on the project list (CoreScreens.tsx); merged into DICTIONARY (i18n.ts).
 * The cost tab and the CEO summary are gone (owner 2026-12-09), and their words with them.
 */
export const PROJECT_COST_COPY: Record<string, { en: string; th: string; jp: string }> = Object.fromEntries(
  [
    ["Portfolio.budgetOpen", "Open this project", "เปิดโครงการนี้", "このプロジェクトを開く"],
    ["Cost.state.over", "Over budget", "เกินงบ", "予算超過"],
    ["Cost.state.near", "Near budget", "ใกล้เต็มงบ", "予算間近"],
  ].map(([key, en, th, jp]) => [key, { en, th, jp }]),
);
