import { route, json, readJson } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { profileUpdateSchema } from "@/types/user";
import { getUserProfile, updateUserProfile } from "@/services/user.service";

export const GET = route(async () => {
  const current = await requireUser();
  return json({ user: await getUserProfile(current.id) });
});

/** Updates the signed-in user's name and preferences. Validation errors return 422 with field messages. */
export const PATCH = route(async (req) => {
  const current = await requireUser();
  const body = profileUpdateSchema.parse(await readJson(req));
  return json({ user: await updateUserProfile(current.id, body) });
});
