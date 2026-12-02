import { route, readJson, json } from "@/lib/api";
import { forgotPasswordSchema } from "@/types/schemas";
import { requestPasswordReset } from "@/services/auth.service";

export const POST = route(async (req) => {
  const body = forgotPasswordSchema.parse(await readJson(req));
  await requestPasswordReset(body.email);
  // Same answer whether or not the account exists.
  return json({
    message: "If an account exists for that email, we've sent a link to reset your password.",
  });
});

