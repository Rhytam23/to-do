import { prisma } from "@/lib/prisma";
import type { DueReminder, ReminderDeliveryChannel } from "@/features/reminders/delivery";

/*
 * Server-side reminders for the cron endpoint. Unlike claimDueReminders (open tab, which
 * claims first), this reads without claiming and marks a reminder sent only after delivery.
 * Team tasks are excluded: they belong to the teams service.
 */

/** Due, unsent reminders across all users. Read only: nothing is changed here. */
export async function findDueReminders(now: Date, limit = 50): Promise<DueReminder[]> {
  const rows = await prisma.task.findMany({
    where: {
      deletedAt: null,
      archivedAt: null,
      completedAt: null,
      teamId: null,
      reminderAt: { lte: now },
      reminderSentAt: null,
    },
    select: { id: true, userId: true, title: true, dueAt: true, reminderAt: true },
    orderBy: { reminderAt: "asc" },
    take: limit,
  });
  return rows.map((r) => ({
    taskId: r.id,
    userId: r.userId,
    title: r.title,
    dueAt: r.dueAt?.toISOString() ?? null,
    reminderAt: (r.reminderAt ?? now).toISOString(),
  }));
}

/** Marks one reminder as sent. Only touches it if it is still unsent, so a concurrent claim is not overwritten. */
export async function markReminderSent(taskId: string, sentAt: Date): Promise<boolean> {
  const result = await prisma.task.updateMany({
    where: { id: taskId, reminderSentAt: null },
    data: { reminderSentAt: sentAt },
  });
  return result.count > 0;
}

export interface DeliveryReport {
  channel: string;
  due: number;
  delivered: number;
  failed: number;
}

/**
 * Hands each due reminder to the channel. A reminder is marked sent only when the channel
 * reports success. A failed or thrown delivery leaves it unsent, so the next run retries it.
 */
export async function deliverDueReminders(
  channel: ReminderDeliveryChannel,
  now: Date,
  limit = 50,
): Promise<DeliveryReport> {
  const due = await findDueReminders(now, limit);
  let delivered = 0;
  let failed = 0;

  for (const reminder of due) {
    let ok = false;
    try {
      ok = (await channel.deliver(reminder)) === true;
    } catch (err) {
      console.error("[reminders] delivery failed", { taskId: reminder.taskId, channel: channel.name }, err);
    }
    if (!ok) {
      failed += 1;
      continue;
    }
    await markReminderSent(reminder.taskId, now);
    delivered += 1;
  }

  return { channel: channel.name, due: due.length, delivered, failed };
}
