"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, toQueryString } from "@/lib/http";
import { emitTasksChanged } from "@/hooks/use-projects";
import type { Task, TaskQuery } from "@/types/task";
import type { TaskUpdateInput } from "@/types/schemas";

/** Does a task still belong in a list built from this query? Used for optimistic removal. */
export function stillInView(task: Task, query: TaskQuery): boolean {
  if (query.status === "completed" && !task.completed) return false;
  if (query.status === "open" && task.completed) return false;
  if (query.projectId === "none" && task.projectId !== null) return false;
  if (query.projectId && query.projectId !== "none" && task.projectId !== query.projectId) return false;
  if (Boolean(query.archived) !== Boolean(task.archived)) return false;
  if (query.categoryId && task.category?.id !== query.categoryId) return false;
  return true;
}

/**
 * Loads tasks for a query and exposes mutations with optimistic updates.
 * The UI changes immediately; the server call runs in the background and the list
 * rolls back (by reloading) if it fails.
 */
export function useTasks(query: TaskQuery) {
  const key = JSON.stringify(query);
  const [tasks, setTasks] = useState<Task[] | null>(null);
  const [truncated, setTruncated] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestCounter = useRef(0);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const id = ++requestCounter.current;
      try {
        const q = JSON.parse(key) as TaskQuery;
        const res = await api<{ tasks: Task[]; truncated?: boolean }>(`/api/tasks${toQueryString(toParams(q))}`, { signal });
        if (id !== requestCounter.current) return; // a newer request has started
        setTasks(res.tasks);
        setTruncated(res.truncated ?? false);
        setError(null);
      } catch (err) {
        if (id !== requestCounter.current || (err as Error).name === "AbortError") return;
        setError((err as Error).message);
      }
    },
    [key],
  );

  useEffect(() => {
    const controller = new AbortController();
    const initial = window.setTimeout(() => void load(controller.signal), 0);
    const onChange = () => void load();
    window.addEventListener("tasks:changed", onChange);
    return () => {
      window.clearTimeout(initial);
      controller.abort();
      window.removeEventListener("tasks:changed", onChange);
    };
  }, [key, load]);

  const queryRef = useRef(query);
  useEffect(() => { queryRef.current = query; }, [query]);

  const replaceLocal = useCallback((task: Task) => {
    setTasks((list) => {
      if (!list) return list;
      if (!stillInView(task, queryRef.current)) return list.filter((t) => t.id !== task.id);
      return list.map((t) => (t.id === task.id ? task : t));
    });
  }, []);

  /** Updates a task. Returns the saved task, or throws after rolling back. */
  const update = useCallback(
    async (id: string, patch: TaskUpdateInput, optimistic?: Partial<Task>): Promise<Task> => {
      setTasks((list) => {
        if (!list) return list;
        const next = list.map((t) => (t.id === id ? { ...t, ...optimistic } : t));
        return optimistic && "completed" in optimistic
          ? next.filter((t) => t.id !== id || stillInView({ ...t, ...optimistic } as Task, queryRef.current))
          : next;
      });
      try {
        const res = await api<{ task: Task }>(`/api/tasks/${id}`, { method: "PATCH", body: patch });
        replaceLocal(res.task);
        emitTasksChanged();
        return res.task;
      } catch (err) {
        await load();
        throw err;
      }
    },
    [load, replaceLocal],
  );

  const remove = useCallback(
    async (id: string) => {
      setTasks((list) => list?.filter((t) => t.id !== id) ?? list);
      try {
        await api(`/api/tasks/${id}`, { method: "DELETE" });
        emitTasksChanged();
      } catch (err) {
        await load();
        throw err;
      }
    },
    [load],
  );

  const restore = useCallback(async (id: string) => {
    await api(`/api/tasks/${id}/restore`, { method: "POST" });
    emitTasksChanged();
  }, []);

  const reorder = useCallback(
    async (orderedIds: string[]) => {
      setTasks((list) => {
        if (!list) return list;
        const byId = new Map(list.map((t) => [t.id, t]));
        const reordered = orderedIds.map((id, index) => ({ ...byId.get(id)!, position: index }));
        const rest = list.filter((t) => !orderedIds.includes(t.id));
        return [...reordered, ...rest];
      });
      try {
        await api("/api/tasks/reorder", { method: "POST", body: { ids: orderedIds } });
      } catch (err) {
        await load();
        throw err;
      }
    },
    [load],
  );

  const reload = useCallback(() => load(), [load]);

  return useMemo(
    () => ({ tasks, truncated, error, loading: tasks === null && error === null, update, remove, restore, reorder, reload, replaceLocal }),
    [tasks, truncated, error, update, remove, restore, reorder, reload, replaceLocal],
  );
}

/** Maps a TaskQuery to the API's query-string parameters. */
function toParams(q: TaskQuery): Record<string, string | boolean | undefined> {
  return {
    page: q.page?.toString(),
    status: q.status,
    projectId: q.projectId,
    q: q.q,
    priority: q.priority,
    tag: q.tag,
    dueFrom: q.dueFrom,
    dueTo: q.dueTo,
    overdueNow: q.overdueNow,
    overdueDayStart: q.overdueDayStart,
    noDue: q.noDue ? "true" : undefined,
    sort: q.sort,
    archived: q.archived ? "true" : undefined,
    categoryId: q.categoryId,
  };
}
