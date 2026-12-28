import { prisma } from "@/lib/prisma";
import type { Task } from "@/types/task";
import { taskInclude, toTask } from "./row";
import { PERSONAL } from "./access";

/**
 * Returns reminders that are due and not yet sent, and marks them as sent in one step
 * so the same reminder is never delivered twice.
 */
export async function claimDueReminders(userId: string, now: Date = new Date()): Promise<Task[]> {
  const rows = await prisma.task.findMany({
    where: {
      userId,
      ...PERSONAL,
      deletedAt: null,
      archivedAt: null,
      completedAt: null,
      reminderAt: { lte: now },
      reminderSentAt: null,
    },
    include: taskInclude,
    take: 25,
  });
  // Claim each reminder with a conditional write. Only the request that changes reminderSentAt
  // from null returns the reminder, so two tabs reading at the same moment cannot both show it.
  const claimed: typeof rows = [];
  for (const row of rows) {
    const result = await prisma.task.updateMany({
      where: { id: row.id, reminderSentAt: null },
      data: { reminderSentAt: now },
    });
    if (result.count === 1) claimed.push(row);
  }
  return claimed.map(toTask);
}
