import { beforeEach, describe, expect, it, vi } from "vitest";

// Issue #76: a due reminder is returned only to the request that claims it.
const prismaMock = vi.hoisted(() => ({
  task: { findMany: vi.fn(), updateManyAndReturn: vi.fn(), updateMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { claimDueReminders } from "@/services/reminder.service";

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

  it("leases all due rows in one conditional write and waits for acknowledgement", async () => {
    prismaMock.task.findMany.mockResolvedValue([row("a"), row("b")]);
    prismaMock.task.updateManyAndReturn.mockResolvedValue([row("a"), row("b")]);
    const { lease } = await claimDueReminders("u1", NOW);
    expect(prismaMock.task.updateManyAndReturn).toHaveBeenCalledTimes(1);
    expect(prismaMock.task.updateManyAndReturn).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ userId: "u1", reminderSentAt: null, id: { in: ["a","b"] },
        OR: [{ reminderLeaseUntil: null }, { reminderLeaseUntil: { lte: NOW } }] }),
      data: { reminderLease: lease, reminderLeaseUntil: new Date(NOW.getTime() + 180000) },
    }));
    expect(prismaMock.task.updateMany).not.toHaveBeenCalled();
  });

  it("returns only the reminders this request claimed", async () => {
    prismaMock.task.findMany.mockResolvedValue([row("a"), row("b")] as never);
    // Another tab claimed "a" first, so this request's conditional write matches nothing for it.
    prismaMock.task.updateManyAndReturn.mockResolvedValueOnce([row("b")]);

    const { tasks: claimed } = await claimDueReminders("u1", NOW);

    expect(claimed.map((t) => t.id)).toEqual(["b"]);
  });

  it("returns nothing and writes nothing when no reminder is due", async () => {
    prismaMock.task.findMany.mockResolvedValue([] as never);

    const { tasks: claimed } = await claimDueReminders("u1", NOW);

    expect(claimed).toEqual([]);
    expect(prismaMock.task.updateManyAndReturn).not.toHaveBeenCalled();
    expect(prismaMock.task.updateMany).not.toHaveBeenCalled();
  });
});
