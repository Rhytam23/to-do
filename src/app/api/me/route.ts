import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/session";

export const GET = route(async () => {
  const user = await requireUser();
  return json({ user });
});

