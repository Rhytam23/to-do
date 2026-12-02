import { route, readJson, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { reorderSchema } from "@/types/schemas";
import { reorderTasks } from "@/services/task.service";

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = reorderSchema.parse(await readJson(req));
  await reorderTasks(user.id, body.ids);
  return json({ ok: true });
});

