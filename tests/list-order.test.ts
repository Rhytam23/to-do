import { expect, it, vi } from "vitest";
import { reorderSchema } from "@/types/schemas";
import { listTasks } from "@/services/task.service";
const findMany = vi.hoisted(() => vi.fn(async () => []));
vi.mock("@/lib/prisma", () => ({ prisma: { task: { findMany } } }));

it("orders before paging and uses one limit for reorder and display", async () => {
  await listTasks("user", { page: 2, sort: "due" });
  expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
    skip: 1000, take: 1001, orderBy: [{dueAt:"asc"}, {position:"asc"}, {createdAt:"asc"}, {id:"asc"}],
  }));
  const ids = Array.from({ length: 1000 }, (_, i) => String(i));
  expect(reorderSchema.safeParse({ ids }).success).toBe(true);
  expect(reorderSchema.safeParse({ ids: [...ids, "more"] }).success).toBe(false);
});
