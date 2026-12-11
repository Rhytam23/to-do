import { beforeEach, describe, expect, it, vi } from "vitest";

// Mocked Prisma: verifies account deletion/export logic without a real database (issue #71).
const prismaMock = vi.hoisted(() => {
  const tx = {
    teamMembership: {
      findMany: vi.fn(),
      count: vi.fn(),
      findFirst: vi.fn(),
    },
    team: {
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
    $queryRaw: vi.fn(),
    task: {
      findMany: vi.fn(),
      updateMany: vi.fn(),
    },
    user: {
      delete: vi.fn(),
    },
  };
  return {
    tx,
    user: {
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
    task: { findMany: vi.fn() },
    project: { findMany: vi.fn() },
    category: { findMany: vi.fn() },
    calendarEvent: { findMany: vi.fn() },
    taskCheckpoint: { findMany: vi.fn() },
    $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
  };
});

const passwordMock = vi.hoisted(() => ({
  verifyPassword: vi.fn(),
  DUMMY_HASH: "dummy-hash",
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/password", () => passwordMock);

import { deleteAccount, exportUserData } from "@/services/account.service";

const USER = { id: "u1", email: "ada@example.com", name: "Ada" };

describe("deleteAccount", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.findUnique.mockResolvedValue({ passwordHash: "hashed" });
    passwordMock.verifyPassword.mockResolvedValue(true);
    prismaMock.tx.teamMembership.findMany.mockResolvedValue([]);
    prismaMock.tx.teamMembership.count.mockResolvedValue(0);
    prismaMock.tx.team.findUnique.mockResolvedValue(null);
    prismaMock.tx.team.delete.mockResolvedValue({});
    prismaMock.tx.user.delete.mockResolvedValue({});
    prismaMock.tx.$queryRaw.mockResolvedValue([]);
    prismaMock.tx.task.findMany.mockResolvedValue([]);
  });

  it("refuses a wrong password and does not delete anything", async () => {
    passwordMock.verifyPassword.mockResolvedValue(false);
    await expect(deleteAccount("u1", "wrong")).rejects.toMatchObject({
      status: 422,
      fields: { password: "Password is incorrect." },
    });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(prismaMock.tx.user.delete).not.toHaveBeenCalled();
  });

  it("refuses a Google-only account that has no password", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ passwordHash: null });
    await expect(deleteAccount("u1", "anything")).rejects.toMatchObject({
      status: 400,
      message: expect.stringContaining("Google sign-in"),
    });
    expect(passwordMock.verifyPassword).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("deletes the user row (which cascades user-owned rows) after a valid password", async () => {
    await deleteAccount("u1", "correct");
    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { id: "u1" },
      select: { passwordHash: true },
    });
    expect(passwordMock.verifyPassword).toHaveBeenCalledWith("correct", "hashed");
    expect(prismaMock.tx.user.delete).toHaveBeenCalledWith({ where: { id: "u1" } });
  });

  it("refuses deletion when the user is the only Lead of a team that still has other members", async () => {
    prismaMock.tx.teamMembership.findMany.mockResolvedValue([{ teamId: "t1" }]);
    // one lead (the user), two members total => other members exist
    prismaMock.tx.teamMembership.count
      .mockResolvedValueOnce(1) // leadCount
      .mockResolvedValueOnce(2); // memberCount
    prismaMock.tx.team.findUnique.mockResolvedValue({ name: "Alpha" });

    await expect(deleteAccount("u1", "correct")).rejects.toMatchObject({
      status: 409,
      message: expect.stringContaining("only Lead of \"Alpha\""),
    });
    expect(prismaMock.tx.user.delete).not.toHaveBeenCalled();
    expect(prismaMock.tx.team.delete).not.toHaveBeenCalled();
  });

  it("deletes a solo team the user leads alone, then deletes the user", async () => {
    // First lookup: the lead memberships. Second lookup (after the solo team is gone): none remain.
    prismaMock.tx.teamMembership.findMany
      .mockResolvedValueOnce([{ teamId: "solo" }])
      .mockResolvedValueOnce([]);
    prismaMock.tx.teamMembership.count
      .mockResolvedValueOnce(1) // leadCount
      .mockResolvedValueOnce(1); // memberCount (only the user)

    await deleteAccount("u1", "correct");

    expect(prismaMock.tx.team.delete).toHaveBeenCalledWith({ where: { id: "solo" } });
    expect(prismaMock.tx.user.delete).toHaveBeenCalledWith({ where: { id: "u1" } });
    // team delete happens before user delete
    const teamDelOrder = prismaMock.tx.team.delete.mock.invocationCallOrder[0];
    const userDelOrder = prismaMock.tx.user.delete.mock.invocationCallOrder[0];
    expect(teamDelOrder).toBeLessThan(userDelOrder);
  });

  it("keeps a team that has other Leads and removes only the user (membership cascades)", async () => {
    prismaMock.tx.teamMembership.findMany.mockResolvedValue([{ teamId: "t2" }]);
    prismaMock.tx.teamMembership.count
      .mockResolvedValueOnce(2) // leadCount (another lead remains)
      .mockResolvedValueOnce(3); // memberCount
    prismaMock.tx.teamMembership.findFirst.mockResolvedValue({ userId: "u2" }); // another Lead

    await deleteAccount("u1", "correct");

    expect(prismaMock.tx.team.delete).not.toHaveBeenCalled();
    expect(prismaMock.tx.user.delete).toHaveBeenCalledWith({ where: { id: "u1" } });
  });

  it("hands the user's team tasks to another Lead before deleting the user", async () => {
    prismaMock.tx.teamMembership.findMany.mockResolvedValue([{ teamId: "t2" }]);
    prismaMock.tx.teamMembership.count.mockResolvedValueOnce(2).mockResolvedValueOnce(3);
    prismaMock.tx.teamMembership.findFirst.mockResolvedValue({ userId: "u2" });

    await deleteAccount("u1", "correct");

    expect(prismaMock.tx.task.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", teamId: "t2" },
      data: { userId: "u2" },
    });
    const reassign = prismaMock.tx.task.updateMany.mock.invocationCallOrder[0];
    const removeUser = prismaMock.tx.user.delete.mock.invocationCallOrder[0];
    expect(reassign).toBeLessThan(removeUser);
  });

  it("hands over team tasks in a team the user has left, not only current memberships", async () => {
    // The user left team t4 (no membership row) but still created tasks there.
    prismaMock.tx.teamMembership.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    prismaMock.tx.task.findMany.mockResolvedValue([{ teamId: "t4" }]);
    prismaMock.tx.teamMembership.findFirst.mockResolvedValue({ userId: "u9" });

    await deleteAccount("u1", "correct");

    expect(prismaMock.tx.task.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "u1", teamId: { not: null } } }),
    );
    expect(prismaMock.tx.task.updateMany).toHaveBeenCalledWith({
      where: { userId: "u1", teamId: "t4" },
      data: { userId: "u9" },
    });
    expect(prismaMock.tx.user.delete).toHaveBeenCalledWith({ where: { id: "u1" } });
  });

  it("refuses deletion rather than losing team tasks when no other Lead exists", async () => {
    // The user is a plain member (leadCount for the lead lookup is skipped), and no other Lead exists.
    prismaMock.tx.teamMembership.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ teamId: "t3" }]);
    prismaMock.tx.teamMembership.findFirst.mockResolvedValue(null);

    await expect(deleteAccount("u1", "correct")).rejects.toThrow();
    expect(prismaMock.tx.user.delete).not.toHaveBeenCalled();
  });

  it("scopes the lead-membership lookup to the deleting user", async () => {
    await deleteAccount("u1", "correct");
    expect(prismaMock.tx.teamMembership.findMany).toHaveBeenCalledWith({
      where: { userId: "u1", role: "lead" },
      select: { teamId: true },
    });
  });
});

