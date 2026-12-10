/*
 * Create baseline sits in the project page's Project actions menu (owner 2026-12-09), while its dialog belongs to the Plan
 * tab, which may not be open yet. The menu leaves the request here and opens the tab; the Plan takes it once that
 * project's plan has loaded.
 */
let pending: number | null = null;
const EVENT = "tomas:plan-baseline";

export function requestPlanBaseline(projectId: number) {
  pending = projectId;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

/** Takes the request for this project, if one is waiting; later calls get false. */
export function takePlanBaseline(projectId: number): boolean {
  if (pending !== projectId) return false;
  pending = null;
  return true;
}

export function onPlanBaselineRequest(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
