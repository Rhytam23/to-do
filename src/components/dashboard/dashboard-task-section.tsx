"use client";

import Link from "next/link";
import { TaskItem } from "@/components/tasks/task-item";
import { useEditor } from "@/components/tasks/editor-context";
import type { Task } from "@/types/task";

/** A titled list on the dashboard. Shows its total and a "View all" link. Hides itself when hideWhenEmpty is set and total is 0. */
export function DashboardTaskSection({
  title,
  total,
  tasks,
  viewAllHref,
  emptyText,
  hideWhenEmpty = false,
  reasons,
  onToggle,
}: {
  title: string;
  total: number;
  tasks: Task[];
  viewAllHref: string;
  emptyText: string;
  hideWhenEmpty?: boolean;
  /** Optional short reason per task id, used by the Do first section. */
  reasons?: Record<string, string>;
  onToggle: (task: Task) => void;
}) {
  const { openEditor } = useEditor();
  if (hideWhenEmpty && total === 0) return null;

  return (
    <section aria-labelledby={`dash-${viewAllHref.slice(1)}`} className="mb-10">
      <header className="mb-2 flex items-baseline justify-between gap-4 border-b border-rule pb-2">
        <h2 id={`dash-${viewAllHref.slice(1)}`} className="font-display text-xl text-ink">
          {title} <span className="ml-1 text-sm text-muted">({total})</span>
        </h2>
        <Link href={viewAllHref} className="text-sm font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent">
          View all
        </Link>
      </header>
      {tasks.length === 0 ? (
        <p className="py-4 text-sm text-muted">{emptyText}</p>
      ) : (
        <ul>
          {tasks.map((task) => (
            <TaskItem
              key={task.id}
              task={task}
              reason={reasons?.[task.id]}
              onToggle={onToggle}
              onOpen={(t) => openEditor({ task: t })}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
