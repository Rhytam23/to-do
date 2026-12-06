import { route, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { removeMember } from "@/services/team.service";

type Params = { teamId: string; userId: string };

/** Lead only. Removes a member from the team. The last Lead cannot be removed. */
export const DELETE = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId, userId } = await params;
  await removeMember(user.id, teamId, userId);
  return json({ ok: true });
});
