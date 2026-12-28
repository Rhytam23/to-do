import { beforeEach, describe, expect, it, vi } from "vitest";
import { restoreTask } from "@/services/task.service";

const task = vi.hoisted(() => ({ findFirst: vi.fn(), updateMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { task } }));

describe("restore a deletion group (#119)", () => {
  const deletedAt = new Date("2026-12-26T12:00:00Z");
  const active = {
    id: "parent", deletedAt: null, tags: [], checklist: [], subtasks: [],
    createdAt: deletedAt, updatedAt: deletedAt,
  };

  beforeEach(() => {
    vi.resetAllMocks();
    task.findFirst.mockResolvedValue(active);
  });

  it("matches the exact deletion time and personal owner instead of all deleted children", async () => {
    task.findFirst.mockResolvedValueOnce({ ...active, deletedAt });
    await restoreTask("owner", "parent");
    expect(task.updateMany).toHaveBeenCalledWith({
      where: {
        userId: "owner", teamId: null, deletedAt,
        OR: [{ id: "parent" }, { parentId: "parent" }],
      },
      data: { deletedAt: null },
    });
  });

  it("does not resurrect any child when the parent is already active", async () => {
    await restoreTask("owner", "parent");
    expect(task.updateMany).not.toHaveBeenCalled();
  });

  it("does not write when the parent is outside the personal task scope", async () => {
    task.findFirst.mockResolvedValueOnce(null);
    await expect(restoreTask("other", "parent")).rejects.toMatchObject({ status: 404 });
    expect(task.updateMany).not.toHaveBeenCalled();
  });
});
