"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import { Sheet } from "@/components/ui/sheet";
import { TextArea, TextInput, Field } from "@/components/ui/field";
import { btnDanger, btnGhost, btnPrimary, btnSecondary, inputClass, labelClass } from "@/components/ui/styles";
import { api, ApiError } from "@/lib/http";
import { fromDateTimeInput, fromLocalParts, startOfToday, toDateInput, toDateTimeInput, toTimeInput } from "@/lib/dates";
import { finishInstantForDay } from "@/features/tasks/backdating";
import { emitTasksChanged, useProjects } from "@/hooks/use-projects";
import { useToast } from "@/components/ui/toast";
import { RECURRENCE_LABELS } from "@/features/recurrence/recurrence";
import { PRIORITIES, RECURRENCES, type ChecklistItem, type Priority, type Recurrence, type Task } from "@/types/task";
import { taskCreateSchema } from "@/types/schemas";
import { CategoryPicker } from "@/components/categories/category-picker";
import { CheckpointLog } from "./checkpoint-log";
import { CompletionLabel } from "./completion-label";
import { ProgressControl } from "./progress-control";
import { RepeatHintPanel, useRepeatHint } from "./repeat-hint";
import { dueDayForGap } from "@/features/tasks/repeat";
import { suggestPriority, type PrioritySuggestion } from "@/features/tasks/priority-suggestion";

export interface EditorTarget {
  /** Existing task to edit. Omit to create a new one. */
  task?: Task;
  /** Defaults for a new task (for example the current project or a due date from a view). */
  defaults?: Partial<Pick<Task, "projectId" | "dueAt" | "dueHasTime" | "priority" | "parentId">>;
}

interface Props {
  target: EditorTarget;
  onClose: () => void;
}

interface Draft {
  title: string;
  notes: string;
  date: string;
  time: string;
  /** datetime-local value. Empty means the entry time. */
  startAt: string;
  /** Finish day (YYYY-MM-DD). Only used for completed tasks, to enter a past finish date. */
  finishedOn: string;
  /** null means no priority chosen yet (issue #61). A suggestion may be shown for it. */
  priority: Priority | null;
  projectId: string;
  categoryId: string | null;
  tags: string;
  recurrence: Recurrence | "";
  reminder: string;
  checklist: ChecklistItem[];
  progress: number;
}

export function draftFrom(target: EditorTarget): Draft {
  const t = target.task;
  const d = target.defaults ?? {};
  return {
    title: t?.title ?? "",
    notes: t?.notes ?? "",
    date: toDateInput(t?.dueAt ?? d.dueAt ?? null),
    time: t ? (t.dueHasTime ? toTimeInput(t.dueAt) : "") : d.dueHasTime ? toTimeInput(d.dueAt ?? null) : "",
    startAt: toDateTimeInput(t?.startAt ?? null),
    finishedOn: toDateInput(t?.completedAt ?? null),
    priority: t?.priority ?? d.priority ?? null,
    // New task with no list given: "auto" lets the server place it by title (issue #146).
    projectId: t ? (t.projectId ?? "") : d.projectId === undefined ? "auto" : (d.projectId ?? ""),
    categoryId: t?.category?.id ?? null,
    tags: t?.tags.join(", ") ?? "",
    recurrence: t?.recurrence ?? "",
    reminder: toDateTimeInput(t?.reminderAt ?? null),
    checklist: t?.checklist ?? [],
    progress: t?.progress ?? 0,
  };
}

/** Apply saved progress and any rollover without discarding edits to other fields. */
export function afterCheckpoint(draft: Draft, before: Task, saved: Task): Draft {
  const previous = draftFrom({ task: before });
  const next = draftFrom({ task: saved });
  const keepSchedule = draft.date !== previous.date || draft.time !== previous.time;
  return {
    ...draft,
    progress: next.progress,
    finishedOn: next.finishedOn,
    date: keepSchedule ? draft.date : next.date,
    time: keepSchedule ? draft.time : next.time,
    reminder: draft.reminder === previous.reminder ? next.reminder : draft.reminder,
    checklist: draft.checklist === before.checklist ? next.checklist : draft.checklist,
  };
}

