import { route, json } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { claimDueReminders } from "@/services/task.service";

/**
 * POST (not GET) because claiming a reminder changes state. Returns reminders that just came due.
 * A notifier (features/reminders) decides how to show them: in-app toast now, push or email later.
 */
export const POST = route(async () => {
  const user = await requireUser();
  const tasks = await claimDueReminders(user.id);
  return json({ tasks });
});

