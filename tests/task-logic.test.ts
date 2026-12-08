import { describe, expect, it } from "vitest";
import { nextOccurrence } from "@/features/recurrence/recurrence";
import { sortTasks, matchesSearch } from "@/features/tasks/query";
import { viewToQuery, startOfDay } from "@/features/tasks/views";
import { taskCreateSchema, taskUpdateSchema, signupSchema } from "@/types/schemas";
import type { Task } from "@/types/task";

function task(partial: Partial<Task> & { id: string }): Task {
  return {
    projectId: null,
    parentId: null,
    title: partial.id,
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
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

describe("nextOccurrence", () => {
  it("adds one day, week, month or year", () => {
    const d = new Date(2026, 0, 10, 9);
    expect(nextOccurrence(d, "daily")).toEqual(new Date(2026, 0, 11, 9));
    expect(nextOccurrence(d, "weekly")).toEqual(new Date(2026, 0, 17, 9));
    expect(nextOccurrence(d, "monthly")).toEqual(new Date(2026, 1, 10, 9));
    expect(nextOccurrence(d, "yearly")).toEqual(new Date(2027, 0, 10, 9));
  });

  it("clamps month ends instead of overflowing into the next month", () => {
    expect(nextOccurrence(new Date(2026, 0, 31), "monthly")).toEqual(new Date(2026, 1, 28));
    expect(nextOccurrence(new Date(2028, 0, 31), "monthly")).toEqual(new Date(2028, 1, 29));
    expect(nextOccurrence(new Date(2028, 1, 29), "yearly")).toEqual(new Date(2029, 1, 28));
  });
});

describe("sortTasks", () => {
  const tasks = [
    task({ id: "a", title: "Banana", priority: "low", dueAt: "2026-02-03T00:00:00.000Z", position: 2 }),
    task({ id: "b", title: "apple", priority: "high", dueAt: "2026-02-05T00:00:00.000Z", position: 1 }),
    task({ id: "c", title: "Cherry", priority: "high", dueAt: null, position: 0 }),
  ];

  it("manual sort follows position", () => {
    expect(sortTasks(tasks, "manual").map((t) => t.id)).toEqual(["c", "b", "a"]);
  });

  it("due sort puts tasks without a date last", () => {
    expect(sortTasks(tasks, "due").map((t) => t.id)).toEqual(["a", "b", "c"]);
  });

  it("priority sort is high, medium, low and then by due date", () => {
    expect(sortTasks(tasks, "priority").map((t) => t.id)).toEqual(["b", "c", "a"]);
  });

  it("title sort is case-insensitive", () => {
    expect(sortTasks(tasks, "title").map((t) => t.id)).toEqual(["b", "a", "c"]);
  });

  it("does not mutate the input array", () => {
    const copy = [...tasks];
    sortTasks(tasks, "priority");
    expect(tasks).toEqual(copy);
  });
});

describe("matchesSearch", () => {
  it("matches title or notes, case-insensitively, and ignores blank queries", () => {
    expect(matchesSearch({ title: "Pay Rent", notes: "" }, "rent")).toBe(true);
    expect(matchesSearch({ title: "X", notes: "bring the Receipt" }, "receipt")).toBe(true);
    expect(matchesSearch({ title: "X", notes: "" }, "nope")).toBe(false);
    expect(matchesSearch({ title: "X", notes: "" }, "   ")).toBe(true);
  });
});

describe("viewToQuery", () => {
  const now = new Date(2026, 11, 2, 15, 30);

  it("today includes overdue items up to the end of today", () => {
    const q = viewToQuery("today", now);
    expect(q.status).toBe("open");
    expect(new Date(q.dueTo!).getDate()).toBe(2);
    expect(q.dueFrom).toBeUndefined();
  });

  it("upcoming starts at the beginning of tomorrow", () => {
    const q = viewToQuery("upcoming", now);
    expect(new Date(q.dueFrom!)).toEqual(new Date(startOfDay(now).getTime() + 24 * 3600 * 1000));
  });

  it("maps projects and the inbox", () => {
    expect(viewToQuery("project:abc").projectId).toBe("abc");
    expect(viewToQuery("inbox").projectId).toBe("none");
    expect(viewToQuery("completed").status).toBe("completed");
  });
});

describe("validation schemas", () => {
  it("requires a title on create and rejects empty updates", () => {
    expect(taskCreateSchema.safeParse({ title: "   " }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ title: "Ok", priority: "urgent" }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ title: "Ok" }).success).toBe(true);
    expect(taskUpdateSchema.safeParse({}).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ completed: true }).success).toBe(true);
  });

  it("validates signup input", () => {
    expect(signupSchema.safeParse({ email: "not-an-email", password: "longenough" }).success).toBe(false);
    expect(signupSchema.safeParse({ email: "a@b.co", password: "short" }).success).toBe(false);
    expect(signupSchema.safeParse({ email: " A@B.co ", password: "longenough" }).data?.email).toBe("a@b.co");
  });
});
