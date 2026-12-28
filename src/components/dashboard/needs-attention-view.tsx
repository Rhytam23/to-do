"use client";

import { useState } from "react";
import { useDashboard } from "@/hooks/use-dashboard";
import type { Task } from "@/types/task";
import { EditorProvider } from "@/components/tasks/editor-context";
import { TaskItem } from "@/components/tasks/task-item";
import { useEditor } from "@/components/tasks/editor-context";

/** Open tasks that are overdue. The client sends its own clock so "overdue" follows local time. */
export function NeedsAttentionView() {
  return (
    <EditorProvider>
      <Inner />
    </EditorProvider>
  );
}

function Inner() {
  const { openEditor } = useEditor();
  const [page, setPage] = useState(1);
  const { data, error, toggle } = useDashboard<{ tasks: Task[]; total: number; page: number }>(
    "/api/dashboard/needs-attention", page,
  );
  const tasks = data?.page === page ? data.tasks : null;

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8">
      <h1 className="mb-6 font-display text-3xl text-ink">Needs attention</h1>
      {error && <p role="alert" className="mb-6 text-sm text-danger">{error}</p>}
      {data && (page > 1 || data.total > 200) && (
        <nav aria-label="Overdue pages" className="flex gap-4 text-sm">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          Page {page} of {Math.max(1, Math.ceil(data.total / 200))}
          <button disabled={page * 200 >= data.total} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
      {tasks && page === 1 && tasks.length === 0 && <p className="text-sm text-muted">Nothing is overdue.</p>}
      {tasks && tasks.length > 0 && (
        <ul>
          {tasks.map((task) => (
            <TaskItem key={task.id} task={task} onToggle={toggle} onOpen={(t) => openEditor({ task: t })} />
          ))}
        </ul>
      )}
    </div>
  );
}
