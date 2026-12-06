/*
 * Pure roadmap rules: phase statuses, their labels and the reorder check.
 */

export const PHASE_STATUSES = ["completed", "active", "upcoming"] as const;
export type PhaseStatus = (typeof PHASE_STATUSES)[number];

const LABELS: Record<PhaseStatus, string> = {
  completed: "Completed",
  active: "In progress",
  upcoming: "Upcoming",
};

export function phaseStatusLabel(status: string): string {
  return LABELS[status as PhaseStatus] ?? "Upcoming";
}

/** True when `ids` is exactly the same set as `existing`, with no duplicates and no extras. */
export function sameIdSet(ids: string[], existing: string[]): boolean {
  if (new Set(ids).size !== ids.length) return false;
  if (ids.length !== existing.length) return false;
  const known = new Set(existing);
  return ids.every((id) => known.has(id));
}
