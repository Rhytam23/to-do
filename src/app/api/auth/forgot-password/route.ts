import { after } from "next/server";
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
  // The lookup and the email send run after the response is sent. Otherwise a known address
  // takes visibly longer to answer than an unknown one (the mail send), which reveals accounts.
  after(async () => {
    try {
      await requestPasswordReset(body.email);
    } catch (err) {
      console.error("[forgot-password] could not start a reset", err);
    }
  });
  // Same answer whether or not the account exists.
  return json({
    message: "If an account exists for that email, we've sent a link to reset your password.",
  });
});
