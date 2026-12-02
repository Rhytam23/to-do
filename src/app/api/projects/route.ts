import { route, readJson, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { projectSchema } from "@/types/schemas";
import { createProject, listProjects } from "@/services/project.service";

export const GET = route(async () => {
  const user = await requireUser();
  return json({ projects: await listProjects(user.id) });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = projectSchema.parse(await readJson(req));
  const project = await createProject(user.id, body);
  return json({ project }, 201);
});

