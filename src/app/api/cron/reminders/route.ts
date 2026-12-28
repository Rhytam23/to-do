import { route, json } from "@/lib/api";
import { selectDeliveryChannel } from "@/features/reminders/delivery";
import { isCronRequestAuthorized } from "@/features/reminders/cron-auth";
import { deliverDueReminders } from "@/services/reminder.service";

/*
 * Server cron for reminders, so they can fire when no tab is open. Protected by
 * `Authorization: Bearer ${CRON_SECRET}`. Refuses everything (503) when CRON_SECRET is unset.
 * Without a configured delivery channel it returns 503 and claims nothing, so the open-tab
 * flow keeps working.
 */
export const POST = route(async (req) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return json({ error: { code: "CRON_DISABLED", message: "Reminder cron is disabled: CRON_SECRET is not set." } }, 503);
  }
  if (!isCronRequestAuthorized(req.headers.get("authorization"), secret)) {
    return json({ error: { code: "UNAUTHORIZED", message: "Invalid cron credentials." } }, 401);
  }

  const channel = selectDeliveryChannel(process.env);
  if (!channel) {
    return json(
      {
        error: {
          code: "NO_DELIVERY_CHANNEL",
          message: "No reminder delivery provider is configured. Nothing was sent or claimed.",
        },
      },
      503,
    );
  }

  const report = await deliverDueReminders(channel, new Date());
  return json({ ok: true, ...report });
});

export const GET = POST;
