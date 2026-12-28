import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import type { ReminderDeliveryChannel } from "@/features/reminders/delivery";

const active = { deletedAt: null, archivedAt: null, completedAt: null, teamId: null, reminderSentAt: null };

/** One bounded, conditional lease for a browser or scheduled delivery batch. */
export async function claimDueReminders(userId: string | undefined, now = new Date(), limit = 25) {
  const lease = randomUUID();
  const where = {
    ...active, userId, reminderAt: { lte: now },
    OR: [{ reminderLeaseUntil: null }, { reminderLeaseUntil: { lte: now } }],
  };
  const candidates = await prisma.task.findMany({
    where, orderBy: [{ reminderAt: "asc" }, { id: "asc" }], take: limit, select: { id: true },
  });
  if (!candidates.length) return { lease, tasks: [] };
  const tasks = await prisma.task.updateManyAndReturn({
    where: { ...where, id: { in: candidates.map(({ id }) => id) } },
    data: { reminderLease: lease, reminderLeaseUntil: new Date(now.getTime() + 180_000) },
    select: { id: true, title: true, reminderAt: true, dueAt: true, userId: true },
  });
  return { lease, tasks };
}

export async function acknowledgeReminders(userId: string | undefined, lease: string, ids: string[], now = new Date()) {
  return prisma.task.updateMany({
    where: { ...active, userId, reminderLease: lease, id: { in: ids } },
    data: { reminderSentAt: now, reminderLease: null, reminderLeaseUntil: null },
  });
}

export async function deliverDueReminders(channel: ReminderDeliveryChannel, now: Date, limit = 50) {
  const { lease, tasks } = await claimDueReminders(undefined, now, limit);
  const recipients = channel.name === "email" && tasks.length
    ? await prisma.user.findMany({ where: { id: { in: tasks.map((t) => t.userId) } }, select: { id: true, email: true } })
    : [];
  const emails = new Map(recipients.map((r) => [r.id, r.email]));
  const accepted: string[] = [];
  for (const t of tasks) {
    try {
      const ok = await channel.deliver({
        taskId: t.id, userId: t.userId, recipient: emails.get(t.userId), title: t.title,
        dueAt: t.dueAt?.toISOString() ?? null, reminderAt: t.reminderAt!.toISOString(),
      });
      if (ok === true) accepted.push(t.id);
    } catch {
      console.error("[reminders] provider failed", t.id);
    }
  }
  const delivered = accepted.length ? (await acknowledgeReminders(undefined, lease, accepted, now)).count : 0;
  return { channel: channel.name, due: tasks.length, delivered, failed: tasks.length - delivered };
}
