import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { phaseUpdateSchema } from "@/features/teams/schemas";
import { deletePhase, updatePhase } from "@/services/team.service";

type Params = { teamId: string; phaseId: string };

/** Lead only. */
export const PATCH = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId, phaseId } = await params;
  const body = phaseUpdateSchema.parse(await readJson(req));
  return json({ phase: await updatePhase(user.id, teamId, phaseId, body) });
});

/** Lead only. */
export const DELETE = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId, phaseId } = await params;
  await deletePhase(user.id, teamId, phaseId);
  return json({ ok: true });
});