/** Full task editor: every field from the brief, plus subtasks, checklist, progress and archive. */
export function TaskEditor({ target, onClose }: Props) {
  const { projects } = useProjects();
  const toast = useToast();
  const [existing, setExisting] = useState(target.task);
  const categoryLabelId = useId();
  const [draft, setDraft] = useState<Draft>(() => draftFrom(target));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [subtasks, setSubtasks] = useState<Task["subtasks"]>(existing?.subtasks ?? []);
  const [newSubtask, setNewSubtask] = useState("");
  const [newChecklist, setNewChecklist] = useState("");

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));
  const repeatHint = useRepeatHint(draft.title, !existing && !target.defaults?.parentId);
  const suggestion = suggestionFor(draft, new Date());

  const tagPreview = useMemo(
    () => [...new Set(draft.tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))],
    [draft.tags],
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors({});
    const { dueAt, dueHasTime } = fromLocalParts(draft.date, draft.time);
    const payload = {
      timeZone: existing?.timeZone && existing.dueAt === dueAt ? existing.timeZone : Intl.DateTimeFormat().resolvedOptions().timeZone,
      title: draft.title,
      notes: draft.notes,
      // "auto" sends nothing, so the server decides the list. An empty choice is Inbox.
      projectId: draft.projectId === "auto" ? undefined : draft.projectId || null,
      categoryId: draft.categoryId,
      dueAt,
      dueHasTime,
      startAt: fromDateTimeInput(draft.startAt),
      // Blank priority: save the suggestion that was shown, or leave it to the server default (medium).
      priority: draft.priority ?? suggestionFor(draft, new Date())?.priority,
      recurrence: draft.recurrence || null,
      reminderAt: fromDateTimeInput(draft.reminder),
      tags: tagPreview,
      checklist: draft.checklist.map((c) => ({ id: c.id, title: c.title, done: c.done })),
    };

    const parsed = taskCreateSchema.safeParse(payload);
    if (!parsed.success) {
      const fields: Record<string, string> = {};
      for (const issue of parsed.error.issues) fields[String(issue.path[0] ?? "title")] ??= issue.message;
      setErrors(fields);
      return;
    }

    // A back-entered finish date (issue #57). Checked here first so nothing is saved when it is wrong.
    let finishAt: string | null = null;
    // Empty, or the stored day, means no change to the finish date.
    if (
      existing &&
      finishDateApplies(draft) &&
      draft.finishedOn &&
      draft.finishedOn !== toDateInput(existing.completedAt)
    ) {
      const result = finishInstantForDay(
        draft.finishedOn,
        new Date(payload.startAt ?? existing.createdAt),
        new Date(),
      );
      if ("error" in result) {
        setErrors({ completedAt: result.error });
        return;
      }
      finishAt = result.at.toISOString();
    }

    setSaving(true);
    try {
      if (existing) {
        await api(`/api/tasks/${existing.id}`, {
          method: "PATCH",
          body: {
            ...payload,
            progress: draft.progress !== existing.progress || finishAt ? draft.progress : undefined,
            completedAt: finishAt ?? undefined,
          },
        });
        toast.show("Task saved");
      } else {
        await api("/api/tasks", {
          method: "POST",
          body: { ...payload, parentId: target.defaults?.parentId ?? null },
        });
        toast.show(target.defaults?.parentId ? "Subtask added" : "Task created");
      }
      emitTasksChanged();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      else toast.show(err instanceof Error ? err.message : "Could not save the task.");
    } finally {
      setSaving(false);
    }
  }

  /** Archives or restores the task, then closes the editor so the current list refreshes. */
  async function setArchived(archived: boolean) {
    if (!existing) return;
    setSaving(true);
    try {
      await api(`/api/tasks/${existing.id}`, { method: "PATCH", body: { archived } });
      toast.show(archived ? "Task archived" : "Task restored");
      emitTasksChanged();
      onClose();
    } catch (err) {
      toast.show(err instanceof Error ? err.message : "Could not update the task.");
    } finally {
      setSaving(false);
    }
  }

  async function addSubtask() {
    const title = newSubtask.trim();
    if (!existing || !title) return;
    try {
      await api("/api/tasks", { method: "POST", body: { title, parentId: existing.id, priority: "medium" } });
      setNewSubtask("");
      emitTasksChanged();
      const refreshed = await api<{ task: Task }>(`/api/tasks/${existing.id}`);
      setSubtasks(refreshed.task.subtasks);
    } catch (err) {
      toast.show((err as Error).message);
    }
  }

  async function toggleSubtask(id: string, completed: boolean) {
    setSubtasks((list) => list.map((s) => (s.id === id ? { ...s, completed } : s)));
    try {
      await api(`/api/tasks/${id}`, { method: "PATCH", body: { completed } });
      emitTasksChanged();
    } catch {
      toast.show("Could not update the subtask.");
      setSubtasks((list) => list.map((s) => (s.id === id ? { ...s, completed: !completed } : s)));
    }
  }

  async function removeTask() {
    if (!existing) return;
    try {
      await api(`/api/tasks/${existing.id}`, { method: "DELETE" });
      emitTasksChanged();
      toast.notify({
        message: "Task deleted",
        actionLabel: "Undo",
        onAction: async () => {
          await api(`/api/tasks/${existing.id}/restore`, { method: "POST" });
          emitTasksChanged();
        },
      });
      onClose();
    } catch (err) {
      toast.show((err as Error).message);
    }
  }

  const title = existing ? "Edit task" : target.defaults?.parentId ? "New subtask" : "New task";

  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <div className="flex flex-wrap gap-1">
            {existing && (
              <button type="button" onClick={removeTask} className={btnDanger}>
                Delete
              </button>
            )}
            {existing && (existing.archived ? (
              <button type="button" onClick={() => setArchived(false)} disabled={saving} className={btnGhost}>
                Restore
              </button>
            ) : (
              <button type="button" onClick={() => setArchived(true)} disabled={saving} className={btnGhost}>
                Archive
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className={btnSecondary}>
              Cancel
            </button>
            <button type="submit" form="task-form" disabled={saving} className={btnPrimary}>
              {saving ? "Saving…" : existing ? "Save changes" : "Create task"}
            </button>
          </div>
        </>
      }
    >
      {existing && (existing.completed || existing.archived) && (
        <div className="mb-4 flex flex-wrap gap-x-3 text-xs text-muted dark:text-muted">
          {existing.archived && <span className="font-medium">This task is archived.</span>}
          <CompletionLabel task={existing} />
        </div>
      )}

      <form id="task-form" onSubmit={submit} noValidate className="space-y-5">
        <TextInput
          label="Title"
          data-autofocus
          value={draft.title}
          onChange={(e) => set("title", e.target.value)}
          error={errors.title}
          placeholder="What needs doing?"
          maxLength={200}
        />

        {repeatHint && (
          <RepeatHintPanel
            hint={repeatHint}
            onUse={() => {
              set("priority", repeatHint.priority);
              const day = dueDayForGap(repeatHint.deadlineGapDays, new Date());
              if (day) set("date", day);
            }}
          />
        )}

        {!existing && (
          <p className="text-xs text-muted" aria-live="polite">
            {filingSummary({ ...draft, priority: draft.priority ?? suggestion?.priority ?? "medium" })}
          </p>
        )}

        <TextArea
          label="Notes"
          value={draft.notes}
          onChange={(e) => set("notes", e.target.value)}
          error={errors.notes}
          placeholder="Add details, links or context"
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            label="Due date"
            type="date"
            value={draft.date}
            onChange={(e) => set("date", e.target.value)}
            error={errors.dueAt}
          />
          <TextInput
            label="Due time"
            type="time"
            value={draft.time}
            onChange={(e) => set("time", e.target.value)}
            hint={draft.date ? undefined : "Pick a date first"}
          />
        </div>

        <TextInput
          label="Start"
          type="datetime-local"
          value={draft.startAt}
          onChange={(e) => set("startAt", e.target.value)}
          error={errors.startAt}
          hint={draft.startAt ? undefined : "Empty means the time you add the task"}
        />

        {existing && finishDateApplies(draft) && (
          <TextInput
            label="Finished on"
            type="date"
            value={draft.finishedOn}
            onChange={(e) => set("finishedOn", e.target.value)}
            min={toDateInput(fromDateTimeInput(draft.startAt) ?? existing.createdAt)}
            max={toDateInput(new Date().toISOString())}
            error={errors.completedAt}
            hint="Enter a past date if you finished before today."
          />
        )}
        {draft.priority === null && suggestion && (
          <div role="status" className="-mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>Suggested: {suggestion.reason} Saved with this unless you choose another.</span>
            <button type="button" onClick={() => set("priority", suggestion.priority)} className={btnGhost}>
              Use {suggestion.priority}
            </button>
          </div>
        )}
        {draft.priority === null && !suggestion && (
          <p className="-mt-3 text-xs text-muted">No priority chosen. The task is saved as medium.</p>
        )}

        <Field label="Priority" error={errors.priority}>
          {({ id }) => (
            <div id={id} role="radiogroup" aria-label="Priority" className="flex gap-2">
              {PRIORITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  role="radio"
                  aria-checked={draft.priority === p}
                  onClick={() => set("priority", p)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm capitalize transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
                    draft.priority === p
                      ? "border-accent bg-accent-soft font-medium text-accent dark:bg-accent-soft/60 dark:text-accent"
                      : "border-rule text-muted hover:bg-paper dark:border-rule dark:text-muted dark:hover:bg-paper-2"
                  }`}
                >
                  <span className={`mr-2 inline-block h-2 w-2 rounded-full ${priorityDot(p)}`} aria-hidden="true" />
                  {p}
                </button>
              ))}
            </div>
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="List">
            {({ id }) => (
              <select id={id} value={draft.projectId} onChange={(e) => set("projectId", e.target.value)} className={inputClass}>
                {!existing && <option value="auto">Automatic (from the title)</option>}
                <option value="">Inbox</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <div role="group" aria-labelledby={categoryLabelId}>
            <p id={categoryLabelId} className={labelClass}>Category</p>
            <CategoryPicker value={draft.categoryId} onChange={(categoryId) => set("categoryId", categoryId)} />
          </div>
          <Field label="Repeats">
            {({ id }) => (
              <select
                id={id}
                value={draft.recurrence}
                onChange={(e) => set("recurrence", e.target.value as Recurrence | "")}
                className={inputClass}
              >
                <option value="">Does not repeat</option>
                {RECURRENCES.map((r) => (
                  <option key={r} value={r}>
                    {RECURRENCE_LABELS[r]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextInput
            label="Tags"
            value={draft.tags}
            onChange={(e) => set("tags", e.target.value)}
            hint={tagPreview.length ? tagPreview.map((t) => `#${t}`).join("  ") : "Separate with commas"}
            error={errors.tags}
          />
          <TextInput
            label="Reminder"
            type="datetime-local"
            value={draft.reminder}
            onChange={(e) => set("reminder", e.target.value)}
            error={errors.reminderAt}
          />
        </div>

        <fieldset className="space-y-2">
          <legend className="mb-1.5 text-sm font-medium text-ink dark:text-muted">Checklist</legend>
          {draft.checklist.map((item, i) => (
            <div key={item.id ?? `new-${i}`} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={item.done}
                aria-label={`Mark "${item.title}" done`}
                onChange={(e) =>
                  set(
                    "checklist",
                    draft.checklist.map((c, j) => (j === i ? { ...c, done: e.target.checked } : c)),
                  )
                }
                className="h-4 w-4 accent-accent"
              />
              <span className={`flex-1 text-sm ${item.done ? "text-muted line-through" : "text-ink dark:text-ink"}`}>
                {item.title}
              </span>
              <button
                type="button"
                aria-label={`Remove ${item.title}`}
                onClick={() => set("checklist", draft.checklist.filter((_, j) => j !== i))}
                className={btnGhost}
              >
                ✕
              </button>
            </div>
          ))}
          <div className="flex gap-2">
            <input
              value={newChecklist}
              onChange={(e) => setNewChecklist(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  const t = newChecklist.trim();
                  if (t) set("checklist", [...draft.checklist, { id: undefined as unknown as string, title: t, done: false }]);
                  setNewChecklist("");
                }
              }}
              placeholder="Add an item and press Enter"
              aria-label="New checklist item"
              className={inputClass}
            />
          </div>
          {errors.checklist && <p role="alert" className="text-xs text-danger">{errors.checklist}</p>}
        </fieldset>

        {existing && (
          <fieldset className="space-y-2">
            <legend className="mb-1.5 text-sm font-medium text-ink dark:text-muted">Subtasks</legend>
            {subtasks.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={s.completed}
                  onChange={(e) => toggleSubtask(s.id, e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                <span className={s.completed ? "text-muted line-through" : "text-ink dark:text-ink"}>{s.title}</span>
              </label>
            ))}
            <div className="flex gap-2">
              <input
                value={newSubtask}
                onChange={(e) => setNewSubtask(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void addSubtask();
                  }
                }}
                placeholder="Add a subtask and press Enter"
                aria-label="New subtask"
                className={inputClass}
              />
            </div>
          </fieldset>
        )}
      </form>

      {existing && (
        <div className="mt-5 space-y-5 border-t border-rule pt-5 dark:border-rule">
          <ProgressControl value={draft.progress} onChange={(progress) => set("progress", progress)} />
          <CheckpointLog
            taskId={existing.id}
            currentProgress={existing.progress}
            disabled={saving}
            onSaving={setSaving}
            onSaved={(task) => {
              setDraft((current) => afterCheckpoint(current, existing, task));
              setExisting(task);
            }}
          />
        </div>
      )}
    </Sheet>
  );
}

/** The finish date can be entered for a completed, non-recurring task (issue #57). */
function finishDateApplies(draft: Pick<Draft, "progress" | "recurrence">): boolean {
  return !draft.recurrence && draft.progress === 100;
}

/**
 * The suggested priority for a new task that has none chosen (issue #61). Null when an explicit
 * priority is set, or when there is no due date to base it on.
 */
function suggestionFor(draft: Pick<Draft, "priority" | "date" | "time">, now: Date): PrioritySuggestion | null {
  if (draft.priority !== null) return null;
  const { dueAt, dueHasTime } = fromLocalParts(draft.date, draft.time);
  if (!dueAt) return null;
  return suggestPriority({ dueAt: new Date(dueAt), dueHasTime }, now, startOfToday(now));
}

/**
 * A plain-language line under the title for new tasks, so the choices are visible before saving:
 * "Medium priority, due Tue 8 Dec at 18:37." Built from the draft only; nothing is inferred.
 */
function filingSummary(draft: { priority: Priority; date: string; time: string }): string {
  const priority = draft.priority.charAt(0).toUpperCase() + draft.priority.slice(1);
  if (!draft.date) return `${priority} priority, no due date.`;
  const day = new Date(`${draft.date}T00:00:00`);
  if (Number.isNaN(day.getTime())) return `${priority} priority, no due date.`;
  const dayText = day.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  return draft.time
    ? `${priority} priority, due ${dayText} at ${draft.time}.`
    : `${priority} priority, due ${dayText}.`;
}

export function priorityDot(p: Priority): string {
  return p === "high" ? "bg-danger" : p === "medium" ? "bg-amber-600" : "bg-muted";
}
