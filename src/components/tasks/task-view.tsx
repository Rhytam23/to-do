"use client";

import { useEffect, useMemo, useState } from "react";
import { useTasks } from "@/hooks/use-tasks";
import { useProjects } from "@/hooks/use-projects";
import { useEditor } from "./editor-context";
import { useToast } from "@/components/ui/toast";
import { EmptyState } from "@/components/ui/empty-state";
import { TaskListSkeleton } from "@/components/ui/skeleton";
import { btnPrimary, inputClass } from "@/components/ui/styles";
import { endOfDay, startOfDay, viewToQuery, VIEW_TITLES } from "@/features/tasks/views";
import { QuickAdd } from "./quick-add";
import { TaskList } from "./task-list";
import type { Task, TaskQuery, TaskSort, ViewKey, Priority } from "@/types/task";

export interface Filters {
  q: string;
  priority: Priority | "";
  tag: string;
  due: "any" | "overdue" | "today" | "next7" | "none";
  sort: TaskSort | "";
}

const EMPTY_FILTERS: Filters = { q: "", priority: "", tag: "", due: "any", sort: "" };

const EMPTY_COPY: Record<string, { title: string; description: string }> = {
  today: { title: "Nothing due today", description: "Enjoy the quiet, or plan ahead in Upcoming." },
  upcoming: { title: "Nothing scheduled", description: "Give a task a due date and it will show up here." },
  all: { title: "No tasks yet", description: "Type above or press Q to add your first task." },
  completed: { title: "Nothing completed yet", description: "Finished tasks collect here." },
  inbox: { title: "Inbox is empty", description: "Tasks without a list land here." },
  list: { title: "This list is empty", description: "Add a task above to get started." },
};

/** Applies the sidebar view and the on-screen filters to one base query. */
export function buildQuery(view: ViewKey, f: Filters, now: Date): TaskQuery {
  const q: TaskQuery = { ...viewToQuery(view, now) };
  if (f.q.trim()) q.q = f.q.trim();
  if (f.priority) q.priority = f.priority;
  if (f.tag) q.tag = f.tag;
  if (f.sort) q.sort = f.sort;
  if (f.due !== "any") {
    delete q.dueFrom;
    delete q.dueTo;
    delete q.noDue;
    if (f.due === "overdue") q.dueTo = new Date(startOfDay(now).getTime() - 1).toISOString();
    if (f.due === "today") {
      q.dueFrom = startOfDay(now).toISOString();
      q.dueTo = endOfDay(now).toISOString();
    }
    if (f.due === "next7") {
      q.dueFrom = startOfDay(now).toISOString();
      q.dueTo = endOfDay(new Date(now.getTime() + 7 * 86_400_000)).toISOString();
    }
    if (f.due === "none") q.noDue = true;
  }
  return q;
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return v;
}

interface Props {
  view: ViewKey;
  /** Used for the page heading when the view is a project. */
  title?: string;
  /** Project id for quick add and new tasks when viewing a list. */
  projectId?: string | null;
}

