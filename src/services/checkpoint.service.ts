import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { updateTask } from "@/services/task.service";
import type { Task } from "@/types/task";

/*
 * Task checkpoints: a timestamped log of progress updates with a note. Personal tasks only
 * (teamId null); team tasks belong to the teams service. Checkpoints are never deleted by
 * completing or reopening a task.
 */

export const checkpointSchema = z.object({
  progress: z
    .number({ error: "Progress is required." })
    .int("Progress must be a whole number.")
    .min(0, "Progress must be between 0 and 100.")
    .max(100, "Progress must be between 0 and 100."),
  note: z.string().trim().max(500, "Notes must be 500 characters or fewer.").default(""),
});

export type CheckpointInput = z.infer<typeof checkpointSchema>;

/** Checkpoint as returned by the API. createdAt is an ISO string. */
export interface CheckpointDto {
  id: string;
  progress: number;
  note: string;
  createdAt: string;
  author: { name: string | null; email: string };
}

const checkpointSelect = {
  id: true,
  progress: true,
  note: true,
  createdAt: true,
  author: { select: { name: true, email: true } },
} as const;

type CheckpointRow = {
  id: string;
  progress: number;
  note: string;
  createdAt: Date;
  author: { name: string | null; email: string };
};

function toDto(row: CheckpointRow): CheckpointDto {
  return {
    id: row.id,
    progress: row.progress,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    author: { name: row.author.name, email: row.author.email },
  };
}

/** Throws 404 unless the task exists, belongs to the user, is personal and is not deleted. */
async function assertOwnedPersonalTask(userId: string, taskId: string): Promise<void> {
  const task = await prisma.task.findFirst({
    where: { id: taskId, userId, teamId: null, deletedAt: null },
    select: { id: true },
  });
  if (!task) throw errors.notFound("Task");
}

/** Newest first. Ties (same timestamp) fall back to id so the order is stable. */
export async function listCheckpoints(userId: string, taskId: string): Promise<CheckpointDto[]> {
  await assertOwnedPersonalTask(userId, taskId);
  const rows = await prisma.taskCheckpoint.findMany({
    where: { taskId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: checkpointSelect,
    take: 500,
  });
  return rows.map(toDto);
}

/**
 * Sets the task's progress through updateTask (so completion rules apply: 100 completes the
 * task), then records the checkpoint with the signed-in user as author.
 */
export async function addCheckpoint(
  userId: string,
  taskId: string,
  input: CheckpointInput,
): Promise<{ task: Task; checkpoint: CheckpointDto }> {
  return prisma.$transaction(async (tx) => {
    // updateTask checks personal ownership inside this same transaction.
    const task = await updateTask(userId, taskId, { progress: input.progress }, tx);
    const row = await tx.taskCheckpoint.create({
      data: { taskId, authorId: userId, progress: input.progress, note: input.note },
      select: checkpointSelect,
    });
    return { task, checkpoint: toDto(row) };
  });
}
