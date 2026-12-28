/*
 * Server-side reminder delivery. Unlike the sync `Notifier` (open tab, toast), a delivery
 * channel reports whether a reminder actually reached the user. The cron endpoint marks a
 * reminder as sent only when `deliver` resolves to true.
 *
 */
import { ResendMailer, selectMailer } from "@/lib/mailer";

export interface DueReminder {
  taskId: string;
  userId: string;
  recipient?: string;
  title: string;
  dueAt: string | null;
  reminderAt: string;
}

export interface ReminderDeliveryChannel {
  readonly name: string;
  /** Resolve true only when the provider accepted the reminder for delivery. Never throw for a normal refusal. */
  deliver(reminder: DueReminder): Promise<boolean>;
}

export type ReminderChannelFactory = (env: Record<string, string | undefined>) => ReminderDeliveryChannel | null;

export const CHANNEL_FACTORIES: ReadonlyMap<string, ReminderChannelFactory> = new Map([
  ["email", (env) => {
    const provider = selectMailer(env);
    if (!(provider instanceof ResendMailer)) return null;
    return {
      name: "email",
      async deliver(reminder: DueReminder) {
        if (!reminder.recipient) return false;
        await provider.send({
          to: reminder.recipient, subject: "Task reminder",
          text: reminder.title,
          idempotencyKey: "task-" + reminder.taskId + "-" + Date.parse(reminder.reminderAt),
        });
        return true;
      },
    };
  }],
]);

/**
 * Picks the delivery channel named by REMINDER_CHANNEL. Returns null when the variable is unset,
 * names an unknown channel, or the provider's own settings are missing. Callers must then claim nothing.
 */
export function selectDeliveryChannel(
  env: Record<string, string | undefined>,
  factories: ReadonlyMap<string, ReminderChannelFactory> = CHANNEL_FACTORIES,
): ReminderDeliveryChannel | null {
  const name = env.REMINDER_CHANNEL?.trim();
  if (!name) return null;
  const factory = factories.get(name);
  return factory ? factory(env) : null;
}
