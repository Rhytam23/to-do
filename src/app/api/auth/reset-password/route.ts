import { route, readJson, json } from "@/lib/api";
import { clientIp } from "@/lib/client-ip";
import { resetPasswordSchema } from "@/types/schemas";
import { resetPassword } from "@/services/auth.service";
import { enforceRateLimit } from "@/services/rate-limit.service";

const QUARTER_HOUR = 15 * 60_000;

export const POST = route(async (req) => {
  const body = resetPasswordSchema.parse(await readJson(req));
  await enforceRateLimit([{ key: `reset:ip:${clientIp(req)}`, limit: 20, windowMs: QUARTER_HOUR }]);
  await resetPassword(body.token, body.password);
  return json({ message: "Your password has been updated. Please log in." });
});
