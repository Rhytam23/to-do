import { route, json, readJson } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { acknowledgeReminders, claimDueReminders } from "@/services/reminder.service";
import { reminderAckSchema } from "@/types/schemas";

export const POST = route(async () => {
  const user = await requireUser();
  return json(await claimDueReminders(user.id));
});

export const PATCH = route(async (req) => {
  const user = await requireUser();
  const { lease, ids } = reminderAckSchema.parse(await readJson(req));
  return json(await acknowledgeReminders(user.id, lease, ids));
});
