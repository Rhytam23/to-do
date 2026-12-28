import type { TaskUpdateInput } from "@/types/schemas";
import type { Task } from "@/types/task";

/** Undo the toggle using the previous progress, without resetting unrelated fields. */
export function undoToggle(task: Task): TaskUpdateInput {
  if (task.completed) {
    return task.completedAt && !task.recurrence
      ? { progress: 100, completedAt: task.completedAt }
      : { progress: 100 };
  }
  if (!task.recurrence || !task.dueAt) return { progress: task.progress };

  // Completing a dated repeat advances its schedule and clears the checklist.
  return {
    progress: task.progress,
    dueAt: task.dueAt,
    reminderAt: task.reminderAt,
    checklist: task.checklist,
  };
}
