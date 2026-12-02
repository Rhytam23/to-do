import { route, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { restoreTask } from "@/services/task.service";

export const POST = route<{ id: string }>(async (_req, { params }: RouteContext<{ id: string }>) => {
  const user = await requireUser();
  const { id } = await params;
  return json({ task: await restoreTask(user.id, id) });
});

