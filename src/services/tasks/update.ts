import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { nextOccurrence } from "@/features/recurrence/recurrence";
import { resolveCompletion } from "@/features/tasks/completion";
import { resolveStartAt } from "@/features/tasks/start";
import { checkFinishInstant } from "@/features/tasks/backdating";
import { dayWindow, duplicateMessage, localDay, normaliseTitle } from "@/features/tasks/same-day";
import type { Recurrence, Task } from "@/types/task";
import type { TaskUpdateInput } from "@/types/schemas";
import { normalizeTags, findOwnedTask, assertOwnedCategory, assertOwnedProject } from "./access";
import { getTask } from "./queries";

/**
 * A title can be completed once per local day (issue #145). Checks completed tasks with the same
 * title, and completed occurrences of recurring tasks, in the user's zone. Own task is skipped,
 * so a reopened task can be completed again.
 */
async function assertNoSameDayDuplicate(
  userId: string,
  existing: { id: string; title: string },
  completedAt: Date,
  zone: string,
  transaction?: Prisma.TransactionClient,
): Promise<void> {
  const db = transaction ?? prisma;
  const { start, end } = dayWindow(localDay(completedAt, zone), zone);
  const key = normaliseTitle(existing.title);
  const contains = { contains: key.split(" ")[0], mode: "insensitive" as const };
  const [tasks, occurrences] = await Promise.all([
    db.task.findMany({
      where: {
        userId, teamId: null, deletedAt: null, id: { not: existing.id },
        title: contains, completedAt: { gte: start, lt: end },
      },
      select: { title: true },
      take: 200,
    }),
    db.taskOccurrence.findMany({
      where: {
        completedAt: { gte: start, lt: end },
        task: { userId, teamId: null, deletedAt: null, title: contains },
      },
      select: { task: { select: { title: true } } },
      take: 200,
    }),
  ]);
  const titles = [...tasks.map((t) => t.title), ...occurrences.map((o) => o.task.title)];
  if (titles.some((t) => normaliseTitle(t) === key)) throw errors.conflict(duplicateMessage(existing.title));
}

function updatedDate(value: string | null | undefined, current: Date | null): Date | null {
  if (value === undefined) return current;
  return value === null ? null : new Date(value);
}

