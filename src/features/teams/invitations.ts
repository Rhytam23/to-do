/*
 * Pure invitation rules: email normalisation, duplicate detection and who may answer.
 * Invitations are stored with a lower-cased email, so every comparison goes through here.
 */

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function emailsMatch(a: string, b: string): boolean {
  return normalizeEmail(a) === normalizeEmail(b);
}

export interface InvitationConflict {
  code: "ALREADY_MEMBER" | "ALREADY_PENDING";
  message: string;
}

/** Returns the conflict to report when a new invitation would be a duplicate, or null when it may be sent. */
export function findInvitationConflict(state: { isMember: boolean; hasPending: boolean }): InvitationConflict | null {
  if (state.isMember) {
    return { code: "ALREADY_MEMBER", message: "That person is already a member of this team." };
  }
  if (state.hasPending) {
    return { code: "ALREADY_PENDING", message: "An invitation to this email is already waiting for a response." };
  }
  return null;
}

export type AnswerDecision = { allowed: true } | { allowed: false; reason: "wrong_email" | "not_pending" };

/** Only the invited email may answer, and only while the invitation is still pending. */
export function canAnswerInvitation(
  invitation: { email: string; status: string },
  accountEmail: string,
): AnswerDecision {
  if (!emailsMatch(invitation.email, accountEmail)) return { allowed: false, reason: "wrong_email" };
  if (invitation.status !== "pending") return { allowed: false, reason: "not_pending" };
  return { allowed: true };
}
