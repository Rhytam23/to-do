import type { Metadata } from "next";
import { TaskView } from "@/components/tasks/task-view";

export const metadata: Metadata = { title: "All tasks" };

export default function Page() {
  return <TaskView view="all" />;
}
