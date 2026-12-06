import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { phaseCreateSchema } from "@/features/teams/schemas";
import { createPhase, listPhases } from "@/services/team.service";

type Params = { teamId: string };

export const GET = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId } = await params;
  return json({ phases: await listPhases(user.id, teamId) });
});

/** Lead only. */
export const POST = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId } = await params;
  const body = phaseCreateSchema.parse(await readJson(req));
  return json({ phase: await createPhase(user.id, teamId, body) }, 201);
});
