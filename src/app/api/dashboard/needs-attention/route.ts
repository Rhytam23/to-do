import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { listNeedsAttention } from "@/services/task.service";
import { parseClientTime } from "@/features/tasks/client-time";

export const GET = route(async (req) => {
  const user = await requireUser();
  const time = parseClientTime(new URL(req.url).searchParams);
  return json(await listNeedsAttention(user.id, time, 200));
});
