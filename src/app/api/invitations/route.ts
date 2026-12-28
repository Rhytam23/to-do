import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { listMyInvitations } from "@/services/team.service";

/** Pending invitations for the signed-in user's email. */
export const GET = route(async () => {
  const user = await requireUser();
  const invitations = await listMyInvitations(user);
  return json({ invitations: invitations ?? [], verificationRequired: invitations === null });
});
