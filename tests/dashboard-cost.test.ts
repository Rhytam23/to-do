import { expect, it, vi } from "vitest";
import { getHomeSummary } from "@/services/task.service";
const db = vi.hoisted(() => ({ findMany: vi.fn(async () => []), count: vi.fn(async () => 2050) }));
vi.mock("@/lib/prisma", () => ({ prisma: { task: db, taskOccurrence: { count: async () => 2 } } }));
it("counts all open work and loads only bounded recommendation candidates", async () => {
  const now = new Date();
  const summary = await getHomeSummary("u", { dayStart: now, dayEnd: now, now });
  expect(summary.doFirst.total).toBe(2050);
  expect(db.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 500, select: expect.any(Object) }));
  expect(db.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 2000 }));
});
