"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/http";
import { btnDanger, btnSecondary, inputClass, labelClass } from "@/components/ui/styles";

/** Export your own data and delete your account (issue #71). */
export function YourDataSection() {
  const router = useRouter();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState("");
  const [deleteError, setDeleteError] = useState<string | undefined>();
  const [deleting, setDeleting] = useState(false);

  async function downloadExport() {
    setExporting(true);
    setExportError(null);
    try {
      const res = await fetch("/api/me/export", { credentials: "same-origin" });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        throw new Error(data?.error?.message ?? "Could not export your data.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "to-do-export.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Could not export your data.");
    } finally {
      setExporting(false);
    }
  }

  async function submitDelete(e: FormEvent) {
    e.preventDefault();
    setDeleting(true);
    setDeleteError(undefined);
    try {
      await api("/api/me", { method: "DELETE", body: { password } });
      router.push("/login");
      router.refresh();
    } catch (err) {
      setDeleteError(err instanceof ApiError ? err.message : "Could not delete your account.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-muted">Download a copy of your tasks, projects, categories, calendar events, and checkpoints.</p>
        <div className="mt-2 flex items-center gap-3">
          <button type="button" onClick={downloadExport} disabled={exporting} className={btnSecondary}>
            {exporting ? "Preparing…" : "Export my data (JSON)"}
          </button>
        </div>
        {exportError && <p role="alert" className="mt-2 text-sm text-danger dark:text-danger">{exportError}</p>}
      </div>

      <div className="border-t border-rule pt-4">
        <p className="text-sm font-medium text-ink">Delete account</p>
        <p className="mt-1 text-sm text-muted">
          This permanently deletes your account and your personal data. This cannot be undone.
        </p>

        {!confirming ? (
          <div className="mt-2">
            <button type="button" onClick={() => { setConfirming(true); setDeleteError(undefined); }} className={btnDanger}>
              Delete account
            </button>
          </div>
        ) : (
          <form onSubmit={submitDelete} noValidate className="mt-3 space-y-3">
            <div>
              <label htmlFor="delete-password" className={labelClass}>Confirm your password</label>
              <input
                id="delete-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
                aria-invalid={deleteError ? true : undefined}
              />
            </div>
            <p className="text-xs text-muted">
              If you lead a team with other members, transfer leadership first. Solo teams you lead will be removed.
            </p>
            {deleteError && <p role="alert" className="text-sm text-danger dark:text-danger">{deleteError}</p>}
            <div className="flex items-center gap-3">
              <button type="submit" disabled={deleting || password.length === 0} className={btnDanger}>
                {deleting ? "Deleting…" : "Permanently delete my account"}
              </button>
              <button
                type="button"
                onClick={() => { setConfirming(false); setPassword(""); setDeleteError(undefined); }}
                disabled={deleting}
                className={btnSecondary}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
