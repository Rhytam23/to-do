import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { eventUpdateSchema } from "@/types/calendar-schemas";
import { deleteEvent, updateEvent } from "@/services/calendar.service";

type Params = { id: string };

export const PATCH = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  const body = eventUpdateSchema.parse(await readJson(req));
  return json({ event: await updateEvent(user.id, id, body) });
});

export const DELETE = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  await deleteEvent(user.id, id);
  return json({ ok: true });
});
