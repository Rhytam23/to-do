import type { Task } from "@/types/task";

/** "Completed on time" or "Completed late". Shows nothing for open tasks. Uses the server's value. */
export function CompletionLabel({ task }: { task: Pick<Task, "completed" | "completionLabel"> }) {
  if (!task.completed || !task.completionLabel) return null;
  return <span>{task.completionLabel === "on_time" ? "Completed on time" : "Completed late"}</span>;
}
