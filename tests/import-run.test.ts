import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => {
  const state = { inFlight: 0, maxInFlight: 0, created: [] as string[], failTitle: null as string | null };
  const slow = async <T,>(value: T): Promise<T> => {
    state.inFlight++;
    state.maxInFlight = Math.max(state.maxInFlight, state.inFlight);
    await new Promise((resolve) => setTimeout(resolve, 5));
    state.inFlight--;
    return value;
  };
  const prisma = {
    task: {
      findMany: vi.fn(async () => []),
      aggregate: vi.fn(async () => ({ _max: { position: null } })),
      create: vi.fn(async ({ data }: { data: { title: string; completedAt?: Date | null } }) => {
        if (data.title === state.failTitle) {
          state.inFlight++;
          await new Promise((resolve) => setTimeout(resolve, 1));
          state.inFlight--;
          throw new Error("write failed");
        }
        state.created.push(data.title);
        return slow({ id: `task-${state.created.length}`, completedAt: data.completedAt ?? null });
      }),
      update: vi.fn(async () => ({ completedAt: null })),
    },
    project: { findMany: vi.fn(async () => []) },
    tag: { upsert: vi.fn(async () => ({ id: "tag" })) },
  };
  return { state, prisma };
});

vi.mock("@/lib/prisma", () => ({ prisma: db.prisma }));

import { runImport } from "@/services/import.service";

function csvOf(titles: string[]): Uint8Array {
  return new TextEncoder().encode(["Title", ...titles].join("\n"));
}

describe("runImport", () => {
  beforeEach(() => {
    db.state.inFlight = 0;
    db.state.maxInFlight = 0;
    db.state.created = [];
    db.state.failTitle = null;
    vi.clearAllMocks();
  });

  it("writes every row and keeps several writes in flight at once, within the batch limit", async () => {
    const titles = Array.from({ length: 25 }, (_, i) => `Task ${i + 1}`);
    const result = await runImport("user-1", csvOf(titles), "csv", ["title"], undefined, "skip");

    expect(result.created).toBe(25);
    expect(result.failed).toBe(0);
    expect(db.state.created).toEqual(titles);
    expect(db.state.maxInFlight).toBeGreaterThan(1);
    expect(db.state.maxInFlight).toBeLessThanOrEqual(8);
  });

  it("skips a repeated row from the same file, as the file order requires", async () => {
    const result = await runImport("user-1", csvOf(["Water plants", "Pay bill", "Water plants"]), "csv", ["title"], undefined, "skip");

    expect(result.created).toBe(2);
    expect(result.skipped).toBe(1);
    expect(db.state.created).toEqual(["Water plants", "Pay bill"]);
  });

  it("reports one failed row without failing the rest", async () => {
    db.state.failTitle = "Pay bill";
    const result = await runImport("user-1", csvOf(["Water plants", "Pay bill", "Buy milk"]), "csv", ["title"], undefined, "skip");

    expect(result.created).toBe(2);
    expect(result.failed).toBe(1);
    expect(result.errors).toEqual([{ line: 3, reasons: ["This row could not be saved."] }]);
  });
});

it("sets completion fields on insert and clears them on a subsequent reopen", async () => {
  const bytes = new TextEncoder().encode("Title,Status\nExample,done\nExample,open");
  await runImport("user", bytes, "csv", ["title","status"], undefined, "update");
  expect(db.prisma.task.create).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ progress: 100, completedAt: expect.any(Date) }),
  }));
  expect(db.prisma.task.update).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ progress: 0, completedAt: null, completionRecordedAt: null }),
  }));
});
