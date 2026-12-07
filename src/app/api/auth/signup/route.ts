import { route, readJson, json } from "@/lib/api";
import { createSession } from "@/lib/session";
import { clientIp } from "@/lib/client-ip";
import { signupSchema } from "@/types/schemas";
import { signUp } from "@/services/auth.service";
import { enforceRateLimit } from "@/services/rate-limit.service";

const HOUR = 60 * 60_000;

export const POST = route(async (req) => {
  const body = signupSchema.parse(await readJson(req));
  await enforceRateLimit([{ key: `signup:ip:${clientIp(req)}`, limit: 10, windowMs: HOUR }]);
  const user = await signUp(body);
  await createSession(user.id);
  return json({ user }, 201);
});
