import { route, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { answerInvitation } from "@/services/team.service";

type Params = { id: string };

export const POST = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  return json(await answerInvitation(user, id, "accept"));
});
