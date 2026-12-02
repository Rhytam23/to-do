
import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { projectSchema } from "@/types/schemas";
import { deleteProject, updateProject } from "@/services/project.service";

type Params = { id: string };

export const PATCH = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  const body = projectSchema.partial().refine((v) => Object.keys(v).length > 0, "Nothing to update.").parse(
    await readJson(req),
  );
  return json({ project: await updateProject(user.id, id, body) });
});

export const DELETE = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  await deleteProject(user.id, id);
  return json({ ok: true });
});



