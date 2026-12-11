import { route, readJson, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { errors } from "@/lib/errors";
import { taskCreateSchema, taskQuerySchema } from "@/types/schemas";
import { createTask, listTasks } from "@/services/task.service";

export const GET = route(async (req) => {
  const user = await requireUser();
  const params = Object.fromEntries(new URL(req.url).searchParams.entries());
  const query = taskQuerySchema.parse(params);
  const { tasks, truncated } = await listTasks(user.id, query);
  return json({ tasks, truncated });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = taskCreateSchema.parse(await readJson(req));
  if (!body || typeof body !== "object") throw errors.badRequest("Invalid task.");
  const task = await createTask(user.id, body);
  return json({ task }, 201);
});

