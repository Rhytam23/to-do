import { beforeEach, describe, expect, it, vi } from "vitest";

// Issue #76: a due reminder is returned only to the request that claims it.
const prismaMock = vi.hoisted(() => ({
  task: { findMany: vi.fn(), updateMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { claimDueReminders } from "@/services/task.service";

const NOW = new Date("2026-12-12T09:00:00.000Z");

function row(id: string): Record<string, unknown> {
  return {
    id,
    userId: "u1",
    title: `Task ${id}`,
    notes: "",
    priority: "medium",
    dueAt: null,
    dueHasTime: false,
    startAt: null,
    completedAt: null,
    completionRecordedAt: null,
    completionBackdated: false,
    progress: 0,
    archivedAt: null,
    deletedAt: null,
    recurrence: null,
    reminderAt: NOW,
    reminderSentAt: null,
    position: 0,
    parentId: null,
    projectId: null,
    categoryId: null,
    teamId: null,
    assigneeId: null,
    createdAt: NOW,
    updatedAt: NOW,
    category: null,
    tags: [],
    checklist: [],
    subtasks: [],
  };
}

describe("claimDueReminders (issue #76)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("writes reminderSentAt only where it is still null, per task", async () => {
    prismaMock.task.findMany.mockResolvedValue([row("a"), row("b")] as never);
    prismaMock.task.updateMany.mockResolvedValue({ count: 1 });

    await claimDueReminders("u1", NOW);

    expect(prismaMock.task.updateMany).toHaveBeenCalledWith({
      where: { id: "a", reminderSentAt: null },
      data: { reminderSentAt: NOW },
    });
    expect(prismaMock.task.updateMany).toHaveBeenCalledWith({
      where: { id: "b", reminderSentAt: null },
      data: { reminderSentAt: NOW },
    });
  });

  it("returns only the reminders this request claimed", async () => {
    prismaMock.task.findMany.mockResolvedValue([row("a"), row("b")] as never);
    // Another tab claimed "a" first, so this request's conditional write matches nothing for it.
    prismaMock.task.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });

    const claimed = await claimDueReminders("u1", NOW);

    expect(claimed.map((t) => t.id)).toEqual(["b"]);
  });

  it("returns nothing and writes nothing when no reminder is due", async () => {
    prismaMock.task.findMany.mockResolvedValue([] as never);

    const claimed = await claimDueReminders("u1", NOW);

    expect(claimed).toEqual([]);
    expect(prismaMock.task.updateMany).not.toHaveBeenCalled();
  });
});
