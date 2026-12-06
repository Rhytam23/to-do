import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { addCheckpoint, checkpointSchema, listCheckpoints } from "@/services/checkpoint.service";

type Params = { id: string };

export const GET = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  return json({ checkpoints: await listCheckpoints(user.id, id) });
});

export const POST = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  const body = checkpointSchema.parse(await readJson(req));
  return json(await addCheckpoint(user.id, id, body), 201);
});
