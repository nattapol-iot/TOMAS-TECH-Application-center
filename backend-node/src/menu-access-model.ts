import { normalizedTeam } from "./team-scope.js";

export type MenuAudience = { teams: string[]; levels: string[] };
export type MenuAccessRule = MenuAudience & { view: string; rowVersion: string };
export type MenuAccessSettings = MenuAudience & { rules: MenuAccessRule[] };

/** Home is the fallback. Access Admins must always be able to get back to the editor. */
export const isConfigurableMenu = (view: string): boolean => view !== "dashboard" && view !== "user-accounts";

// Old links and child workspaces follow the sidebar menu they belong to.
const MENU_OWNERS = new Map([
  ["crm-pipeline", "crm-opportunities"],
  ["crm-contacts", "crm-customers"],
  ["sales-intake", "inquiries"],
  ["project-timeline", "projects"],
  ["command-center", "monitor"],
  ["fleet", "monitor"],
  ["site-monitor", "monitor"],
  ["boms", "purchase"],
  ["master", "customers"],
]);

export function menuAccessAllows(view: string, restricted: readonly string[] | undefined): boolean {
  const menu = MENU_OWNERS.get(view) ?? view;
  return !isConfigurableMenu(menu) || !restricted?.includes(menu);
}

export function menuAudienceMatches(rule: MenuAudience, team: string | null, level: string | null): boolean {
  const matches = (allowed: readonly string[], actual: string | null) => {
    const value = normalizedTeam(actual);
    return allowed.length === 0 || (value !== "" && allowed.some((entry) => normalizedTeam(entry) === value));
  };
  return matches(rule.teams, team) && matches(rule.levels, level);
}
