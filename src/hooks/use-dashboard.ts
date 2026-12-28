"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/http";
import { clientTimeQuery } from "@/features/tasks/client-time";
import { emitTasksChanged } from "./use-projects";
import type { Task } from "@/types/task";

export function useDashboard<T>(endpoint: string, page = 1) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current: AbortController | undefined;
    function load() {
      if (document.hidden) return;
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      api<T>(endpoint + clientTimeQuery() + "&page=" + page, { signal }).then((result) => {
        if (!signal.aborted) { setData(result); setError(null); }
      }).catch((err: Error) => { if (!signal.aborted) setError(err.message); });
    }
    load();
    const timer = window.setInterval(load, 60_000);
    window.addEventListener("tasks:changed", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      current?.abort();
      window.clearInterval(timer);
      window.removeEventListener("tasks:changed", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [endpoint, page]);

  async function toggle(task: Task) {
    try {
      await api("/api/tasks/" + task.id, { method: "PATCH", body: { completed: !task.completed } });
      emitTasksChanged();
    } catch (err) { setError((err as Error).message); }
  }
  return { data, error, toggle };
}
