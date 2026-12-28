import { z } from "zod";
import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { listNeedsAttention } from "@/services/task.service";
import { parseClientTime } from "@/features/tasks/client-time";

export const GET = route(async (req) => {
  const user = await requireUser();
  const time = parseClientTime(new URL(req.url).searchParams);
  const page = z.coerce.number().int().min(1).max(1_000_000).parse(new URL(req.url).searchParams.get("page") ?? 1);
  return json({ ...await listNeedsAttention(user.id, time, 200, (page - 1) * 200), page });
});
