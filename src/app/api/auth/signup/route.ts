import { route, readJson, json } from "@/lib/api";
import { createSession } from "@/lib/session";
import { signupSchema } from "@/types/schemas";
import { signUp } from "@/services/auth.service";

export const POST = route(async (req) => {
  const body = signupSchema.parse(await readJson(req));
  const user = await signUp(body);
  await createSession(user.id);
  return json({ user }, 201);
});

