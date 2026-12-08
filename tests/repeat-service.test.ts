import { beforeEach, describe, expect, it, vi } from "vitest";

// Mocked Prisma: checks the query behind the repeat hint (issue #58). No database is used.
const prismaMock = vi.hoisted(() => ({
  task: { findMany: vi.fn() },
}));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { findRepeatSummary } from "@/services/task.service";

const NOW = new Date(2026, 11, 8, 12, 0);

describe("findRepeatSummary", () => {
  beforeEach(() => {
    prismaMock.task.findMany.mockReset();
  });

  it("searches only this user's live, personal, top-level tasks, matching the title case-insensitively", async () => {
    prismaMock.task.findMany.mockResolvedValue([]);
    await findRepeatSummary("user-1", "  Clean Bathrooms ", NOW);
    const args = prismaMock.task.findMany.mock.calls[0][0];
    expect(args.where).toEqual({
      userId: "user-1",
      teamId: null,
      parentId: null,
      deletedAt: null,
      title: { equals: "clean bathrooms", mode: "insensitive" },
    });
  });

  it("returns null without querying when the title is blank", async () => {
    expect(await findRepeatSummary("user-1", "   ", NOW)).toBeNull();
    expect(prismaMock.task.findMany).not.toHaveBeenCalled();
  });

  it("returns the summary of the matching rows", async () => {
    prismaMock.task.findMany.mockResolvedValue([
      {
        title: "Clean bathrooms",
        createdAt: new Date(2026, 10, 1),
        completedAt: new Date(2026, 10, 2),
        priority: "high",
        dueAt: new Date(2026, 10, 4),
      },
    ]);
    const s = await findRepeatSummary("user-1", "clean bathrooms", NOW);
    expect(s?.count).toBe(1);
    expect(s?.priority).toBe("high");
    expect(s?.deadlineGapDays).toBe(3);
  });

  it("returns null when no rows match", async () => {
    prismaMock.task.findMany.mockResolvedValue([]);
    expect(await findRepeatSummary("user-1", "Clean bathrooms", NOW)).toBeNull();
  });
});
