import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { phaseReorderSchema } from "@/features/teams/schemas";
import { reorderPhases } from "@/services/team.service";

type Params = { teamId: string };

/** Lead only. `ids` must list every phase of the team exactly once, in the new order. */
export const POST = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId } = await params;
  const body = phaseReorderSchema.parse(await readJson(req));
  await reorderPhases(user.id, teamId, body.ids);
  return json({ ok: true });
});
