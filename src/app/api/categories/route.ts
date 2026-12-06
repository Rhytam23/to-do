import { route, readJson, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { categoryCreateSchema } from "@/types/category";
import { createCategory, listCategories } from "@/services/category.service";

export const GET = route(async () => {
  const user = await requireUser();
  return json({ categories: await listCategories(user.id) });
});

export const POST = route(async (req) => {
  const user = await requireUser();
  const body = categoryCreateSchema.parse(await readJson(req));
  return json({ category: await createCategory(user.id, body) }, 201);
});
