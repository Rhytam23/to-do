import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import { taskInclude, toTask } from "@/services/task.service";
import { requireMembership, forbidden } from "@/services/team.service";
import { canChangeProgress, canEditTaskDetails } from "@/features/teams/roles";
import { resolveCompletion } from "@/features/tasks/completion";
import { truncateList } from "@/features/tasks/truncate";
import type { TeamTaskCreateInput, TeamTaskUpdateInput } from "@/features/teams/schemas";
import type { Task } from "@/types/task";

/*
 * Team task service. Team tasks are read and written only here. Every function checks
 * membership on the server first, and every task query is scoped by teamId, so a task
 * from another team can never be reached by id alone.
 */

const DETAIL_KEYS = ["title", "notes", "dueAt", "dueHasTime", "priority", "assigneeId"] as const;

/** The assignee must be a current member of the team. */
async function assertCurrentMember(teamId: string, assigneeId: string): Promise<void> {
  const member = await prisma.teamMembership.findUnique({
    where: { teamId_userId: { teamId, userId: assigneeId } },
    select: { id: true },
  });
  if (!member) {
    throw errors.validation("Choose a current team member.", {
      assigneeId: "This person is not a member of the team.",
    });
  }
}

async function loadTeamTask(teamId: string, taskId: string): Promise<Task> {
  const row = await prisma.task.findFirst({
    where: { id: taskId, teamId, deletedAt: null },
    include: taskInclude,
  });
  if (!row) throw errors.notFound("Task");
  return toTask(row);
}

export interface ListTeamTasksResult {
  tasks: Task[];
  truncated: boolean;
}

/** Team tasks, visible to every member. */
export async function listTeamTasks(userId: string, teamId: string): Promise<ListTeamTasksResult> {
  await requireMembership(userId, teamId);
  const rows = await prisma.task.findMany({
    where: { teamId, deletedAt: null },
    include: taskInclude,
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    take: 1001,
  });
  const { items, truncated } = truncateList(rows, 1000);
  return { tasks: items.map(toTask), truncated };
}

/** Any member can create a team task. The creator is stored as Task.userId; the assignee is separate. */
export async function createTeamTask(userId: string, teamId: string, input: TeamTaskCreateInput): Promise<Task> {
  await requireMembership(userId, teamId);
  await assertCurrentMember(teamId, input.assigneeId);

  const agg = await prisma.task.aggregate({
    where: { teamId, deletedAt: null },
    _max: { position: true },
  });

  const created = await prisma.task.create({
    data: {
      userId,
      teamId,
      assigneeId: input.assigneeId,
      title: input.title,
      notes: input.notes ?? "",
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      timeZone: input.timeZone,
      dueHasTime: input.dueHasTime ?? false,
      priority: input.priority ?? "medium",
      position: (agg._max.position ?? -1) + 1,
    },
    select: { id: true },
  });
  return loadTeamTask(teamId, created.id);
}

/**
 * Progress and completion belong to the assignee. Title, notes, due date, priority and
 * reassignment belong to the Lead. The progress check uses the assignee stored before this
 * update, so a Lead cannot reassign a task to themselves and complete it in one request.
 * Team tasks do not roll forward when recurring: there is no recurrence field here.
 */
export async function updateTeamTask(
  userId: string,
  teamId: string,
  taskId: string,
  input: TeamTaskUpdateInput,
): Promise<Task> {
  const access = await requireMembership(userId, teamId);

  const existing = await prisma.task.findFirst({
    where: { id: taskId, teamId, deletedAt: null },
    select: { id: true, assigneeId: true, progress: true, completedAt: true },
  });
  if (!existing) throw errors.notFound("Task");

  const touchesProgress = input.progress !== undefined || input.completed !== undefined;
  const touchesDetails = DETAIL_KEYS.some((key) => input[key] !== undefined);

  if (touchesProgress && !canChangeProgress(userId, existing.assigneeId)) {
    throw forbidden("Only the assignee can change this task's progress.");
  }
  if (touchesDetails && !canEditTaskDetails(access.role)) {
    throw forbidden("Only a Lead can edit these details or reassign the task.");
  }
  if (input.assigneeId !== undefined) await assertCurrentMember(teamId, input.assigneeId);

  const data: Prisma.TaskUncheckedUpdateManyInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.notes !== undefined) data.notes = input.notes ?? "";
  if (input.dueAt !== undefined) data.dueAt = input.dueAt ? new Date(input.dueAt) : null;
  if (input.dueHasTime !== undefined) data.dueHasTime = input.dueHasTime;
  if (input.priority !== undefined) data.priority = input.priority;
  if (input.assigneeId !== undefined) data.assigneeId = input.assigneeId;

  if (touchesProgress) {
    const state = resolveCompletion(
      { progress: existing.progress, completedAt: existing.completedAt },
      { progress: input.progress, completed: input.completed },
      new Date(),
    );
    data.progress = state.progress;
    data.completedAt = state.completedAt;
  }

  if (Object.keys(data).length > 0) {
    // Conditional on the assignee we checked, so a reassignment that lands in between is not overwritten.
    const result = await prisma.task.updateMany({
      where: { id: taskId, teamId, deletedAt: null, assigneeId: existing.assigneeId },
      data,
    });
    if (result.count !== 1) throw errors.conflict("This task changed while you were editing. Reload and try again.");
  }

  return loadTeamTask(teamId, taskId);
}
