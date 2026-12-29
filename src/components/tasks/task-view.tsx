"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTasks } from "@/hooks/use-tasks";
import { useProjects } from "@/hooks/use-projects";
import { useCategories } from "@/hooks/use-categories";
import { useEditor } from "./editor-context";
import { useToast } from "@/components/ui/toast";
import { EmptyState } from "@/components/ui/empty-state";
import { TaskListSkeleton } from "@/components/ui/skeleton";
import { btnPrimary, inputClass } from "@/components/ui/styles";
import { useClock } from "@/hooks/use-clock";
import { VIEW_TITLES } from "@/features/tasks/views";
import { undoToggle } from "@/features/tasks/undo";
import { buildQuery, EMPTY_FILTERS, type Filters } from "@/features/tasks/query";
import { groupTodayTasks, groupUpcomingTasks } from "@/features/tasks/group";
import { QuickAdd } from "./quick-add";
import { TaskList } from "./task-list";
import type { Task, TaskSort, ViewKey, Priority } from "@/types/task";

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(id);
  }, [value, ms]);
  return v;
}

const EMPTY_COPY: Record<string, { title: string; description: string }> = {
  today: { title: "Nothing due today", description: "Enjoy the quiet, or plan ahead in Upcoming." },
  upcoming: { title: "Nothing scheduled", description: "Give a task a due date and it will show up here." },
  all: { title: "No tasks yet", description: "Type above or press Q to add your first task." },
  completed: { title: "Nothing completed yet", description: "Finished tasks collect here." },
  inbox: { title: "Inbox is empty", description: "Tasks without a list land here." },
  archived: { title: "Nothing archived", description: "Archive a task from its editor to tuck it away. Restore it from here any time." },
  list: { title: "This list is empty", description: "Add a task above to get started." },
};

/** Removes ?tag= from the address bar without a navigation, keeping any other parameters. */
function removeTagFromUrl() {
  const params = new URLSearchParams(window.location.search);
  if (!params.has("tag")) return;
  params.delete("tag");
  const qs = params.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
}

interface Props {
  view: ViewKey;
  /** Used for the page heading when the view is a project. */
  title?: string;
  /** Project id for quick add and new tasks when viewing a list. */
  projectId?: string | null;
}

/**
 * Entry point for every task view. Reads ?tag= from the URL, so sidebar tag chips can link to
 * /all?tag=name. The Suspense boundary is required because useSearchParams is read during render.
 */
export function TaskView(props: Props) {
  return (
    <Suspense fallback={<TaskListSkeleton />}>
      <TaskViewFromUrl {...props} />
    </Suspense>
  );
}

function TaskViewFromUrl(props: Props) {
  const searchParams = useSearchParams();
  const urlTag = searchParams.get("tag")?.trim() || null;
  return <TaskViewBody {...props} urlTag={urlTag} />;
}

