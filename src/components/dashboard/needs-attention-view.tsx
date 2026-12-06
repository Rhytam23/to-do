"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/http";
import { clientTimeQuery } from "@/features/tasks/client-time";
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
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    return api<{ total: number; tasks: Task[] }>(`/api/dashboard/needs-attention${clientTimeQuery()}`)
      .then((res) => {
        setTasks(res.tasks);
        setError(null);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  useEffect(() => {
    let active = true;
    api<{ total: number; tasks: Task[] }>(`/api/dashboard/needs-attention${clientTimeQuery()}`)
      .then((res) => {
        if (active) setTasks(res.tasks);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  async function toggle(task: Task) {
    await api(`/api/tasks/${task.id}`, { method: "PATCH", body: { completed: !task.completed } });
    void load();
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8">
      <h1 className="mb-6 font-display text-3xl text-ink">Needs attention</h1>
      {error && <p role="alert" className="mb-6 text-sm text-danger">{error}</p>}
      {tasks && tasks.length === 0 && <p className="text-sm text-muted">Nothing is overdue.</p>}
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
