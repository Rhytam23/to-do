import { route, readJson, json } from "@/lib/api";
import { clientIp } from "@/lib/client-ip";
import { forgotPasswordSchema } from "@/types/schemas";
import { requestPasswordReset } from "@/services/auth.service";
import { enforceRateLimit } from "@/services/rate-limit.service";

const HOUR = 60 * 60_000;

export const POST = route(async (req) => {
  const body = forgotPasswordSchema.parse(await readJson(req));
  // Each request sends an email, so limit both the mailbox and the address.
  await enforceRateLimit([
    { key: `forgot:email:${body.email}`, limit: 3, windowMs: HOUR },
    { key: `forgot:ip:${clientIp(req)}`, limit: 10, windowMs: HOUR },
  ]);
  await requestPasswordReset(body.email);
  // Same answer whether or not the account exists.
  return json({
    message: "If an account exists for that email, we've sent a link to reset your password.",
  });
});
