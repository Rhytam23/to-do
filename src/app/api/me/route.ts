import { route, json, readJson } from "@/lib/api";
import { destroyCurrentSession, requireUser } from "@/lib/session";
import { profileUpdateSchema } from "@/types/user";
import { deleteAccountSchema } from "@/types/schemas";
import { getUserProfile, updateUserProfile } from "@/services/user.service";
import { deleteAccount } from "@/services/account.service";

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

/**
 * Permanently deletes the signed-in user's account. Requires the current password.
 * On success the session cookie is cleared.
 */
export const DELETE = route(async (req) => {
  const current = await requireUser();
  const body = deleteAccountSchema.parse(await readJson(req));
  await deleteAccount(current.id, body.password);
  await destroyCurrentSession();
  return json({ ok: true });
});
