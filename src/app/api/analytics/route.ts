import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { parseRange } from "@/types/calendar-schemas";
import { getAnalytics } from "@/services/analytics.service";

export const GET = route(async (req) => {
  const user = await requireUser();
  const range = parseRange(new URL(req.url).searchParams);
  return json(await getAnalytics(user.id, range));
});
