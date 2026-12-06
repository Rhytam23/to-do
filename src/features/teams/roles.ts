/*
 * Pure team rules: roles, who may do what, and the last-Lead guard.
 * No database or React here, so every rule can be unit-tested.
 */

export const TEAM_ROLES = ["lead", "member"] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

export function toTeamRole(value: string): TeamRole {
  return value === "lead" ? "lead" : "member";
}

export function isLead(role: string): boolean {
  return role === "lead";
}

/**
 * Only the assignee may change a team task's progress (or completion).
 * A Lead is not special here: a Lead cannot change someone else's progress.
 */
export function canChangeProgress(actorUserId: string, assigneeId: string | null): boolean {
  return assigneeId !== null && actorUserId === assigneeId;
}

/** Title, notes, due date, priority and assignee are changed by the Lead only. */
export function canEditTaskDetails(role: string): boolean {
  return isLead(role);
}

export interface RemovalDecision {
  allowed: boolean;
  reason?: "not_lead" | "last_lead";
}

/**
 * A Lead can remove a Member, or another Lead, but never the last Lead.
 * `leadCount` is the number of Leads in the team before the removal.
 */
export function canRemoveMember(actorRole: string, targetRole: string, leadCount: number): RemovalDecision {
  if (!isLead(actorRole)) return { allowed: false, reason: "not_lead" };
  if (isLead(targetRole) && leadCount <= 1) return { allowed: false, reason: "last_lead" };
  return { allowed: true };
}
