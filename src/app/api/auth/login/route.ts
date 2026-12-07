import { route, readJson, json } from "@/lib/api";
import { createSession } from "@/lib/session";
import { clientIp } from "@/lib/client-ip";
import { loginSchema } from "@/types/schemas";
import { login } from "@/services/auth.service";
import { enforceRateLimit } from "@/services/rate-limit.service";

const MINUTE = 60_000;

export const POST = route(async (req) => {
  const body = loginSchema.parse(await readJson(req));
  // Counted before the password check, so guesses are limited whether or not the account exists.
  await enforceRateLimit([
    { key: `login:email:${body.email}`, limit: 5, windowMs: 15 * MINUTE },
    { key: `login:ip:${clientIp(req)}`, limit: 30, windowMs: 15 * MINUTE },
  ]);
  const user = await login(body);
  await createSession(user.id);
  return json({ user });
});
