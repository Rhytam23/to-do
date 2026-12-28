"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/http";
import { TextInput } from "@/components/ui/field";
import { btnPrimary, btnSecondary } from "@/components/ui/styles";
import { canChangeProgress } from "@/features/teams/roles";
import { fromDateInputValue, formatDay } from "@/features/teams/dates";
import type { Task } from "@/types/task";
import type { TeamMember } from "@/types/team";
import { errorMessage, roleLabel, sectionClass, sectionTitleClass, selectClass, smallButtonClass } from "./shared";

interface TeamTasksProps {
  teamId: string;
  tasks: Task[];
  members: TeamMember[];
  viewerUserId: string;
  isLead: boolean;
  truncated?: boolean;
  onChanged: () => Promise<void>;
}

/** Team tasks. Any member can add one. Only the assignee changes progress; only the Lead reassigns. */
export function TeamTasks({ teamId, tasks, members, viewerUserId, isLead, truncated = false, onChanged }: TeamTasksProps) {
  const base = `/api/teams/${encodeURIComponent(teamId)}/tasks`;
  const [title, setTitle] = useState("");
  const [assigneeId, setAssigneeId] = useState(viewerUserId);
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [createError, setCreateError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function createTask(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setCreateError(null);
    try {
      await api(base, {
        method: "POST",
        body: {
          title,
          assigneeId,
          priority,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          dueAt: fromDateInputValue(dueDate),
          dueHasTime: false,
        },
      });
      setTitle("");
      setDueDate("");
      await onChanged();
    } catch (err) {
      setCreateError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="team-tasks-title" className={sectionClass}>
      <h2 id="team-tasks-title" className={sectionTitleClass}>
        Team tasks
      </h2>

      <form onSubmit={createTask} noValidate className="mb-6 grid grid-cols-1 gap-3 rounded-lg border border-rule p-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TextInput
            label="New task"
            name="title"
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-ink">Assignee</span>
          <select className={`${selectClass} w-full`} value={assigneeId} onChange={(e) => setAssigneeId(e.target.value)}>
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name ?? m.email}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-ink">Due date (optional)</span>
          <input type="date" className={`${selectClass} w-full`} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium text-ink">Priority</span>
          <select className={`${selectClass} w-full`} value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </label>
        <div className="flex flex-col justify-end">
          <button type="submit" className={btnPrimary} disabled={busy || title.trim() === ""}>
            {busy ? "Adding…" : "Add task"}
          </button>
        </div>
        {createError && (
          <p role="alert" className="text-sm text-danger sm:col-span-2">
            {createError}
          </p>
        )}
      </form>

      {truncated && (
        <p role="status" className="mb-4 rounded-sm border border-rule bg-paper-2 px-4 py-3 text-sm text-muted">
          Showing the first 1,000 tasks. Narrow your filters to see the rest.
        </p>
      )}

      {tasks.length === 0 ? (
        <p className="text-sm text-muted">No team tasks yet.</p>
      ) : (
        <ul className="divide-y divide-rule">
          {tasks.map((task) => (
            <TeamTaskRow
              key={`${task.id}-${task.progress}-${task.assigneeId ?? ""}`}
              base={base}
              task={task}
              members={members}
              viewerUserId={viewerUserId}
              isLead={isLead}
              onChanged={onChanged}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

interface TeamTaskRowProps {
  base: string;
  task: Task;
  members: TeamMember[];
  viewerUserId: string;
  isLead: boolean;
  onChanged: () => Promise<void>;
}

function TeamTaskRow({ base, task, members, viewerUserId, isLead, onChanged }: TeamTaskRowProps) {
  const [draft, setDraft] = useState(task.progress);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isAssignee = canChangeProgress(viewerUserId, task.assigneeId);
  // A removed member keeps their id on open tasks. It is not in the roster, so show a placeholder instead.
  const assignee = members.find((m) => m.userId === task.assigneeId);
  const assigneeLabel = !task.assigneeId
    ? "Unassigned"
    : assignee
      ? `Assigned to ${assignee.name ?? assignee.email}`
      : "Assigned to a former member";

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await api(`${base}/${encodeURIComponent(task.id)}`, { method: "PATCH", body });
      await onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <p className={`text-sm font-medium ${task.completed ? "text-muted line-through" : "text-ink"}`}>{task.title}</p>
          <p className="mt-0.5 text-xs text-muted">
            {assigneeLabel}
            {task.dueAt ? `, due ${formatDay(task.dueAt, task.timeZone)}` : ""}, {task.priority}
          </p>
        </div>
        <span className="shrink-0 text-xs font-medium text-muted">{task.completed ? "Done" : `${task.progress}%`}</span>
      </div>

      <div
        role="progressbar"
        aria-label={`Progress for ${task.title}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={task.progress}
        className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-paper-2"
      >
        <div className="h-full rounded-full bg-accent" style={{ width: `${task.progress}%` }} />
      </div>

      {isAssignee && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="flex max-w-full items-center gap-2 text-xs text-muted">
            <span>Progress</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={draft}
              disabled={busy}
              onChange={(e) => setDraft(Number(e.target.value))}
              className="w-32 min-w-0 accent-accent"
              aria-label={`Set progress for ${task.title}`}
            />
            <span className="w-8 tabular-nums">{draft}%</span>
          </label>
          <button type="button" className={smallButtonClass} disabled={busy || draft === task.progress} onClick={() => patch({ progress: draft })}>
            Save progress
          </button>
          <button
            type="button"
            className={btnSecondary}
            disabled={busy}
            onClick={() => patch({ completed: !task.completed })}
          >
            {task.completed ? "Reopen" : "Mark done"}
          </button>
        </div>
      )}

      {isLead && (
        <label className="mt-3 flex items-center gap-2 text-xs text-muted">
          <span className="shrink-0">Reassign to</span>
          <select
            className={`${selectClass} min-w-0 flex-1`}
            value={assignee ? task.assigneeId ?? "" : ""}
            disabled={busy}
            onChange={(e) => {
              if (e.target.value) void patch({ assigneeId: e.target.value });
            }}
            aria-label={`Reassign ${task.title}`}
          >
            {!assignee && <option value="">{task.assigneeId ? "Former member" : "Choose"}</option>}
            {members.map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name ?? m.email} ({roleLabel(m.role)})
              </option>
            ))}
          </select>
        </label>
      )}

      {error && (
        <p role="alert" className="mt-2 text-sm text-danger">
          {error}
        </p>
      )}
    </li>
  );
}
