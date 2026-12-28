import { z } from "zod";
import { route, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { getTeamSnapshot } from "@/services/team.service";

type Params = { teamId: string };

/** Members, tasks and roadmap for the team page. Polled about every 15 seconds. */
export const GET = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId } = await params;
  const paramsIn = new URL(req.url).searchParams;
  const page = z.coerce.number().int().min(1).max(1_000_000).parse(paramsIn.get("page") ?? 1);
  const known = z.string().length(64).optional().parse(paramsIn.get("version") ?? undefined);
  const snapshot = await getTeamSnapshot(user.id, teamId, known, page);
  return snapshot ? json(snapshot) : new Response(null, { status: 204 });
});
