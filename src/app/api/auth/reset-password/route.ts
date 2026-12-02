import { route, readJson, json } from "@/lib/api";
import { resetPasswordSchema } from "@/types/schemas";
import { resetPassword } from "@/services/auth.service";

export const POST = route(async (req) => {
  const body = resetPasswordSchema.parse(await readJson(req));
  await resetPassword(body.token, body.password);
  return json({ message: "Your password has been updated. Please log in." });
});

