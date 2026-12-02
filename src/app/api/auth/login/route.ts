import { route, readJson, json } from "@/lib/api";
import { createSession } from "@/lib/session";
import { loginSchema } from "@/types/schemas";
import { login } from "@/services/auth.service";

export const POST = route(async (req) => {
  const body = loginSchema.parse(await readJson(req));
  const user = await login(body);
  await createSession(user.id);
  return json({ user });
});

