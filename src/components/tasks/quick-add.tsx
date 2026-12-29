"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { parseQuickAdd } from "@/features/quick-add/parse";
import { formatDue, startOfToday } from "@/lib/dates";
import {
  quickAddSuggestions,
  resolvedChoices,
  type SuggestionDecision,
  type SuggestionDecisions,
} from "@/features/quick-add/suggestions";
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

/** One suggestion: what it is, why, and whether to keep it. Kept is the default. */
function SuggestionRow({
  label,
  reason,
  decision,
  onDecide,
  dismissedNote,
}: {
  label: string;
  reason: string;
  decision: SuggestionDecision | undefined;
  onDecide: (d: SuggestionDecision) => void;
  dismissedNote?: string;
}) {
  const kept = decision !== "dismissed";
  const chip = "rounded-sm px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <div className="min-w-0 flex-1">
        <span className="font-medium text-ink">{label}</span>{" "}
        <span className={kept ? "" : "line-through opacity-70"}>{reason}</span>
        {!kept && dismissedNote && <span className="ml-1 text-muted">{dismissedNote}.</span>}
      </div>
      <div role="group" aria-label={`${label}: keep or dismiss`} className="flex gap-1">
        <button
          type="button"
          aria-pressed={kept}
          onClick={() => onDecide("accepted")}
          className={`${chip} ${kept ? "bg-accent-soft text-accent" : "text-muted hover:bg-paper-2 hover:text-ink"}`}
        >
          Keep
        </button>
        <button
          type="button"
          aria-pressed={!kept}
          onClick={() => onDecide("dismissed")}
          className={`${chip} ${!kept ? "bg-accent-soft text-accent" : "text-muted hover:bg-paper-2 hover:text-ink"}`}
        >
          Dismiss
        </button>
      </div>
    </li>
  );
}

/**
 * Quick add: type "Pay rent tomorrow 5pm !high #bills" and press Enter.
 * Press "q" anywhere (outside a field or dialog) to jump here.
 */
export function QuickAdd({ projectId }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [decisions, setDecisions] = useState<SuggestionDecisions>({});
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

  function decide(kind: keyof SuggestionDecisions, value: SuggestionDecision) {
    setDecisions((d) => ({ ...d, [kind]: value }));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!preview || busy) return;
    setBusy(true);
    try {
      const choice = resolvedChoices(preview.priority, suggestions, decisions);
      const body = {
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        title: preview.title,
        dueAt: preview.dueAt ? preview.dueAt.toISOString() : null,
        dueHasTime: preview.dueHasTime,
        // Kept suggestions are sent as shown; a dismissed priority falls back to medium.
        priority: choice.priority,
        recurrence: preview.recurrence,
        tags: preview.tags,
        // A dismissed list suggestion is Inbox (null). Otherwise the chosen list, or undefined so the
        // server places the task by its title (issue #146).
        projectId: choice.projectId !== undefined ? choice.projectId : (previewProject?.id ?? projectId),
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
            onChange={(e) => {
              setText(e.target.value);
              setDecisions({}); // a new text starts with every suggestion in use again
            }}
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
            <ul aria-label="Suggestions" className="divide-y divide-rule border-t border-rule pt-1 text-xs text-muted">
              {suggestions.priority && (
                <SuggestionRow
                  label={`Priority ${suggestions.priority.value}`}
                  reason={suggestions.priority.reason}
                  decision={decisions.priority}
                  onDecide={(d) => decide("priority", d)}
                  dismissedNote="Will be medium"
                />
              )}
              {suggestions.list && (
                <SuggestionRow
                  label={`List ${suggestions.list.name}`}
                  reason={suggestions.list.reason}
                  decision={decisions.list}
                  onDecide={(d) => decide("list", d)}
                  dismissedNote="Will go to Inbox"
                />
              )}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
