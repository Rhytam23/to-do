import { route, readJson, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { targetsSchema } from "@/types/analytics-schemas";
import { updateTargets } from "@/services/analytics.service";

export const PATCH = route(async (req) => {
  const user = await requireUser();
  const body = targetsSchema.parse(await readJson(req));
  return json(await updateTargets(user.id, body));
});
