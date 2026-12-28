"use client";

import { emitTasksChanged } from "@/hooks/use-projects";

import { useState } from "react";
import { ApiError } from "@/lib/http";
import { ROLES, ROLE_LABELS, type ColumnRole } from "@/features/import/roles";
import { btnPrimary, btnSecondary, cardClass } from "@/components/ui/styles";
import type { ImportCheck, ImportPreview, ImportResult } from "@/services/import.service";

const MAX_BYTES = 1024 * 1024;
type Duplicates = "skip" | "update";
type StatusChoice = "open" | "completed";

/** Upload a CSV, map its columns, check it, then import. Each step calls POST /api/import. */
export function ImportWizard() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [roles, setRoles] = useState<ColumnRole[]>([]);
  const [duplicates, setDuplicates] = useState<Duplicates>("skip");
  const [check, setCheck] = useState<ImportCheck | null>(null);
  const [statusMap, setStatusMap] = useState<Record<string, StatusChoice>>({});
  const [statusReady, setStatusReady] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setFile(null);
    setPreview(null);
    setRoles([]);
    setDuplicates("skip");
    setCheck(null);
    setStatusMap({});
    setStatusReady(false);
    setResult(null);
    setError(null);
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The import failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  /** POST /api/import. Throws ApiError with the server's message when the request fails. */
  async function post<T>(f: File, action: "preview" | "check" | "import", extra: Record<string, string> = {}): Promise<T> {
    const form = new FormData();
    form.append("file", f);
    form.append("action", action);
    form.append("timeZone", Intl.DateTimeFormat().resolvedOptions().timeZone);
    for (const [key, value] of Object.entries(extra)) form.append(key, value);
    const res = await fetch("/api/import", { method: "POST", body: form, credentials: "same-origin" });
    const data = (await res.json().catch(() => null)) as (T & { error?: { message: string; code: ApiError["code"] } }) | null;
    if (!res.ok || !data) {
      throw new ApiError(data?.error?.message ?? "The import failed. Please try again.", res.status, data?.error?.code ?? "INTERNAL_ERROR");
    }
    return data as T;
  }

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = e.target.files?.[0] ?? null;
    reset();
    if (!picked) return;
    const lower = picked.name.toLowerCase();
    if (!lower.endsWith(".csv") && !lower.endsWith(".xlsx") && picked.type !== "text/csv") {
      setError("Only .csv and .xlsx files can be imported.");
      return;
    }
    if (picked.size > MAX_BYTES) {
      setError("The file is larger than 1 MB. Split it into smaller files.");
      return;
    }
    void run(async () => {
      const data = await post<ImportPreview>(picked, "preview");
      setFile(picked);
      setPreview(data);
      setRoles(data.roles);
    });
  }

  function changeRole(index: number, role: ColumnRole) {
    setCheck(null);
    setRoles((prev) =>
      prev.map((current, i) => {
        if (i === index) return role;
        // A field can be used by one column only: move it off the other column.
        if (role !== "ignore" && current === role) return "ignore";
        return current;
      }),
    );
  }

  function runCheck() {
    if (!file) return;
    void run(async () => {
      const data = await post<ImportCheck>(file, "check", {
        roles: JSON.stringify(roles),
        // The first check uses the server defaults. Later checks send the user's choices.
        ...(statusReady ? { statusMap: JSON.stringify(statusMap) } : {}),
      });
      setCheck(data);
      setStatusMap(data.statusMap as Record<string, StatusChoice>);
      setStatusReady(true);
    });
  }

  function changeStatus(key: string, value: string) {
    setStatusMap((prev) => {
      const next = { ...prev };
      if (value === "") delete next[key];
      else next[key] = value as StatusChoice;
      return next;
    });
  }

  function runImport() {
    if (!file) return;
    void run(async () => {
      const data = await post<ImportResult>(file, "import", {
        roles: JSON.stringify(roles),
        statusMap: JSON.stringify(statusMap),
        duplicates,
      });
      emitTasksChanged();
      setResult(data);
    });
  }

  if (result) {
    return (
      <section className={`${cardClass} space-y-4 p-5`} aria-labelledby="import-result">
        <h2 id="import-result" className="text-base font-semibold text-ink">
          Import finished
        </h2>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Stat label="Created" value={result.created} />
          <Stat label="Updated" value={result.updated} />
          <Stat label="Skipped" value={result.skipped} />
          <Stat label="Failed" value={result.failed} />
        </dl>
        {result.failed > 0 && (
          <p className="text-sm text-muted">
            This import is partial. The valid rows were imported and the rows below were not. Nothing was rolled back. Fix them and import again. Rows already imported are not duplicated.
          </p>
        )}
        <RowErrors errors={result.errors} />
        <button type="button" className={btnSecondary} onClick={reset}>
          Import another file
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className={`${cardClass} space-y-3 p-5`} aria-labelledby="import-step-1">
        <h2 id="import-step-1" className="text-base font-semibold text-ink">
          1. Choose a CSV or Excel file
        </h2>
        <p className="text-sm text-muted">
          Up to 1 MB and 2000 rows. The first row must be column names. Dates use YYYY-MM-DD. Excel files (.xlsx) use their first sheet.
        </p>
        <input
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          aria-label="CSV or Excel file"
          disabled={busy}
          onChange={onPick}
          className="text-sm text-ink file:mr-3 file:rounded-md file:border file:border-rule file:bg-surface file:px-3 file:py-2"
        />
        {busy && !preview && <p className="text-sm text-muted">Reading the file…</p>}
      </section>

      {preview && (
        <section className={`${cardClass} space-y-4 p-5`} aria-labelledby="import-step-2">
          <h2 id="import-step-2" className="text-base font-semibold text-ink">
            2. Map the columns
          </h2>
          <p className="text-sm text-muted">{preview.rowCount} data rows. Map exactly one column to Title. Other columns can be ignored.</p>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr>
                  {preview.headers.map((header, i) => (
                    <th key={i} scope="col" className="px-2 py-1.5 align-top font-normal">
                      <span className="mb-1 block text-xs text-muted">{header}</span>
                      <select
                        aria-label={`Field for column ${header}`}
                        className="w-full rounded-md border border-rule bg-surface px-2 py-1.5 text-sm text-ink"
                        value={roles[i] ?? "ignore"}
                        onChange={(e) => changeRole(i, e.target.value as ColumnRole)}
                      >
                        {ROLES.map((role) => (
                          <option key={role} value={role}>
                            {ROLE_LABELS[role]}
                          </option>
                        ))}
                      </select>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.sample.map((row, r) => (
                  <tr key={r} className="border-t border-rule">
                    {row.map((cell, c) => (
                      <td key={c} className="max-w-[16rem] truncate px-2 py-1.5 text-muted">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-ink">When a row already exists</legend>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="radio" name="duplicates" checked={duplicates === "skip"} onChange={() => setDuplicates("skip")} />
              Skip it (leave the existing task unchanged)
            </label>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input type="radio" name="duplicates" checked={duplicates === "update"} onChange={() => setDuplicates("update")} />
              Update the existing task
            </label>
          </fieldset>

          <button type="button" className={btnPrimary} disabled={busy} onClick={runCheck}>
            Check file
          </button>
        </section>
      )}

      {check && (
        <section className={`${cardClass} space-y-4 p-5`} aria-labelledby="import-step-3">
          <h2 id="import-step-3" className="text-base font-semibold text-ink">
            3. Review
          </h2>
          <p className="text-sm text-ink">
            {check.validCount} of {check.rowCount} rows are valid.
            {check.errors.length > 0 && " The rows listed below will not be imported."}
          </p>

          {check.statusValues.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-medium text-ink">Status values</h3>
              <p className="text-xs text-muted">Choose open or completed for each value. Unmapped values make their rows fail.</p>
              <ul className="space-y-2">
                {check.statusValues.map((v) => (
                  <li key={v.key} className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="min-w-[10rem] text-ink">
                      {v.label} <span className="text-muted">({v.count})</span>
                    </span>
                    <select
                      aria-label={`Map status ${v.label}`}
                      className="rounded-md border border-rule bg-surface px-2 py-1.5 text-sm text-ink"
                      value={statusMap[v.key] ?? ""}
                      onChange={(e) => changeStatus(v.key, e.target.value)}
                    >
                      <option value="">Not mapped</option>
                      <option value="open">Open</option>
                      <option value="completed">Completed</option>
                    </select>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <RowErrors errors={check.errors} />

          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnSecondary} disabled={busy} onClick={runCheck}>
              Check again
            </button>
            <button type="button" className={btnPrimary} disabled={busy || check.validCount === 0} onClick={runImport}>
              Import {check.validCount} {check.validCount === 1 ? "row" : "rows"}
            </button>
          </div>
        </section>
      )}

      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border border-rule p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-lg font-semibold text-ink">{value}</dd>
    </div>
  );
}

function RowErrors({ errors }: { errors: { line: number; reasons: string[] }[] }) {
  if (errors.length === 0) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium text-danger">
        {errors.length} {errors.length === 1 ? "row" : "rows"} with problems
      </h3>
      <ul className="max-h-64 space-y-1 overflow-y-auto text-sm text-ink" aria-label="Rows with problems">
        {errors.map((e) => (
          <li key={e.line}>
            <span className="font-medium">Row {e.line}:</span> {e.reasons.join(" ")}
          </li>
        ))}
      </ul>
    </div>
  );
}
