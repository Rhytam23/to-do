"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/http";
import { emitTasksChanged } from "@/hooks/use-projects";
import type { Task } from "@/types/task";
import type { CheckpointDto } from "@/services/checkpoint.service";

/* ----- Pure history logic (unit-tested in tests/checkpoints.test.ts) ----- */

export interface CheckpointHistoryItem {
  id: string;
  authorLabel: string;
  progress: number;
  progressLabel: string;
  note: string;
  timestamp: string;
  dateTimeLabel: string;
}

/** Local date and time in the reader's own format, for example "Dec 6, 2026, 6:40 PM". */
export function formatLocalDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

/**
 * Turns API checkpoints into display rows: newest first, progress clamped to 0-100,
 * the author's name (or email), and a trimmed note. Pure, so it can be tested without React.
 */
export function buildCheckpointHistory(
  checkpoints: readonly CheckpointDto[],
  formatDateTime: (iso: string) => string = formatLocalDateTime,
): CheckpointHistoryItem[] {
  const sorted = [...checkpoints].sort((a, b) => {
    const diff = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    if (diff !== 0 && !Number.isNaN(diff)) return diff;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
  });

  return sorted.map((c) => {
    const progress = Number.isFinite(c.progress) ? Math.min(100, Math.max(0, Math.round(c.progress))) : 0;
    const name = c.author.name?.trim();
    return {
      id: c.id,
      authorLabel: name || c.author.email || "Unknown author",
      progress,
      progressLabel: `${progress}%`,
      note: c.note.trim(),
      timestamp: c.createdAt,
      dateTimeLabel: formatDateTime(c.createdAt),
    };
  });
}

/* ----- Component ----- */

type LoadState = "loading" | "ready" | "error";

/**
 * Checkpoint history for one task, with a form to add a checkpoint (progress and note).
 * Keyboard and screen-reader friendly: labelled fields, error and status messages in live regions.
 */
export function CheckpointLog({ taskId, currentProgress, onSaved, disabled, onSaving }: {
  taskId: string;
  currentProgress: number;
  onSaved: (task: Task) => void;
  disabled: boolean;
  onSaving: (pending: boolean) => void;
}) {
  const [history, setHistory] = useState<CheckpointHistoryItem[]>([]);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [progress, setProgress] = useState(String(currentProgress));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const ids = {
    heading: useId(),
    progress: useId(),
    progressError: useId(),
    note: useId(),
    noteHint: useId(),
  };
  const endpoint = `/api/tasks/${encodeURIComponent(taskId)}/checkpoints`;

  useEffect(() => {
    const controller = new AbortController();
    api<{ checkpoints: CheckpointDto[] }>(endpoint, { signal: controller.signal })
      .then((res) => {
        setHistory(buildCheckpointHistory(res.checkpoints));
        setLoadState("ready");
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setLoadState("error");
      });
    return () => controller.abort();
  }, [endpoint]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || disabled || loadState === "loading") return;
    const value = Number(progress);
    if (progress.trim() === "" || !Number.isInteger(value) || value < 0 || value > 100) {
      setStatus(null);
      setFormError("Progress must be a whole number from 0 to 100.");
      return;
    }

    setSaving(true);
    onSaving(true);
    setFormError(null);
    setStatus(null);
    try {
      const { task, checkpoint } = await api<{ task: Task; checkpoint: CheckpointDto }>(endpoint, {
        method: "POST", body: { progress: value, note: note.trim() },
      });
      onSaved(task);
      emitTasksChanged();
      setProgress(String(task.progress));
      setHistory((items) => [...buildCheckpointHistory([checkpoint]), ...items].slice(0, 500));
      setNote("");
      setStatus(`Checkpoint saved at ${value}%.`);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not save the checkpoint. Try again.");
    } finally {
      setSaving(false);
      onSaving(false);
    }
  }

  return (
    <section aria-labelledby={ids.heading} className="space-y-3">
      <h3 id={ids.heading} className="text-sm font-semibold">
        Checkpoints
      </h3>

      {loadState === "loading" && <p className="text-sm text-neutral-500">Loading checkpoints…</p>}
      {loadState === "error" && (
        <p role="alert" className="text-sm text-red-600">
          Could not load checkpoints. Close and reopen the task to try again.
        </p>
      )}
      {loadState === "ready" && history.length === 0 && (
        <p className="text-sm text-neutral-500">No checkpoints yet.</p>
      )}
      {loadState === "ready" && history.length > 0 && (
        <ol aria-label="Checkpoint history, newest first" className="space-y-2">
          {history.map((item) => (
            <li key={item.id} className="rounded-md border border-neutral-200 p-2 text-sm dark:border-neutral-700">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">{item.authorLabel}</span>
                <time dateTime={item.timestamp} className="text-xs text-neutral-500">
                  {item.dateTimeLabel}
                </time>
              </div>
              <p className="mt-1">Progress: {item.progressLabel}</p>
              {item.note && <p className="mt-1 whitespace-pre-wrap text-neutral-700 dark:text-neutral-300">{item.note}</p>}
            </li>
          ))}
        </ol>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-2 border-t border-neutral-200 pt-3 dark:border-neutral-700">
        <div>
          <label htmlFor={ids.progress} className="block text-sm font-medium">
            Progress (0 to 100)
          </label>
          <input
            id={ids.progress}
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            step={1}
            value={progress}
            onChange={(e) => setProgress(e.target.value)}
            aria-invalid={formError ? true : undefined}
            aria-describedby={formError ? ids.progressError : undefined}
            className="mt-1 w-28 rounded-md border border-neutral-300 px-2 py-1 text-sm dark:border-neutral-600 dark:bg-neutral-900"
          />
        </div>

        <div>
          <label htmlFor={ids.note} className="block text-sm font-medium">
            Note (optional)
          </label>
          <textarea
            id={ids.note}
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            aria-describedby={ids.noteHint}
            className="mt-1 w-full rounded-md border border-neutral-300 px-2 py-1 text-sm dark:border-neutral-600 dark:bg-neutral-900"
          />
          <p id={ids.noteHint} className="text-xs text-neutral-500">
            Up to 500 characters.
          </p>
        </div>

        {formError && (
          <p id={ids.progressError} role="alert" className="text-sm text-red-600">
            {formError}
          </p>
        )}
        <p role="status" aria-live="polite" className="text-sm text-neutral-600">
          {status ?? ""}
        </p>

        <button
          type="submit"
          disabled={saving || disabled || loadState === "loading"}
          className="rounded-md bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-60 dark:bg-neutral-100 dark:text-neutral-900"
        >
          {saving ? "Saving…" : "Add checkpoint"}
        </button>
      </form>
    </section>
  );
}
