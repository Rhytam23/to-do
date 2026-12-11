import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { errors } from "@/lib/errors";
import type { CalendarEvent, CalendarResponse, CalendarTask } from "@/types/calendar";
import type { EventCreateInput, EventUpdateInput, TaskEventInput } from "@/types/calendar-schemas";
import { MAX_ROWS } from "@/types/calendar-schemas";

/*
 * Calendar service. Every query is scoped by userId. Tasks on the calendar are personal
 * (teamId null), top-level (parentId null), not archived and not deleted.
 */

const eventSelect = {
  id: true,
  title: true,
  startsAt: true,
  endsAt: true,
  allDay: true,
  taskId: true,
  createdAt: true,
} satisfies Prisma.CalendarEventSelect;

const taskSelect = {
  id: true,
  title: true,
  dueAt: true,
  dueHasTime: true,
  completedAt: true,
} satisfies Prisma.TaskSelect;

type EventRow = Prisma.CalendarEventGetPayload<{ select: typeof eventSelect }>;
type TaskRow = Prisma.TaskGetPayload<{ select: typeof taskSelect }>;

export function toEvent(row: EventRow): CalendarEvent {
  return {
    id: row.id,
    title: row.title,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt?.toISOString() ?? null,
    allDay: row.allDay,
    taskId: row.taskId,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toCalendarTask(row: TaskRow): CalendarTask {
  return {
    id: row.id,
    title: row.title,
    dueAt: row.dueAt?.toISOString() ?? null,
    dueHasTime: row.dueHasTime,
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}

/** Rejects a result that hit the row cap, so the client never sees a silently partial calendar. */
function assertUnderCap<T>(rows: T[]): T[] {
  if (rows.length > MAX_ROWS) {
    throw errors.validation("Too many items in this range. Choose a shorter range.");
  }
  return rows;
}

const personalTaskWhere = {
  teamId: null,
  deletedAt: null,
  archivedAt: null,
  parentId: null,
} satisfies Prisma.TaskWhereInput;

/** Events that overlap [from, to), and tasks due inside it. */
export async function listCalendar(userId: string, range: { from: Date; to: Date }): Promise<CalendarResponse> {
  const { from, to } = range;
  const [events, tasks] = await Promise.all([
    prisma.calendarEvent.findMany({
      where: {
        userId,
        startsAt: { lt: to },
        OR: [{ endsAt: { gt: from } }, { endsAt: null, startsAt: { gte: from } }],
      },
      orderBy: [{ startsAt: "asc" }, { id: "asc" }],
      select: eventSelect,
      take: MAX_ROWS + 1,
    }),
    prisma.task.findMany({
      where: { userId, ...personalTaskWhere, dueAt: { gte: from, lt: to } },
      orderBy: [{ dueAt: "asc" }, { position: "asc" }],
      select: taskSelect,
      take: MAX_ROWS + 1,
    }),
  ]);
  return {
    events: assertUnderCap(events).map(toEvent),
    tasks: assertUnderCap(tasks).map(toCalendarTask),
  };
}

/** A task the caller may link: owned, personal and not deleted. */
async function assertLinkableTask(userId: string, taskId: string, field: string) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, userId, teamId: null, deletedAt: null },
    select: { id: true, title: true },
  });
  if (!task) throw errors.validation("Choose one of your own tasks.", { [field]: "Task was not found." });
  return task;
}

async function findOwnedEvent(userId: string, id: string) {
  const row = await prisma.calendarEvent.findFirst({ where: { id, userId }, select: eventSelect });
  if (!row) throw errors.notFound("Event");
  return row;
}

/**
 * The end must be strictly after the start. Checked here as well as in the request schemas, so
 * every write path enforces it, including callers that do not go through HTTP validation.
 */
export function assertEndAfterStart(startsAt: Date, endsAt: Date | null): void {
  if (endsAt && endsAt.getTime() <= startsAt.getTime()) {
    throw errors.validation("End must be after the start.", { endsAt: "End must be after the start." });
  }
}