function TaskViewBody({ view, title, projectId = null, urlTag }: Props & { urlTag: string | null }) {
  // Only the Inbox view means "Inbox" for a new task. Other views leave the list to the server (#146).
  const newTaskList = view === "inbox" ? null : projectId ?? undefined;
  const [filters, setFilters] = useState<Filters>(() => ({ ...EMPTY_FILTERS, tag: urlTag ?? "" }));
  const [seenTag, setSeenTag] = useState<string | null>(urlTag);
  if (urlTag !== seenTag) {
    // The URL's tag changed while this view stayed mounted (another sidebar chip was clicked).
    setSeenTag(urlTag);
    setFilters((f) => ({ ...f, tag: urlTag ?? "" }));
  }

  const debouncedQ = useDebounced(filters.q, 250);
  const now = useClock();
  const baseQuery = useMemo(
    () => buildQuery(view, { ...filters, q: debouncedQ }, now),
    [view, filters, debouncedQ, now],
  );
  const filterKey = JSON.stringify({ view, filters, debouncedQ });
  const [paging, setPaging] = useState({ filterKey, page: 1 });
  if (paging.filterKey !== filterKey) setPaging({ filterKey, page: 1 });
  const page = paging.filterKey === filterKey ? paging.page : 1;
  const query = { ...baseQuery, page };
  const { tasks, truncated, error, loading, update, reorder, reload } = useTasks(query);
  const { projects, tags } = useProjects();
  const { categories } = useCategories();
  const { openEditor } = useEditor();
  const toast = useToast();

  const projectNames = useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const heading = title ?? (view in VIEW_TITLES ? VIEW_TITLES[view as keyof typeof VIEW_TITLES] : "List");
  const isArchived = view === "archived";
  const filtersActive = Boolean(
    filters.q || filters.priority || filters.tag || filters.categoryId || filters.due !== "any",
  );
  const reorderable = query.sort === "manual" && query.status === "open" && !filtersActive;
  // Drag-and-drop needs one flat list, so the Today and Upcoming groups only show when not reordering.
  const grouped = !reorderable && (view === "today" || view === "upcoming");
  const groups = useMemo(() => {
    if (!tasks || !grouped) return [];
    return view === "today" ? groupTodayTasks(tasks, now) : groupUpcomingTasks(tasks, now);
  }, [tasks, grouped, view, now]);
  const copy = EMPTY_COPY[view] ?? EMPTY_COPY.list;

  function clearTagFilter() {
    setFilters((f) => ({ ...f, tag: "" }));
    removeTagFromUrl();
  }

  function clearAllFilters() {
    setFilters(EMPTY_FILTERS);
    removeTagFromUrl();
  }

  async function toggle(task: Task) {
    const completing = !task.completed;
    const snapshot = task;
    try {
      const saved = await update(
        task.id,
        { completed: completing },
        { completed: completing, completedAt: completing ? new Date().toISOString() : null },
      );
      toast.notify({
        message: completing ? "Task completed" : "Task reopened",
        actionLabel: "Undo",
        onAction: async () => {
          try {
            await update(snapshot.id, {
              ...undoToggle(snapshot),
              undoOccurrence: snapshot.recurrence && snapshot.dueAt && completing ? saved.updatedAt : undefined,
            });
          } catch (err) {
            toast.show((err as Error).message);
          }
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

  const listProps = {
    projectNameById: projectNames,
    showProjectNames: view !== "inbox" && !view.startsWith("project:"),
    onToggle: toggle,
    onOpen: (t: Task) => openEditor({ task: t }),
    onReorder: handleReorder,
  };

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
        {!isArchived && (
          <button type="button" className={btnPrimary} onClick={() => openEditor({ defaults: { projectId: newTaskList } })}>
            New task
          </button>
        )}
      </header>

      {view !== "completed" && !isArchived && <QuickAdd projectId={newTaskList} />}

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
        {categories && categories.length > 0 && (
          <select aria-label="Filter by category" value={filters.categoryId} onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value }))} className={`${inputClass} !w-auto`}>
            <option value="">Any category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        )}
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
        {filters.tag && (
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft py-1 pl-3 pr-1 text-sm text-accent dark:bg-accent-soft/60 dark:text-accent">
            #{filters.tag}
            <button
              type="button"
              onClick={clearTagFilter}
              aria-label={`Clear tag filter #${filters.tag}`}
              className="rounded-full px-1.5 text-accent hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-accent"
            >
              ✕
            </button>
          </span>
        )}
        {filtersActive && (
          <button type="button" className="text-sm text-accent hover:underline dark:text-accent" onClick={clearAllFilters}>
            Clear filters
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-sm border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger dark:border-danger/40 dark:bg-danger/15 dark:text-danger">
          <span>{error}</span>
          <button type="button" className="font-medium underline" onClick={() => reload()}>Retry</button>
        </div>
      )}

      {tasks && (truncated || page > 1) && (
        <nav aria-label="Task pages" className="flex items-center gap-3 text-sm">
          <button className={btnPrimary} disabled={page === 1} onClick={() => setPaging({ filterKey, page: page - 1 })}>Previous</button>
          Page {page}
          <button className={btnPrimary} disabled={!truncated} onClick={() => setPaging({ filterKey, page: page + 1 })}>Next</button>
        </nav>
      )}

      {loading && <TaskListSkeleton />}

      {tasks && tasks.length === 0 && (
        filtersActive ? (
          <EmptyState title="No matches" description="Nothing fits these filters. Try clearing them." />
        ) : (
          <EmptyState
            title={copy.title}
            description={copy.description}
            action={
              view !== "completed" && !isArchived ? (
                <button type="button" className={btnPrimary} onClick={() => openEditor({ defaults: { projectId: newTaskList } })}>Create a task</button>
              ) : undefined
            }
          />
        )
      )}

      {tasks && tasks.length > 0 && !grouped && (
        <TaskList tasks={tasks} reorderable={reorderable} {...listProps} />
      )}

      {tasks && tasks.length > 0 && grouped && (
        <div className="space-y-6">
          {groups.map((group) => {
            const headingId = `${view}-group-${group.key}`;
            return (
              <section key={group.key} aria-labelledby={headingId}>
                <h2
                  id={headingId}
                  className={`mb-2 flex items-center gap-2 text-sm font-semibold ${
                    group.key === "overdue" ? "text-danger dark:text-danger" : "text-muted dark:text-muted"
                  }`}
                >
                  {group.title}
                  <span className="font-normal">{group.tasks.length}</span>
                </h2>
                <TaskList tasks={group.tasks} reorderable={false} {...listProps} />
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
