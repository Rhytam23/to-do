import { route, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { importEventAsTask } from "@/services/calendar.service";

type Params = { id: string };

export const POST = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  return json(await importEventAsTask(user.id, id), 201);
});
