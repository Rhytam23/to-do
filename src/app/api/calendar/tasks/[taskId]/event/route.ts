import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { taskEventSchema } from "@/types/calendar-schemas";
import { putTaskOnCalendar } from "@/services/calendar.service";

type Params = { taskId: string };

export const POST = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { taskId } = await params;
  const body = taskEventSchema.parse(await readJson(req));
  return json({ event: await putTaskOnCalendar(user.id, taskId, body) }, 201);
});
