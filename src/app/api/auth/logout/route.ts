import { route, json } from "@/lib/api";
import { destroyCurrentSession } from "@/lib/session";

export const POST = route(async () => {
  await destroyCurrentSession();
  return json({ ok: true });
});

