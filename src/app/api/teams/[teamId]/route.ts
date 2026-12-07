import { route, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { getTeamDetail } from "@/services/team.service";

type Params = { teamId: string };

export const GET = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId } = await params;
  return json({ team: await getTeamDetail(user.id, teamId) });
});