export async function updateTask(
  userId: string, id: string, input: TaskUpdateInput, transaction?: Prisma.TransactionClient,
): Promise<Task> {
  const existing = await findOwnedTask(userId, id, false, transaction);
  if (input.projectId !== undefined) await assertOwnedProject(userId, input.projectId);
  if (input.categoryId !== undefined) await assertOwnedCategory(userId, input.categoryId);

  const now = new Date();
  const data: Prisma.TaskUncheckedUpdateInput = {};
  // Completion uses the schedule after this PATCH. Only omitted fields keep their old values.
  const recurrence = input.recurrence === undefined ? existing.recurrence : input.recurrence;
  const dueAt = updatedDate(input.dueAt, existing.dueAt);
  const reminderAt = updatedDate(input.reminderAt, existing.reminderAt);
  const startAt = input.startAt === undefined ? existing.startAt : resolveStartAt(input.startAt, existing.createdAt);

  if (input.title !== undefined) data.title = input.title;
  if (input.notes !== undefined) data.notes = input.notes ?? "";
  if (input.projectId !== undefined) data.projectId = input.projectId;
  if (input.categoryId !== undefined) data.categoryId = input.categoryId;
  if (input.dueAt !== undefined) data.dueAt = dueAt;
  if (input.timeZone) data.timeZone = input.timeZone;
  if (input.dueHasTime !== undefined) data.dueHasTime = input.dueHasTime;
  if (input.startAt !== undefined) data.startAt = startAt;
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.recurrence !== undefined) data.recurrence = input.recurrence;
  if (input.reminderAt !== undefined) {
    data.reminderAt = reminderAt;
    if (existing.reminderAt?.getTime() !== data.reminderAt?.getTime()) {
      data.reminderSentAt = null;
      data.reminderLease = null;
      data.reminderLeaseUntil = null;
    }
  }
  if (input.archived !== undefined) data.archivedAt = input.archived ? now : null;

  // Progress and completion. Progress 100 completes; reopening caps progress at 99.
  const state = resolveCompletion(
    { progress: existing.progress, completedAt: existing.completedAt },
    { progress: input.progress, completed: input.completed },
    now,
  );

  // Back-entered finish date (issue #57). Only for a completed, non-recurring task.
  let finishAt: Date | null = null;
  if (input.completedAt !== undefined) {
    if (recurrence) {
      const message = "Recurring tasks can't be back-dated.";
      throw errors.validation(message, { completedAt: message });
    }
    if (state.progress !== 100) {
      const message = "Set the finish date only when the task is completed.";
      throw errors.validation(message, { completedAt: message });
    }
    finishAt = new Date(input.completedAt);
    const problem = checkFinishInstant(finishAt, startAt, now);
    if (problem) throw errors.validation(problem, { completedAt: problem });
  }

  // Recurring tasks roll forward to the next occurrence instead of completing.
  let rolledForward = false;
  if (state.completes && recurrence && dueAt) {
    const next = nextOccurrence(dueAt, recurrence as Recurrence, input.timeZone ?? existing.timeZone);
    data.occurrences = { create: { dueAt, completedAt: now } };
    const delta = next.getTime() - dueAt.getTime();
    data.dueAt = next;
    data.completedAt = null;
    data.progress = 0;
    data.reminderSentAt = null;
    data.reminderLease = null;
    data.reminderLeaseUntil = null;
    data.completionRecordedAt = null;
    data.completionBackdated = false;
    if (reminderAt) data.reminderAt = new Date(reminderAt.getTime() + delta);
    rolledForward = true;
  } else if (input.progress !== undefined || input.completed !== undefined || finishAt) {
    data.completedAt = finishAt ?? state.completedAt;
    data.progress = state.progress;
    // Storage: when the finish was entered, and whether the user typed in a past date.
    if (finishAt) {
      data.completionRecordedAt = now;
      data.completionBackdated = true;
    } else if (state.completedAt === null) {
      data.completionRecordedAt = null;
      data.completionBackdated = false;
    } else if (state.completes) {
      data.completionRecordedAt = now;
      data.completionBackdated = false;
    }
  }

  // A new completion (or a back-dated one) must be the first for this title on that local day.
  const completedAt = finishAt ?? (state.completes ? now : null);
  if (completedAt) {
    // Rows saved before time zones existed have none; UTC is the only honest fallback.
    await assertNoSameDayDuplicate(userId, existing, completedAt, input.timeZone ?? existing.timeZone ?? "UTC", transaction);
  }

  const write = async (tx: Prisma.TransactionClient) => {
    if (input.undoOccurrence && input.dueAt && existing.recurrence) {
      data.occurrences = { deleteMany: { dueAt: new Date(input.dueAt) } };
    }
    if (Object.keys(data).length > 0) {
      await tx.task.update({ where: { id, userId, updatedAt: input.undoOccurrence ? new Date(input.undoOccurrence) : existing.updatedAt }, data });
    }

    if (input.checklist !== undefined) {
      await tx.checklistItem.deleteMany({ where: { taskId: id } });
      if (input.checklist.length > 0) {
        await tx.checklistItem.createMany({
          data: input.checklist.map((item, i) => ({
            taskId: id, title: item.title, done: rolledForward ? false : item.done, position: i,
          })),
        });
      }
    } else if (rolledForward) {
      await tx.checklistItem.updateMany({ where: { taskId: id }, data: { done: false } });
    }

    if (input.tags !== undefined) {
      const names = normalizeTags(input.tags);
      await tx.taskTag.deleteMany({ where: { taskId: id } });
      for (const name of names) {
        const tag = await tx.tag.upsert({
          where: { userId_name: { userId, name } },
          create: { userId, name },
          update: {},
          select: { id: true },
        });
        await tx.taskTag.create({ data: { taskId: id, tagId: tag.id } });
      }
    }
  };

  if (transaction) await write(transaction);
  else await prisma.$transaction(write);
  return getTask(userId, id, transaction);
}
