"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { formatDue } from "@/lib/dates";
import { RECURRENCE_LABELS } from "@/features/recurrence/recurrence";
import type { Task } from "@/types/task";
import { priorityDot } from "./task-editor";
import { CompletionLabel } from "./completion-label";

interface Props {
  task: Task;
  draggable?: boolean;
  showProject?: string | null;
  /** Optional short explanation, used by the home Do first order. */
  reason?: string;
  onToggle: (task: Task) => void;
  onOpen: (task: Task) => void;
}

/** One row in a task list. Pass `draggable` to enable reordering via the handle or keyboard. */
export function TaskItem({ task, draggable = false, showProject, reason, onToggle, onOpen }: Props) {
  const sortable = useSortable({ id: task.id, disabled: !draggable });
  const style = draggable
    ? { transform: CSS.Transform.toString(sortable.transform), transition: sortable.transition }
    : undefined;
  const due = formatDue(task.dueAt, task.dueHasTime);
  const doneSubtasks = task.subtasks.filter((s) => s.completed).length;
  const doneChecklist = task.checklist.filter((c) => c.done).length;

  return (
    <li
      ref={draggable ? sortable.setNodeRef : undefined}
      style={style}
      className={`group flex items-start gap-3 border-b border-rule py-3.5 transition-[opacity,background-color] duration-200 hover:bg-paper-2/60 ${
        sortable.isDragging ? "rounded-md bg-surface opacity-90 shadow-lg" : ""
      } ${task.completed ? "opacity-60" : ""}`}
    >
      {draggable && (
        <button
          type="button"
          aria-label={`Reorder ${task.title}. Use arrow keys after pressing space.`}
          className="mt-0.5 cursor-grab touch-none rounded p-0.5 text-muted hover:text-muted focus-visible:outline-2 focus-visible:outline-accent active:cursor-grabbing dark:text-muted dark:hover:text-muted"
          {...sortable.attributes}
          {...sortable.listeners}
        >
          <svg width="14" height="18" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true">
            <circle cx="2" cy="3" r="1.5" /><circle cx="8" cy="3" r="1.5" />
            <circle cx="2" cy="8" r="1.5" /><circle cx="8" cy="8" r="1.5" />
            <circle cx="2" cy="13" r="1.5" /><circle cx="8" cy="13" r="1.5" />
          </svg>
        </button>
      )}

      <input
        type="checkbox"
        checked={task.completed}
        onChange={() => onToggle(task)}
        aria-label={`Mark "${task.title}" ${task.completed ? "as not done" : "as done"}`}
        className="mt-1 h-[18px] w-[18px] shrink-0 cursor-pointer rounded-full accent-accent"
      />

      <button
        type="button"
        onClick={() => onOpen(task)}
        className="min-w-0 flex-1 rounded-md text-left focus-visible:outline-2 focus-visible:outline-accent"
      >
        <span className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className={`inline-block h-2 w-2 shrink-0 rounded-full ${priorityDot(task.priority)}`}
          />
          <span
            className={`truncate text-sm font-medium transition-colors ${
              task.completed ? "text-muted line-through dark:text-muted" : "text-ink dark:text-ink"
            }`}
          >
            {task.title}
          </span>
        </span>

        {task.progress > 0 && task.progress < 100 && (
          <span aria-hidden="true" className="mt-2 block h-[3px] w-full overflow-hidden bg-rule">
            <span className="block h-full bg-accent" style={{ width: `${task.progress}%` }} />
          </span>
        )}

        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums text-muted dark:text-muted">
          {due && (
            <span
              className={
                due.tone === "overdue"
                  ? "font-medium text-danger dark:text-danger"
                  : due.tone === "today"
                    ? "font-medium text-accent dark:text-accent"
                    : ""
              }
            >
              {due.label}
            </span>
          )}
          {task.recurrence && (
            <span title={RECURRENCE_LABELS[task.recurrence]} className="inline-flex items-center gap-1">
              <span aria-hidden="true">↻</span>
              <span className="sr-only">{RECURRENCE_LABELS[task.recurrence]}</span>
            </span>
          )}
          <CompletionLabel task={task} />
          {task.progress > 0 && task.progress < 100 && <span>{task.progress}% done</span>}
          {task.archived && <span>Archived</span>}
          {task.reminderAt && !task.completed && <span>Reminder set</span>}
          {task.subtasks.length > 0 && <span>{doneSubtasks}/{task.subtasks.length} subtasks</span>}
          {task.checklist.length > 0 && <span>☑ {doneChecklist}/{task.checklist.length}</span>}
          {showProject && <span>{showProject}</span>}
          {task.tags.map((t) => (
            <span key={t} className="rounded-full bg-paper-2 px-2 py-0.5 text-[11px] text-muted dark:bg-paper-2 dark:text-muted">
              #{t}
            </span>
          ))}
        </span>
        {reason && <span className="mt-1 block text-xs text-muted dark:text-muted">{reason}</span>}
      </button>
    </li>
  );
}
