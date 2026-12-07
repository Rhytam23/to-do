import { route, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { getTeamSnapshot } from "@/services/team.service";

type Params = { teamId: string };

/** Members, tasks and roadmap for the team page. Polled about every 15 seconds. */
export const GET = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId } = await params;
  return json(await getTeamSnapshot(user.id, teamId));
});