export async function createEvent(userId: string, input: EventCreateInput): Promise<CalendarEvent> {
  assertEndAfterStart(new Date(input.startsAt), input.endsAt ? new Date(input.endsAt) : null);
  if (input.taskId) await assertLinkableTask(userId, input.taskId, "taskId");
  const row = await prisma.calendarEvent.create({
    data: {
      userId,
      title: input.title,
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      allDay: input.allDay ?? false,
      taskId: input.taskId ?? null,
    },
    select: eventSelect,
  });
  return toEvent(row);
}

export async function updateEvent(userId: string, id: string, input: EventUpdateInput): Promise<CalendarEvent> {
  const existing = await findOwnedEvent(userId, id);

  // Check the end against the merged result, so changing only the start (or only the end) is still validated.
  const startsAt = input.startsAt !== undefined ? new Date(input.startsAt) : existing.startsAt;
  const endsAt = input.endsAt !== undefined ? (input.endsAt ? new Date(input.endsAt) : null) : existing.endsAt;
  assertEndAfterStart(startsAt, endsAt);
  if (input.taskId) await assertLinkableTask(userId, input.taskId, "taskId");

  const data: Prisma.CalendarEventUncheckedUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.startsAt !== undefined) data.startsAt = startsAt;
  if (input.endsAt !== undefined) data.endsAt = endsAt;
  if (input.allDay !== undefined) data.allDay = input.allDay;
  if (input.taskId !== undefined) data.taskId = input.taskId;

  const row = await prisma.calendarEvent.update({ where: { id }, data, select: eventSelect });
  return toEvent(row);
}

export async function deleteEvent(userId: string, id: string): Promise<void> {
  await findOwnedEvent(userId, id);
  await prisma.calendarEvent.deleteMany({ where: { id, userId } });
}

/**
 * Creates a personal task from an event (title from the event, due at its start) and links
 * the event to it. The link is set with a conditional update inside the transaction, so two
 * requests cannot both import the same event.
 */
export async function importEventAsTask(userId: string, id: string): Promise<{ task: CalendarTask; event: CalendarEvent }> {
  const event = await findOwnedEvent(userId, id);
  if (event.taskId) throw errors.conflict("This event is already linked to a task.");

  return prisma.$transaction(async (tx) => {
    const agg = await tx.task.aggregate({
      where: { userId, parentId: null, deletedAt: null, teamId: null },
      _max: { position: true },
    });
    const task = await tx.task.create({
      data: {
        userId,
        title: event.title,
        dueAt: event.startsAt,
        dueHasTime: !event.allDay,
        position: (agg._max.position ?? -1) + 1,
      },
      select: taskSelect,
    });
    const linked = await tx.calendarEvent.updateMany({
      where: { id, userId, taskId: null },
      data: { taskId: task.id },
    });
    if (linked.count !== 1) throw errors.conflict("This event is already linked to a task.");
    const updated = await tx.calendarEvent.findUniqueOrThrow({ where: { id }, select: eventSelect });
    return { task: toCalendarTask(task), event: toEvent(updated) };
  });
}

/** "Put on calendar": creates an event for one of the caller's tasks, linked by taskId. */
export async function putTaskOnCalendar(userId: string, taskId: string, input: TaskEventInput): Promise<CalendarEvent> {
  const task = await prisma.task.findFirst({
    where: { id: taskId, userId, teamId: null, deletedAt: null },
    select: { id: true, title: true },
  });
  if (!task) throw errors.notFound("Task");
  assertEndAfterStart(new Date(input.startsAt), input.endsAt ? new Date(input.endsAt) : null);
  const row = await prisma.calendarEvent.create({
    data: {
      userId,
      title: input.title ?? task.title,
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      allDay: input.allDay ?? false,
      taskId: task.id,
    },
    select: eventSelect,
  });
  return toEvent(row);
}
