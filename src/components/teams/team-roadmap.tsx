"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/http";
import { TextInput } from "@/components/ui/field";
import { btnPrimary, btnSecondary } from "@/components/ui/styles";
import { fromDateInputValue, formatDay, toDateInputValue } from "@/features/teams/dates";
import { PHASE_STATUSES, phaseStatusLabel } from "@/features/teams/phases";
import type { TeamPhase } from "@/types/team";
import { errorMessage, sectionClass, sectionTitleClass, selectClass, smallButtonClass } from "./shared";

interface TeamRoadmapProps {
  teamId: string;
  phases: TeamPhase[];
  isLead: boolean;
  onChanged: () => Promise<void>;
}

const BADGE: Record<string, string> = {
  completed: "bg-paper-2 text-muted",
  active: "bg-accent text-on-accent",
  upcoming: "bg-accent-soft text-accent",
};

/** Roadmap in order. Everyone reads it; only the Lead creates, edits, reorders and deletes phases. */
export function TeamRoadmap({ teamId, phases, isLead, onChanged }: TeamRoadmapProps) {
  const base = `/api/teams/${encodeURIComponent(teamId)}/phases`;
  const [name, setName] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [status, setStatus] = useState<(typeof PHASE_STATUSES)[number]>("upcoming");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** Runs one change, then reloads. Returns false (and shows the server's message) when it fails. */
  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onChanged();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addPhase(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ok = await run(() =>
      api(base, { method: "POST", body: { name, targetDate: fromDateInputValue(targetDate), status } }),
    );
    if (ok) {
      setName("");
      setTargetDate("");
      setStatus("upcoming");
    }
  }

  function move(index: number, delta: -1 | 1) {
    const ids = phases.map((p) => p.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void run(() => api(`${base}/reorder`, { method: "POST", body: { ids } }));
  }

  return (
    <section aria-labelledby="roadmap-title" className={sectionClass}>
      <h2 id="roadmap-title" className={sectionTitleClass}>
        Roadmap
      </h2>

      {phases.length === 0 ? (
        <p className="text-sm text-muted">No phases yet.{isLead ? " Add the first one below." : ""}</p>
      ) : (
        <ol className="space-y-3">
          {phases.map((phase, index) => (
            <PhaseRow
              key={`${phase.id}-${phase.name}-${phase.targetDate ?? ""}-${phase.status}`}
              base={base}
              phase={phase}
              isLead={isLead}
              isFirst={index === 0}
              isLast={index === phases.length - 1}
              busy={busy}
              onRun={run}
              onMove={(delta) => move(index, delta)}
            />
          ))}
        </ol>
      )}

      {error && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {error}
        </p>
      )}

      {isLead && (
        <form onSubmit={addPhase} noValidate className="mt-6 grid grid-cols-1 gap-3 border-t border-rule pt-5 sm:grid-cols-2">
          <h3 className="text-sm font-semibold text-ink sm:col-span-2">Add a phase</h3>
          <div className="sm:col-span-2">
            <TextInput
              label="Phase name"
              name="phaseName"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium text-ink">Target date (optional)</span>
            <input type="date" className={`${selectClass} w-full`} value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </label>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium text-ink">Status</span>
            <select className={`${selectClass} w-full`} value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
              {PHASE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {phaseStatusLabel(s)}
                </option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-2">
            <button type="submit" className={btnPrimary} disabled={busy || name.trim() === ""}>
              Add phase
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

interface PhaseRowProps {
  base: string;
  phase: TeamPhase;
  isLead: boolean;
  isFirst: boolean;
  isLast: boolean;
  busy: boolean;
  onRun: (action: () => Promise<unknown>) => Promise<boolean>;
  onMove: (delta: -1 | 1) => void;
}

function PhaseRow({ base, phase, isLead, isFirst, isLast, busy, onRun, onMove }: PhaseRowProps) {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftDate, setDraftDate] = useState("");
  const url = `${base}/${encodeURIComponent(phase.id)}`;

  function startEditing() {
    setDraftName(phase.name);
    setDraftDate(toDateInputValue(phase.targetDate));
    setEditing(true);
  }

  async function save() {
    const ok = await onRun(() =>
      api(url, {
        method: "PATCH",
        body: { name: draftName, targetDate: fromDateInputValue(draftDate) },
      }),
    );
    if (ok) setEditing(false);
  }

  return (
    <li className="rounded-lg border border-rule p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">{phase.name}</p>
          <p className="mt-0.5 text-xs text-muted">{phase.targetDate ? `Target ${formatDay(phase.targetDate)}` : "No target date"}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${BADGE[phase.status] ?? BADGE.upcoming}`}>
          {phaseStatusLabel(phase.status)}
        </span>
      </div>

      {isLead && !editing && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted">
            <span>Status</span>
            <select
              className={selectClass}
              value={phase.status}
              disabled={busy}
              aria-label={`Status of ${phase.name}`}
              onChange={(e) => onRun(() => api(url, { method: "PATCH", body: { status: e.target.value } }))}
            >
              {PHASE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {phaseStatusLabel(s)}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={smallButtonClass} disabled={busy} onClick={startEditing}>
            Edit
          </button>
          <button type="button" className={smallButtonClass} disabled={busy || isFirst} onClick={() => onMove(-1)} aria-label={`Move ${phase.name} up`}>
            Up
          </button>
          <button type="button" className={smallButtonClass} disabled={busy || isLast} onClick={() => onMove(1)} aria-label={`Move ${phase.name} down`}>
            Down
          </button>
          <button
            type="button"
            className={smallButtonClass}
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Delete the phase "${phase.name}"?`)) {
                void onRun(() => api(url, { method: "DELETE" }));
              }
            }}
          >
            Delete
          </button>
        </div>
      )}

      {isLead && editing && (
        <form
          className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <div className="sm:col-span-2">
            <TextInput label="Phase name" name="editName" maxLength={80} value={draftName} onChange={(e) => setDraftName(e.target.value)} />
          </div>
          <label className="block text-sm">
            <span className="mb-1.5 block font-medium text-ink">Target date</span>
            <input type="date" className={`${selectClass} w-full`} value={draftDate} onChange={(e) => setDraftDate(e.target.value)} />
          </label>
          <div className="flex items-end gap-2">
            <button type="submit" className={btnPrimary} disabled={busy || draftName.trim() === ""}>
              Save
            </button>
            <button type="button" className={btnSecondary} onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </li>
  );
}
