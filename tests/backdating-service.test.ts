import { beforeEach, describe, expect, it, vi } from "vitest";

// Mocked Prisma: checks what updateTask writes for back-entered finish dates (issue #57).
const prismaMock = vi.hoisted(() => {
  const state: { row: Record<string, unknown>; sameDay: { title: string }[]; occurrences: { task: { title: string } }[] } = {
    row: {},
    sameDay: [],
    occurrences: [],
  };
  const base = {
    id: "task-1",
    userId: "user-1",
    teamId: null,
    deletedAt: null,
    title: "Pay invoice",
    notes: "",
    dueAt: null,
    dueHasTime: false,
    startAt: null as Date | null,
    priority: "medium",
    completedAt: null as Date | null,
    completionRecordedAt: null as Date | null,
    completionBackdated: false,
    position: 0,
    recurrence: null as string | null,
    reminderAt: null,
    progress: 0,
    archivedAt: null,
    categoryId: null,
    assigneeId: null,
    parentId: null,
    projectId: null,
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
    updatedAt: new Date("2026-12-01T09:00:00.000Z"),
    category: null,
    tags: [],
    checklist: [],
    subtasks: [],
  };
  return {
    state,
    base,
    task: {
      findFirst: vi.fn(async () => ({ ...state.row })),
      findMany: vi.fn(async () => state.sameDay),
      update: vi.fn(async () => ({})),
    },
    taskOccurrence: { findMany: vi.fn(async () => state.occurrences) },
    checklistItem: { deleteMany: vi.fn(), createMany: vi.fn(), updateMany: vi.fn() },
    taskTag: { deleteMany: vi.fn(), create: vi.fn() },
    tag: { upsert: vi.fn() },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prismaMock)),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { BEFORE_START_FINISH_MESSAGE, FUTURE_FINISH_MESSAGE } from "@/features/tasks/backdating";
import { updateTask } from "@/services/task.service";

const local = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min);
const NOW = local(2026, 12, 8, 10, 0);
const START = local(2026, 12, 3, 9, 0);

/** The row the service reads, as it stands before the update. */
function setRow(overrides: Record<string, unknown>) {
  prismaMock.state.row = { ...prismaMock.base, startAt: START, ...overrides };
}

function writtenData(): Record<string, unknown> {
  const call = prismaMock.task.update.mock.calls.at(-1);
  expect(call).toBeDefined();
  return (call as unknown as [{ data: Record<string, unknown> }])[0].data;
}

