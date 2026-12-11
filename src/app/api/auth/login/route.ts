import { route, readJson, json } from "@/lib/api";
import { createSession } from "@/lib/session";
import { clientIp } from "@/lib/client-ip";
import { loginSchema } from "@/types/schemas";
import { login } from "@/services/auth.service";
import { AppError } from "@/lib/errors";
import { loginThrottleRules } from "@/features/rate-limit/login-throttle";
import { assertLoginNotThrottled, recordFailedLogin } from "@/services/login-throttle";

export const POST = route(async (req) => {
  const body = loginSchema.parse(await readJson(req));
  const rules = loginThrottleRules(body.email, clientIp(req));

  // Read-only check: blocked callers get a 429 without consuming an attempt.
  await assertLoginNotThrottled(rules);

  let user;
  try {
    user = await login(body);
  } catch (err) {
    // Only failed credentials count against the limits. A correct password never does.
    if (err instanceof AppError && err.code === "UNAUTHORIZED") {
      await recordFailedLogin(rules);
    }
    throw err;
  }

  await createSession(user.id);
  return json({ user });
});