describe("exportUserData", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.user.findUnique.mockResolvedValue(USER);
    prismaMock.task.findMany.mockResolvedValue([
      {
        id: "task-1",
        title: "Mine",
        notes: "",
        projectId: null,
        categoryId: null,
        parentId: null,
        dueAt: null,
        dueHasTime: false,
        startAt: null,
        priority: "medium",
        completedAt: null,
        completionRecordedAt: null,
        completionBackdated: false,
        progress: 0,
        archivedAt: null,
        deletedAt: null,
        recurrence: null,
        reminderAt: null,
        reminderSentAt: null,
        position: 0,
        teamId: null,
        assigneeId: null,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
        tags: [{ tag: { name: "work" } }, { tag: { name: "home" } }],
        checklist: [],
      },
    ]);
    prismaMock.project.findMany.mockResolvedValue([{ id: "p1", name: "P", color: "#000", position: 0, createdAt: new Date() }]);
    prismaMock.category.findMany.mockResolvedValue([]);
    prismaMock.calendarEvent.findMany.mockResolvedValue([]);
    prismaMock.taskCheckpoint.findMany.mockResolvedValue([
      { id: "cp1", taskId: "task-1", progress: 50, note: "half", createdAt: new Date("2026-01-02T00:00:00.000Z") },
    ]);
  });

  it("returns only the current user's data, scoped by userId on every query", async () => {
    const data = await exportUserData("u1");

    expect(prismaMock.user.findUnique).toHaveBeenCalledWith({
      where: { id: "u1" },
      select: { id: true, email: true, name: true },
    });
    expect(prismaMock.task.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "u1" } }));
    expect(prismaMock.project.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "u1" } }));
    expect(prismaMock.category.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "u1" } }));
    expect(prismaMock.calendarEvent.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: "u1" } }));
    expect(prismaMock.taskCheckpoint.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { authorId: "u1" } }));

    expect(data.user).toEqual(USER);
    expect(data.tasks).toHaveLength(1);
    expect((data.tasks[0] as { id: string }).id).toBe("task-1");
    expect((data.tasks[0] as { tags: string[] }).tags).toEqual(["home", "work"]); // normalized/sorted
    expect(data.projects).toHaveLength(1);
    expect(data.checkpoints).toHaveLength(1);
    expect(data.exportedAt).toEqual(expect.any(String));
  });

  it("does not include another user's rows (queries are filtered by the requested userId)", async () => {
    // The key assertion is the where clause is scoped to u1 (not another user).
    await exportUserData("u1");
    for (const call of prismaMock.task.findMany.mock.calls) {
      expect(call[0].where).toEqual({ userId: "u1" });
    }
    for (const call of prismaMock.project.findMany.mock.calls) {
      expect(call[0].where).toEqual({ userId: "u1" });
    }
    for (const call of prismaMock.calendarEvent.findMany.mock.calls) {
      expect(call[0].where).toEqual({ userId: "u1" });
    }
    // A different user id is passed through as-is (defense: no hardcoded id)
    await exportUserData("u2");
    expect(prismaMock.task.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: { userId: "u2" } }));
  });

  it("rejects when the user does not exist", async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    await expect(exportUserData("missing")).rejects.toMatchObject({ status: 401 });
  });
});
