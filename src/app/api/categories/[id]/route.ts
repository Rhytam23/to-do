import { route, readJson, json, type RouteContext } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { categoryUpdateSchema } from "@/types/category";
import { deleteCategory, updateCategory } from "@/services/category.service";

type Params = { id: string };

export const PATCH = route<Params>(async (req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  const body = categoryUpdateSchema.parse(await readJson(req));
  return json({ category: await updateCategory(user.id, id, body) });
});

export const DELETE = route<Params>(async (_req, { params }: RouteContext<Params>) => {
  const user = await requireUser();
  const { id } = await params;
  await deleteCategory(user.id, id);
  return json({ ok: true });
});
