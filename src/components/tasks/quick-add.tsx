"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { parseQuickAdd } from "@/features/quick-add/parse";
import { formatDue, startOfToday } from "@/lib/dates";
import { quickAddSuggestions } from "@/features/quick-add/suggestions";
import { api } from "@/lib/http";
import { emitTasksChanged, useProjects } from "@/hooks/use-projects";
import { useToast } from "@/components/ui/toast";
import { btnPrimary } from "@/components/ui/styles";
import { RECURRENCE_LABELS } from "@/features/recurrence/recurrence";
import { priorityDot } from "./task-editor";
import type { Task } from "@/types/task";

interface Props {
  /** Project the view is showing, so new tasks land there. */
  projectId?: string | null;
}

function isTyping(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (el as HTMLElement).isContentEditable;
}

/**
 * Quick add: type "Pay rent tomorrow 5pm !high #bills" and press Enter.
 * Press "q" anywhere (outside a field or dialog) to jump here.
 */
export function QuickAdd({ projectId }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { projects } = useProjects();
  const toast = useToast();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "q" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(document.activeElement) || document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const preview = useMemo(() => (text.trim() ? parseQuickAdd(text) : null), [text]);
  const previewProject = preview?.projectName
    ? projects.find((p) => p.name.toLowerCase() === preview.projectName!.toLowerCase())
    : null;

  // What the server will decide for this text, shown with its reason. Confidence is never shown.
  const suggestions = useMemo(
    () =>
      preview
        ? quickAddSuggestions(
            { title: preview.title, dueAt: preview.dueAt, dueHasTime: preview.dueHasTime, priority: preview.priority },
            { listChosen: !!previewProject || projectId !== undefined, now: new Date(), dayStart: startOfToday() },
          )
        : {},
    [preview, previewProject, projectId],
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!preview || busy) return;
    setBusy(true);
    try {
      const body = {
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        title: preview.title,
        dueAt: preview.dueAt ? preview.dueAt.toISOString() : null,
        dueHasTime: preview.dueHasTime,
        // No priority typed: the server suggests one from the due date (issue #146).
        priority: preview.priority ?? undefined,
        recurrence: preview.recurrence,
        tags: preview.tags,
        // Undefined = no list chosen, so the server places the task by its title (issue #146).
        projectId: previewProject?.id ?? projectId,
      };
      const res = await api<{ task: Task }>("/api/tasks", { method: "POST", body });
      setText("");
      toast.show(`Added “${res.task.title}”`);
      emitTasksChanged();
    } catch (err) {
      toast.show((err as Error).message);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2" role="search" aria-label="Quick add task">
      <div className="flex gap-2">
        <label htmlFor="quick-add" className="sr-only">
          Quick add task
        </label>
        <div className="relative flex-1">
          <span aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-accent">
            +
          </span>
          <input
            id="quick-add"
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder='Add a task… e.g. "Pay rent tomorrow 5pm !high"'
            autoComplete="off"
            className="w-full rounded-none border-0 border-b-2 border-rule bg-transparent px-0 pl-7 pr-12 py-2.5 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-0"
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-rule px-1.5 text-[11px] text-muted sm:block dark:border-rule">
            Q
          </kbd>
        </div>
        <button type="submit" disabled={!preview || busy} className={btnPrimary}>
          Add
        </button>
      </div>

      {preview && (
        <div aria-live="polite" className="space-y-2 rounded-sm border border-rule bg-surface px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="text-ink dark:text-ink">“{preview.title}”</span>
          {preview.dueAt && (
            <span className="rounded-sm bg-accent-soft px-2 py-0.5 text-accent tabular-nums">
              {formatDue(preview.dueAt.toISOString(), preview.dueHasTime)?.label}
            </span>
          )}
          {preview.priority && (
            <span className="inline-flex items-center gap-1.5 rounded-sm bg-surface px-2 py-0.5 capitalize ring-1 ring-rule">
              <span className={`h-1.5 w-1.5 rounded-full ${priorityDot(preview.priority)}`} aria-hidden="true" />
              {preview.priority}
            </span>
          )}
          {preview.recurrence && (
            <span className="rounded-sm bg-surface px-2 py-0.5 ring-1 ring-rule">{RECURRENCE_LABELS[preview.recurrence]}</span>
          )}
          {preview.tags.map((t) => (
            <span key={t} className="rounded-full bg-paper-2 px-2 py-0.5">#{t}</span>
          ))}
          {preview.projectName && (
            <span className="rounded-sm bg-surface px-2 py-0.5 ring-1 ring-rule">
              {previewProject ? `@${previewProject.name}` : `@${preview.projectName} (not found, will use current list)`}
            </span>
          )}
          </div>

          {(suggestions.list || suggestions.priority) && (
            <ul aria-label="Suggestions" className="space-y-1 border-t border-rule pt-2 text-xs text-muted">
              {suggestions.priority && (
                <li>
                  <span className="font-medium text-ink">Priority {suggestions.priority.value}.</span>{" "}
                  {suggestions.priority.reason}
                </li>
              )}
              {suggestions.list && (
                <li>
                  <span className="font-medium text-ink">List {suggestions.list.name}.</span>{" "}
                  {suggestions.list.reason}
                </li>
              )}
              <li className="opacity-75">Saved this way unless you change it later.</li>
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
