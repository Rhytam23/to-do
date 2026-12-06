import { route, readJson, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { eventCreateSchema } from "@/types/calendar-schemas";
import { createEvent } from "@/services/calendar.service";

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = eventCreateSchema.parse(await readJson(req));
  return json({ event: await createEvent(user.id, body) }, 201);
});
