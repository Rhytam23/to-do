import { describe, expect, it } from "vitest";
import { buildQuery, EMPTY_FILTERS } from "@/features/tasks/query";
import { stillInView } from "@/hooks/use-tasks";
import { undoToggle } from "@/features/tasks/undo";
import { resolveCompletion } from "@/features/tasks/completion";
import { taskUpdateSchema } from "@/types/schemas";
import type { Task } from "@/types/task";

const NOW = new Date(2026, 11, 6, 10, 30);

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    projectId: null,
    parentId: null,
    title: "Task",
    notes: "",
    dueAt: null,
    dueHasTime: false,
    startAt: null,
    priority: "medium",
    completed: false,
    completedAt: null,
    completionLabel: null,
    progress: 0,
    archived: false,
    category: null,
    teamId: null,
    assigneeId: null,
    position: 0,
    recurrence: null,
    reminderAt: null,
    tags: [],
    checklist: [],
    subtasks: [],
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    ...overrides,
  };
}

describe("undo a completion toggle (#118)", () => {
  it.each([0, 40, 99])("restores %i percent without rearming a reminder", (progress) => {
    const patch = taskUpdateSchema.parse(undoToggle(task({ progress, reminderAt: NOW.toISOString() })));
    expect(patch).toEqual({ progress });
    expect(resolveCompletion({ progress: 100, completedAt: NOW }, patch, NOW)).toMatchObject({
      progress, completedAt: null,
    });
  });

  it("restores the original occurrence and its mixed checklist", () => {
    const before = task({
      progress: 40, recurrence: "weekly", dueAt: NOW.toISOString(), reminderAt: NOW.toISOString(),
      checklist: [{ id: "a", title: "A", done: true }, { id: "b", title: "B", done: false }],
    });
    expect(taskUpdateSchema.parse(undoToggle(before))).toEqual({
      progress: 40, dueAt: before.dueAt, reminderAt: before.reminderAt, checklist: before.checklist,
    });
  });

  it("retains the original finish time when undoing a reopen", () => {
    const before = task({ completed: true, progress: 100, completedAt: NOW.toISOString() });
    expect(undoToggle(before)).toEqual({ progress: 100, completedAt: before.completedAt });
  });
});

describe("buildQuery", () => {
  it("applies the tag filter from the URL-backed filter state", () => {
    const q = buildQuery("all", { ...EMPTY_FILTERS, tag: "work" }, NOW);
    expect(q.tag).toBe("work");
    expect(q.status).toBe("open");
  });

  it("applies the category filter", () => {
    const q = buildQuery("all", { ...EMPTY_FILTERS, categoryId: "cat_1" }, NOW);
    expect(q.categoryId).toBe("cat_1");
  });

  it("leaves tag and category out when they are not set", () => {
    const q = buildQuery("today", EMPTY_FILTERS, NOW);
    expect(q.tag).toBeUndefined();
    expect(q.categoryId).toBeUndefined();
  });

  it("asks for archived tasks only in the archived view", () => {
    expect(buildQuery("archived", EMPTY_FILTERS, NOW).archived).toBe(true);
    expect(buildQuery("all", EMPTY_FILTERS, NOW).archived).toBeUndefined();
  });
});

describe("stillInView", () => {
  it("keeps an open task in the open list and drops it from the archived list", () => {
    const open = task();
    expect(stillInView(open, { status: "open", sort: "manual" })).toBe(true);
    expect(stillInView(open, { archived: true, sort: "created" })).toBe(false);
  });

  it("drops an archived task from active views and keeps it in the archived view", () => {
    const archived = task({ archived: true });
    expect(stillInView(archived, { status: "open", sort: "manual" })).toBe(false);
    expect(stillInView(archived, { archived: true, sort: "created" })).toBe(true);
  });

  it("drops a task whose category no longer matches the category filter", () => {
    const t = task({ category: { id: "cat_2", name: "Home", color: "#000000" } });
    expect(stillInView(t, { status: "open", categoryId: "cat_1" })).toBe(false);
    expect(stillInView(t, { status: "open", categoryId: "cat_2" })).toBe(true);
  });
});

it("passes both clock boundaries without losing the search filter", () => {
  const q = buildQuery("all", { ...EMPTY_FILTERS, due: "overdue", q: "bills" }, NOW);
  expect(q).toMatchObject({ q: "bills", status: "open", overdueNow: NOW.toISOString(),
    overdueDayStart: new Date(2026, 11, 6).toISOString() });
  expect(q.dueTo).toBeUndefined();
});
