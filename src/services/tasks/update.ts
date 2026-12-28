import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { nextOccurrence } from "@/features/recurrence/recurrence";
import { resolveCompletion } from "@/features/tasks/completion";
import { resolveStartAt } from "@/features/tasks/start";
import { checkFinishInstant } from "@/features/tasks/backdating";
import type { Task } from "@/types/task";
import type { TaskUpdateInput } from "@/types/schemas";
import { normalizeTags, findOwnedTask, assertOwnedCategory, assertOwnedProject } from "./access";
import { getTask } from "./queries";

export async function updateTask(userId: string, id: string, input: TaskUpdateInput): Promise<Task> {
  const existing = await findOwnedTask(userId, id);
  if (input.projectId !== undefined) await assertOwnedProject(userId, input.projectId);
  if (input.categoryId !== undefined) await assertOwnedCategory(userId, input.categoryId);

  const now = new Date();
  const data: Prisma.TaskUncheckedUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.notes !== undefined) data.notes = input.notes ?? "";
  if (input.projectId !== undefined) data.projectId = input.projectId;
  if (input.categoryId !== undefined) data.categoryId = input.categoryId;
  if (input.dueAt !== undefined) data.dueAt = input.dueAt ? new Date(input.dueAt) : null;
  if (input.dueHasTime !== undefined) data.dueHasTime = input.dueHasTime;
  if (input.startAt !== undefined) data.startAt = resolveStartAt(input.startAt, existing.createdAt);
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.recurrence !== undefined) data.recurrence = input.recurrence;
  if (input.reminderAt !== undefined) {
    data.reminderAt = input.reminderAt ? new Date(input.reminderAt) : null;
    data.reminderSentAt = null; // a new reminder time should fire again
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
    if (existing.recurrence) {
      const message = "Recurring tasks can't be back-dated.";
      throw errors.validation(message, { completedAt: message });
    }
    if (state.progress !== 100) {
      const message = "Set the finish date only when the task is completed.";
      throw errors.validation(message, { completedAt: message });
    }
    finishAt = new Date(input.completedAt);
    const problem = checkFinishInstant(finishAt, existing.startAt, now);
    if (problem) throw errors.validation(problem, { completedAt: problem });
  }

  // Recurring tasks roll forward to the next occurrence instead of completing.
  let rolledForward = false;
  if (state.completes && existing.recurrence && existing.dueAt) {
    const rule = existing.recurrence as Parameters<typeof nextOccurrence>[1];
    const next = nextOccurrence(existing.dueAt, rule);
    const delta = next.getTime() - existing.dueAt.getTime();
    data.dueAt = next;
    data.completedAt = null;
    data.progress = 0;
    data.reminderSentAt = null;
    data.completionRecordedAt = null;
    data.completionBackdated = false;
    if (existing.reminderAt) data.reminderAt = new Date(existing.reminderAt.getTime() + delta);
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

  await prisma.$transaction(async (tx) => {
    if (Object.keys(data).length > 0) {
      await tx.task.update({ where: { id }, data });
    }

    if (rolledForward) {
      await tx.checklistItem.updateMany({ where: { taskId: id }, data: { done: false } });
    }

    if (input.checklist !== undefined) {
      await tx.checklistItem.deleteMany({ where: { taskId: id } });
      if (input.checklist.length > 0) {
        await tx.checklistItem.createMany({
          data: input.checklist.map((item, i) => ({ taskId: id, title: item.title, done: item.done, position: i })),
        });
      }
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
  });

  return getTask(userId, id);
}
