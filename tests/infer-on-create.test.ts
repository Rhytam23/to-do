import { beforeEach, describe, expect, it, vi } from "vitest";

// Mocked Prisma: what createTask writes when the user does not pick a list or priority (issue #146).
const prismaMock = vi.hoisted(() => {
  const state: {
    created: Record<string, unknown> | null;
    listExists: boolean;
    projectCreates: Record<string, unknown>[];
  } = { created: null, listExists: false, projectCreates: [] };
  return {
    state,
    project: {
      findFirst: vi.fn(async () => (state.listExists ? { id: "list-groceries" } : null)),
      aggregate: vi.fn(async () => ({ _max: { position: 2 } })),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        state.projectCreates.push(data);
        return { id: "list-new" };
      }),
    },
    task: {
      aggregate: vi.fn(async () => ({ _max: { position: null } })),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
        state.created = data;
        return { id: "task-1" };
      }),
      findFirst: vi.fn(async () => ({
        id: "task-1", projectId: state.created?.projectId ?? null, parentId: null, title: "t", notes: "",
        dueAt: state.created?.dueAt ?? null, dueHasTime: false, startAt: null, priority: state.created?.priority ?? "medium",
        completedAt: null, position: 0, recurrence: null, reminderAt: null, progress: 0, archivedAt: null,
        categoryId: null, teamId: null, assigneeId: null, createdAt: new Date(), updatedAt: new Date(),
        category: null, tags: [], checklist: [], subtasks: [],
      })),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(prismaMock)),
  };
});

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { createTask } from "@/services/tasks/create";

const NOW = new Date("2026-12-08T10:00:00.000Z");

describe("createTask infers list and priority", () => {
  beforeEach(() => {
    prismaMock.state.created = null;
    prismaMock.state.listExists = false;
    prismaMock.state.projectCreates = [];
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  it("creates the Groceries list and places the task in it when no list is chosen", async () => {
    await createTask("user-1", { title: "Buy groceries, fruits and vegetables" });
    expect(prismaMock.state.projectCreates).toEqual([{ userId: "user-1", name: "Groceries", position: 3 }]);
    expect(prismaMock.state.created?.projectId).toBe("list-new");
  });

  it("uses an existing list with that name (case-insensitive) instead of creating one", async () => {
    prismaMock.state.listExists = true;
    await createTask("user-1", { title: "Buy milk" });
    expect(prismaMock.state.projectCreates).toHaveLength(0);
    expect(prismaMock.state.created?.projectId).toBe("list-groceries");
  });

  it("keeps Inbox when no word matches", async () => {
    await createTask("user-1", { title: "Think about next summer" });
    expect(prismaMock.state.projectCreates).toHaveLength(0);
    expect(prismaMock.state.created?.projectId).toBeNull();
  });

  it("keeps an explicit Inbox choice (projectId null) even when the title matches", async () => {
    await createTask("user-1", { title: "Buy milk", projectId: null });
    expect(prismaMock.state.projectCreates).toHaveLength(0);
    expect(prismaMock.state.created?.projectId).toBeNull();
  });

  it("suggests high priority for a task due tomorrow when no priority is given", async () => {
    const tomorrow = new Date("2026-12-09T12:00:00.000Z").toISOString();
    await createTask("user-1", { title: "Pay the bill", dueAt: tomorrow, dueHasTime: true, timeZone: "UTC" });
    expect(prismaMock.state.created?.priority).toBe("high");
  });

  it("keeps an explicit priority", async () => {
    const tomorrow = new Date("2026-12-09T12:00:00.000Z").toISOString();
    await createTask("user-1", { title: "Pay the bill", dueAt: tomorrow, dueHasTime: true, timeZone: "UTC", priority: "low" });
    expect(prismaMock.state.created?.priority).toBe("low");
  });

  it("uses medium when there is no due date and no priority", async () => {
    await createTask("user-1", { title: "Think about next summer", timeZone: "UTC" });
    expect(prismaMock.state.created?.priority).toBe("medium");
  });
});
