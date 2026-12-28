import { json, readJson, route } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { verificationSchema } from "@/features/teams/schemas";
import { verifyEmail } from "@/services/email-verification.service";

export const POST = route(async (req) => {
  const user = await requireUser();
  const { code } = verificationSchema.parse(await readJson(req));
  await verifyEmail(user, code);
  return json({ ok: true });
});
