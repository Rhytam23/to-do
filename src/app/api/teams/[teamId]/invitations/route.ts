import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { inviteSchema } from "@/features/teams/schemas";
import { inviteMember } from "@/services/team.service";

type Params = { teamId: string };

/** Lead only. Invites by email. Duplicates (members or pending invitations) return 409. */
export const POST = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId } = await params;
  const body = inviteSchema.parse(await readJson(req));
  return json({ invitation: await inviteMember(user, teamId, body) }, 201);
});
