import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { taskUpdateSchema } from "@/types/schemas";
import { deleteTask, getTask, updateTask } from "@/services/task.service";

type Params = { id: string };

export const GET = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  return json({ task: await getTask(user.id, id) });
});

export const PATCH = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  const body = taskUpdateSchema.parse(await readJson(req));
  return json({ task: await updateTask(user.id, id, body) });
});

export const DELETE = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  await deleteTask(user.id, id);
  return json({ ok: true });
});

