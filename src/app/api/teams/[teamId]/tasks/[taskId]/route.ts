import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { teamTaskUpdateSchema } from "@/features/teams/schemas";
import { updateTeamTask } from "@/services/team-task.service";

type Params = { teamId: string; taskId: string };

/** Progress: assignee only (403 otherwise). Details and reassignment: Lead only (403 otherwise). */
export const PATCH = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId, taskId } = await params;
  const body = teamTaskUpdateSchema.parse(await readJson(req));
  return json({ task: await updateTeamTask(user.id, teamId, taskId, body) });
});
