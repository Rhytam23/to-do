import { beforeEach, describe, expect, it, vi } from "vitest";

// Mocked Prisma: no database is used. Issue #56.
const prismaMock = vi.hoisted(() => {
  const state: { created: Record<string, unknown> | null } = { created: null };
  return {
    state,
    project: {
      findFirst: vi.fn(async () => ({ id: "list-work" })),
      aggregate: vi.fn(async () => ({ _max: { position: 0 } })),
      create: vi.fn(async () => ({ id: "list-new" })),
    },
    task: {
      aggregate: vi.fn(async () => ({ _max: { position: null } })),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        state.created = data;
        return { id: "task-1" };
      }),
      findFirst: vi.fn(async () => ({
        id: "task-1",
        projectId: null,
        parentId: null,
        title: "Write report",
        notes: "",
        dueAt: null,
        dueHasTime: false,
        startAt: state.created?.startAt ?? null,
        priority: "medium",
        completedAt: null,
        position: 0,
        recurrence: null,
        reminderAt: null,
        progress: 0,
        archivedAt: null,
        categoryId: null,
        teamId: null,
        assigneeId: null,
        createdAt: new Date("2026-12-01T09:00:00.000Z"),
        updatedAt: new Date("2026-12-01T09:00:00.000Z"),
        category: null,
        tags: [],
        checklist: [],
        subtasks: [],
      })),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prismaMock)),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { resolveStartAt } from "@/features/tasks/start";
import { createTask } from "@/services/task.service";

const ENTRY = new Date("2026-12-07T14:30:00.000Z");

describe("resolveStartAt", () => {
  it("uses the entry time when the start date is empty", () => {
    expect(resolveStartAt(null, ENTRY).toISOString()).toBe(ENTRY.toISOString());
    expect(resolveStartAt(undefined, ENTRY).toISOString()).toBe(ENTRY.toISOString());
    expect(resolveStartAt("", ENTRY).toISOString()).toBe(ENTRY.toISOString());
  });

  it("keeps an explicit start date", () => {
    expect(resolveStartAt("2026-12-03T08:00:00.000Z", ENTRY).toISOString()).toBe("2026-12-03T08:00:00.000Z");
  });
});

describe("createTask start date", () => {
  beforeEach(() => {
    prismaMock.state.created = null;
    prismaMock.task.create.mockClear();
    vi.useFakeTimers();
    vi.setSystemTime(ENTRY);
  });

  it("stores the entry time as startAt when no start date is given", async () => {
    const task = await createTask("user-1", { title: "Write report" });
    const data = prismaMock.state.created as { startAt: Date };
    expect(data.startAt.toISOString()).toBe(ENTRY.toISOString());
    expect(task.startAt).toBe(ENTRY.toISOString());
  });

  it("stores the explicit start date when one is given", async () => {
    const task = await createTask("user-1", { title: "Write report", startAt: "2026-12-03T08:00:00.000Z" });
    const data = prismaMock.state.created as { startAt: Date };
    expect(data.startAt.toISOString()).toBe("2026-12-03T08:00:00.000Z");
    expect(task.startAt).toBe("2026-12-03T08:00:00.000Z");
  });

  it("stores the entry time when the client sends null", async () => {
    await createTask("user-1", { title: "Write report", startAt: null } as never);
    const data = prismaMock.state.created as { startAt: Date };
    expect(data.startAt.toISOString()).toBe(ENTRY.toISOString());
  });
});
