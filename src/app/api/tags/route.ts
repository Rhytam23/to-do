import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { listTagCounts } from "@/services/project.service";

export const GET = route(async () => {
  const user = await requireUser();
  return json({ tags: await listTagCounts(user.id) });
});

