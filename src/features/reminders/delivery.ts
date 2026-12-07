/*
 * Server-side reminder delivery. Unlike the sync `Notifier` (open tab, toast), a delivery
 * channel reports whether a reminder actually reached the user. The cron endpoint marks a
 * reminder as sent only when `deliver` resolves to true.
 *
 * No real channel exists yet. The console mailer (src/lib/mailer.ts) is deliberately NOT a
 * channel: it prints to the console and does not reach the user.
 *
 * To add Web Push or email later: write a factory, register it in CHANNEL_FACTORIES, and set
 * REMINDER_CHANNEL to its name plus the provider's own env vars.
 */

export interface DueReminder {
  taskId: string;
  userId: string;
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

/** Registered providers, keyed by the REMINDER_CHANNEL value. Empty until a real provider is added. */
export const CHANNEL_FACTORIES: ReadonlyMap<string, ReminderChannelFactory> = new Map();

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