describe("updateTask completion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.state.sameDay = [];
    prismaMock.state.occurrences = [];
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  describe("schedule edits in the completing PATCH (#115)", () => {
    const dueAt = local(2026, 12, 7, 12);
    const reminderAt = local(2026, 12, 7, 11);
    const checklist = [{ title: "Sign", done: true }];

    it("advances the edited schedule and keeps the reminder cleared", async () => {
      setRow({ recurrence: "daily", dueAt, reminderAt });
      await updateTask("user-1", "task-1", {
        progress: 100, recurrence: "weekly", dueAt: NOW.toISOString(), reminderAt: null, checklist,
      });
      expect(writtenData()).toMatchObject({
        progress: 0, completedAt: null, dueAt: local(2026, 12, 15, 10), reminderAt: null,
      });
      expect(prismaMock.checklistItem.createMany).toHaveBeenCalledWith({
        data: [{ taskId: "task-1", title: "Sign", position: 0, done: false }],
      });
    });

    it("advances a new reminder when enabling recurrence", async () => {
      setRow({ dueAt });
      await updateTask("user-1", "task-1", {
        completed: true, recurrence: "daily", reminderAt: reminderAt.toISOString(),
      });
      expect(writtenData()).toMatchObject({
        dueAt: local(2026, 12, 8, 12), reminderAt: local(2026, 12, 8, 11), progress: 0,
      });
    });

    it("uses the stored schedule and resets existing items for a simple completion", async () => {
      setRow({ recurrence: "daily", dueAt, reminderAt });
      await updateTask("user-1", "task-1", { completed: true });
      expect(writtenData()).toMatchObject({
        dueAt: local(2026, 12, 8, 12), reminderAt: local(2026, 12, 8, 11), progress: 0,
      });
      expect(prismaMock.checklistItem.updateMany).toHaveBeenCalledWith({
        where: { taskId: "task-1" }, data: { done: false },
      });
    });

    it("completes normally when the due date is cleared", async () => {
      setRow({ recurrence: "daily", dueAt });
      await updateTask("user-1", "task-1", { progress: 100, dueAt: null, checklist });
      expect(writtenData()).toMatchObject({ progress: 100, completedAt: NOW, dueAt: null });
      expect(prismaMock.checklistItem.createMany).toHaveBeenCalledWith({
        data: [{ taskId: "task-1", title: "Sign", position: 0, done: true }],
      });
    });

    it("allows a past finish when removing recurrence and moving the start earlier", async () => {
      setRow({ recurrence: "daily", dueAt });
      const finish = local(2026, 12, 2);
      await updateTask("user-1", "task-1", {
        progress: 100, recurrence: null, startAt: finish.toISOString(), completedAt: finish.toISOString(),
      });
      expect(writtenData()).toMatchObject({ progress: 100, completedAt: finish, recurrence: null });
    });

    it.each([
      [{ recurrence: "daily" as const }, "Recurring tasks can't be back-dated."],
      [{ startAt: NOW.toISOString() }, BEFORE_START_FINISH_MESSAGE],
    ])("rejects an incompatible finish before saving %o", async (edit, message) => {
      setRow({ dueAt });
      await expect(updateTask("user-1", "task-1", {
        ...edit, progress: 100, completedAt: START.toISOString(),
      })).rejects.toThrow(message);
      expect(prismaMock.task.update).not.toHaveBeenCalled();
    });
  });

  it("stores a past finish date as entered, marked back-entered, with the entry time", async () => {
    setRow({});
    const finish = local(2026, 12, 6);
    await updateTask("user-1", "task-1", { progress: 100, completedAt: finish.toISOString() });
    const data = writtenData();
    expect(data.completedAt).toEqual(finish);
    expect(data.completionRecordedAt).toEqual(NOW);
    expect(data.completionBackdated).toBe(true);
    expect(data.progress).toBe(100);
  });

  it("accepts a finish on the start date and today", async () => {
    setRow({});
    await updateTask("user-1", "task-1", { progress: 100, completedAt: START.toISOString() });
    expect(writtenData().completedAt).toEqual(START);
    prismaMock.task.update.mockClear();
    await updateTask("user-1", "task-1", { progress: 100, completedAt: NOW.toISOString() });
    expect(writtenData().completedAt).toEqual(NOW);
  });

  it("rejects a finish date in the future and writes nothing", async () => {
    setRow({});
    await expect(
      updateTask("user-1", "task-1", { progress: 100, completedAt: local(2026, 12, 9).toISOString() }),
    ).rejects.toThrow(FUTURE_FINISH_MESSAGE);
    expect(prismaMock.task.update).not.toHaveBeenCalled();
  });

  it("rejects a finish date before the start date and writes nothing", async () => {
    setRow({});
    await expect(
      updateTask("user-1", "task-1", { progress: 100, completedAt: local(2026, 12, 2, 23).toISOString() }),
    ).rejects.toThrow(BEFORE_START_FINISH_MESSAGE);
    expect(prismaMock.task.update).not.toHaveBeenCalled();
  });

  it("rejects a finish date sent without completing the task", async () => {
    setRow({});
    await expect(
      updateTask("user-1", "task-1", { progress: 50, completedAt: local(2026, 12, 6).toISOString() }),
    ).rejects.toThrow("Set the finish date only when the task is completed.");
    expect(prismaMock.task.update).not.toHaveBeenCalled();
  });

  it("rejects a back-dated finish on a recurring task", async () => {
    setRow({ recurrence: "weekly", dueAt: local(2026, 12, 7) });
    await expect(
      updateTask("user-1", "task-1", { progress: 100, completedAt: local(2026, 12, 6).toISOString() }),
    ).rejects.toThrow("Recurring tasks can't be back-dated.");
    expect(prismaMock.task.update).not.toHaveBeenCalled();
  });

  it("marks an ordinary completion as not back-entered, recorded now", async () => {
    setRow({});
    await updateTask("user-1", "task-1", { completed: true });
    const data = writtenData();
    expect(data.completedAt).toEqual(NOW);
    expect(data.completionRecordedAt).toEqual(NOW);
    expect(data.completionBackdated).toBe(false);
  });

  it("clears the entry and back-entry marks when a completed task is reopened", async () => {
    setRow({
      progress: 100,
      completedAt: local(2026, 12, 6),
      completionRecordedAt: NOW,
      completionBackdated: true,
    });
    await updateTask("user-1", "task-1", { progress: 40 });
    const data = writtenData();
    expect(data.completedAt).toBeNull();
    expect(data.completionRecordedAt).toBeNull();
    expect(data.completionBackdated).toBe(false);
  });
});

describe("updateTask same-day duplicates (#145)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.state.sameDay = [];
    prismaMock.state.occurrences = [];
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  it("rejects completing a title already completed today, and writes nothing", async () => {
    setRow({ title: "Buy groceries, fruits and vegetables" });
    prismaMock.state.sameDay = [{ title: "  buy   GROCERIES, fruits and vegetables " }];
    await expect(updateTask("user-1", "task-1", { completed: true })).rejects.toThrow(
      'You already completed "Buy groceries, fruits and vegetables" today. Try again on another day.',
    );
    expect(prismaMock.task.update).not.toHaveBeenCalled();
  });

  it("rejects when the earlier completion is a recurring occurrence of the same title today", async () => {
    setRow({ title: "Buy groceries" });
    prismaMock.state.occurrences = [{ task: { title: "buy groceries" } }];
    await expect(updateTask("user-1", "task-1", { completed: true })).rejects.toThrow("already completed");
    expect(prismaMock.task.update).not.toHaveBeenCalled();
  });

  it("allows the same title when the other completion is a different title", async () => {
    setRow({ title: "Buy groceries" });
    prismaMock.state.sameDay = [{ title: "Buy groceries for the party" }];
    await updateTask("user-1", "task-1", { completed: true });
    expect(prismaMock.task.update).toHaveBeenCalled();
  });

  it("does not check when the task is not being completed", async () => {
    setRow({ title: "Buy groceries" });
    prismaMock.state.sameDay = [{ title: "Buy groceries" }];
    await updateTask("user-1", "task-1", { title: "Buy groceries (list)" });
    expect(prismaMock.task.findMany).not.toHaveBeenCalled();
  });

  it("queries only the user's personal tasks, completed inside today's window", async () => {
    setRow({ title: "Buy groceries" });
    await updateTask("user-1", "task-1", { completed: true });
    const args = (prismaMock.task.findMany.mock.calls[0] as unknown as [{ where: Record<string, unknown> }])[0];
    expect(args.where).toMatchObject({ userId: "user-1", teamId: null, deletedAt: null, id: { not: "task-1" } });
    expect(args.where.completedAt).toEqual({ gte: expect.any(Date), lt: expect.any(Date) });
  });
});
