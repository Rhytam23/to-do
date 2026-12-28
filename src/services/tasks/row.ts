import { Prisma } from "@prisma/client";
import { completionLabel } from "@/features/tasks/completion";
import type { Task } from "@/types/task";

export const taskInclude = {
  category: { select: { id: true, name: true, color: true } },
  tags: { include: { tag: { select: { name: true } } } },
  checklist: { orderBy: { position: "asc" as const } },
  subtasks: {
    where: { deletedAt: null },
    orderBy: { position: "asc" as const },
    select: { id: true, title: true, completedAt: true },
  },
} satisfies Prisma.TaskInclude;

export type TaskRow = Prisma.TaskGetPayload<{ include: typeof taskInclude }>;

export function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    projectId: row.projectId,
    parentId: row.parentId,
    title: row.title,
    notes: row.notes,
    dueAt: row.dueAt?.toISOString() ?? null,
    dueHasTime: row.dueHasTime,
    timeZone: row.timeZone,
    startAt: row.startAt?.toISOString() ?? null,
    priority: row.priority as Task["priority"],
    completed: row.completedAt !== null,
    completedAt: row.completedAt?.toISOString() ?? null,
    completionLabel: completionLabel(row.completedAt, row.dueAt, row.dueHasTime, row.timeZone),
    progress: row.progress,
    archived: row.archivedAt !== null,
    category: row.category ? { id: row.category.id, name: row.category.name, color: row.category.color } : null,
    teamId: row.teamId,
    assigneeId: row.assigneeId,
    position: row.position,
    recurrence: (row.recurrence as Task["recurrence"]) ?? null,
    reminderAt: row.reminderAt?.toISOString() ?? null,
    tags: row.tags.map((t) => t.tag.name).sort(),
    checklist: row.checklist.map((c) => ({ id: c.id, title: c.title, done: c.done })),
    subtasks: row.subtasks.map((s) => ({ id: s.id, title: s.title, completed: s.completedAt !== null })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
