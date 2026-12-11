import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { teamTaskCreateSchema } from "@/features/teams/schemas";
import { createTeamTask, listTeamTasks } from "@/services/team-task.service";

type Params = { teamId: string };

export const GET = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId } = await params;
  const { tasks, truncated } = await listTeamTasks(user.id, teamId);
  return json({ tasks, truncated });
});

export const POST = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { teamId } = await params;
  const body = teamTaskCreateSchema.parse(await readJson(req));
  return json({ task: await createTeamTask(user.id, teamId, body) }, 201);
});