export function TaskView({ view, title, projectId = null }: Props) {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const debouncedQ = useDebounced(filters.q, 250);
  const [now] = useState(() => new Date());
  const query = useMemo(
    () => buildQuery(view, { ...filters, q: debouncedQ }, now),
    [view, filters, debouncedQ, now],
  );
  const { tasks, error, loading, update, reorder, reload } = useTasks(query);
  const { projects, tags } = useProjects();
  const { openEditor } = useEditor();
  const toast = useToast();

  const projectNames = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const heading = title ?? (view in VIEW_TITLES ? VIEW_TITLES[view as keyof typeof VIEW_TITLES] : "List");
  const filtersActive = Boolean(filters.q || filters.priority || filters.tag || filters.due !== "any");
  const reorderable = query.sort === "manual" && query.status === "open" && !filtersActive;
  const copy = EMPTY_COPY[view] ?? EMPTY_COPY.list;

  async function toggle(task: Task) {
    const completing = !task.completed;
    const snapshot = task;
    try {
      await update(
        task.id,
        { completed: completing },
        { completed: completing, completedAt: completing ? new Date().toISOString() : null },
      );
      toast.notify({
        message: completing ? "Task completed" : "Task reopened",
        actionLabel: "Undo",
        onAction: async () => {
          await update(snapshot.id, {
            completed: snapshot.completed,
            dueAt: snapshot.dueAt,
            reminderAt: snapshot.reminderAt,
          });
        },
      });
    } catch (err) {
      toast.show((err as Error).message);
    }
  }

  async function handleReorder(ids: string[]) {
    try {
      await reorder(ids);
    } catch (err) {
      toast.show((err as Error).message);
    }
  }

  const sortOptions: { value: TaskSort; label: string }[] = [
    { value: "manual", label: "Manual" },
    { value: "due", label: "Due date" },
    { value: "priority", label: "Priority" },
    { value: "created", label: "Newest" },
    { value: "title", label: "Title" },
  ];

  return (
    <div className="settle mx-auto w-full max-w-3xl space-y-5">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-normal tracking-tight text-ink">{heading}</h1>
          {tasks && (
            <p className="mt-1 text-sm text-muted dark:text-muted">
              {view === "today" && <>{now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}, </>}{tasks.length} {tasks.length === 1 ? "task" : "tasks"}
            </p>
          )}
        </div>
        <button type="button" className={btnPrimary} onClick={() => openEditor({ defaults: { projectId } })}>
          New task
        </button>
      </header>

      {view !== "completed" && <QuickAdd projectId={projectId} />}

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter and sort">
        <input
          type="search"
          value={filters.q}
          onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
          onKeyDown={(e) => e.key === "Escape" && setFilters((f) => ({ ...f, q: "" }))}
          placeholder="Search (press /)"
          aria-label="Search tasks"
          data-search
          className={`${inputClass} max-w-xs flex-1 sm:flex-none`}
        />
        <select aria-label="Filter by priority" value={filters.priority} onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value as Priority | "" }))} className={`${inputClass} !w-auto`}>
          <option value="">Any priority</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select aria-label="Filter by tag" value={filters.tag} onChange={(e) => setFilters((f) => ({ ...f, tag: e.target.value }))} className={`${inputClass} !w-auto`}>
          <option value="">Any tag</option>
          {tags.map((t) => (
            <option key={t.name} value={t.name}>#{t.name}</option>
          ))}
        </select>
        <select aria-label="Filter by due date" value={filters.due} onChange={(e) => setFilters((f) => ({ ...f, due: e.target.value as Filters["due"] }))} className={`${inputClass} !w-auto`}>
          <option value="any">Any date</option>
          <option value="overdue">Overdue</option>
          <option value="today">Due today</option>
          <option value="next7">Next 7 days</option>
          <option value="none">No date</option>
        </select>
        <select aria-label="Sort by" value={filters.sort || query.sort || "manual"} onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as TaskSort }))} className={`${inputClass} !w-auto`}>
          {sortOptions.map((o) => (
            <option key={o.value} value={o.value}>Sort: {o.label}</option>
          ))}
        </select>
        {filtersActive && (
          <button type="button" className="text-sm text-accent hover:underline dark:text-accent" onClick={() => setFilters(EMPTY_FILTERS)}>
            Clear filters
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger dark:border-danger/40 dark:bg-danger/15 dark:text-danger">
          <span>{error}</span>
          <button type="button" className="font-medium underline" onClick={() => reload()}>Retry</button>
        </div>
      )}

      {loading && <TaskListSkeleton />}

      {tasks && tasks.length === 0 && (
        filtersActive ? (
          <EmptyState title="No matches" description="Nothing fits these filters. Try clearing them." />
        ) : (
          <EmptyState
            title={copy.title}
            description={copy.description}
            action={view !== "completed" ? <button type="button" className={btnPrimary} onClick={() => openEditor({ defaults: { projectId } })}>Create a task</button> : undefined}
          />
        )
      )}

      {tasks && tasks.length > 0 && (
        <TaskList
          tasks={tasks}
          reorderable={reorderable}
          projectNameById={projectNames}
          showProjectNames={view !== "inbox" && !view.startsWith("project:")}
          onToggle={toggle}
          onOpen={(t) => openEditor({ task: t })}
          onReorder={handleReorder}
        />
      )}
    </div>
  );
}
