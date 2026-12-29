import { beforeEach, describe, expect, it, vi } from "vitest";
import { addCheckpoint } from "@/services/checkpoint.service";
import { afterCheckpoint, draftFrom } from "@/components/tasks/task-editor";

const db = vi.hoisted(() => ({
  task: { findFirst: vi.fn(), findMany: vi.fn(async () => []), update: vi.fn() },
  taskOccurrence: { findMany: vi.fn(async () => []) },
  checklistItem: { updateMany: vi.fn() },
  taskCheckpoint: { create: vi.fn() },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { $transaction: (run: (tx: typeof db) => Promise<unknown>) => run(db) },
}));

describe("checkpoint transaction and editor (#120)", () => {
  const now = new Date(2026, 11, 26, 12);
  const base = {
    id: "t", title: "Read", notes: "", progress: 40, completedAt: null,
    dueAt: now, recurrence: "daily", reminderAt: null, tags: [], subtasks: [],
    checklist: [{ id: "a", title: "First", done: true }], createdAt: now, updatedAt: now,
  };
  const input = { progress: 100, note: "Done" };

  beforeEach(() => {
    vi.resetAllMocks();
    db.task.findFirst.mockResolvedValue(base);
  });

  it("propagates insert failure from the same transaction as the progress write", async () => {
    db.taskCheckpoint.create.mockRejectedValue(new Error("insert failed"));
    await expect(addCheckpoint("u", "t", input)).rejects.toThrow("insert failed");
    expect(db.task.update).toHaveBeenCalledOnce();
    expect(db.checklistItem.updateMany).toHaveBeenCalledOnce();
    expect(db.taskCheckpoint.create).toHaveBeenCalledOnce();
  });

  it("rejects an inaccessible task before writing either change", async () => {
    db.task.findFirst.mockResolvedValue(null);
    await expect(addCheckpoint("u", "t", input)).rejects.toMatchObject({ status: 404 });
    expect(db.task.update).not.toHaveBeenCalled();
    expect(db.taskCheckpoint.create).not.toHaveBeenCalled();
  });

  it("shows the rolled task while retaining the recorded 100% and unsaved notes", async () => {
    db.task.findFirst.mockResolvedValueOnce(base).mockResolvedValueOnce({
      ...base, progress: 0, dueAt: new Date(2026, 11, 27, 12),
      checklist: [{ ...base.checklist[0], done: false }],
    });
    db.taskCheckpoint.create.mockResolvedValue({
      ...input, id: "c", createdAt: now, author: { name: null, email: "test@example.com" },
    });
    const { task, checkpoint } = await addCheckpoint("u", "t", input);
    expect(checkpoint.progress).toBe(100);
    const before = { ...task, progress: 40, dueAt: now.toISOString(), checklist: base.checklist };
    const draft = { ...draftFrom({ task: before }), notes: "draft" };
    expect(afterCheckpoint(draft, before, task)).toMatchObject({
      notes: "draft", progress: 0, date: "2026-12-27", checklist: [{ done: false }],
    });
    expect(afterCheckpoint({ ...draft, date: "2027-01-01" }, before, task).date).toBe("2027-01-01");
  });
});
