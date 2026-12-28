"use client";

import { useEffect, useId, useRef, useState } from "react";
import { api, ApiError } from "@/lib/http";
import { useTeamInvitations } from "@/hooks/use-team-invitations";
import { btnPrimary, btnSecondary } from "@/components/ui/styles";
import type { TeamInvitation } from "@/types/team";

/**
 * Top-bar button that lists pending team invitations. Loads on mount and renders only its own
 * UI, so the shell can mount it with no props. Accept and Reject are checked on the server.
 */
export function InvitationBell() {
  const { invitations, verificationRequired, reload, loading, error, answer } = useTeamInvitations();
  const [open, setOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const count = invitations.length;
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  async function verify(value?: string) {
    setBusyId("verification");
    setActionError(null);
    try {
      await api("/api/invitations/verify", { body: { code: value } });
      if (value) { setCode(""); await reload(); }
      else setSent(true);
    } catch (err) { setActionError((err as Error).message); }
    finally { setBusyId(null); }
  }

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function respond(invitation: TeamInvitation, action: "accept" | "reject") {
    setBusyId(invitation.id);
    setActionError(null);
    try {
      await answer(invitation, action);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  const label = count > 0 ? `Team invitations, ${count} pending` : "Team invitations";

  return (
    <div ref={wrapRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => { if (!open) void reload(); setOpen((v) => !v); }}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-md text-muted transition-colors hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M4 6h16v12H4z M4 7l8 6 8-6" strokeLinejoin="round" />
        </svg>
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-on-accent"
          >
            {count}
          </span>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Team invitations"
          className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-md border border-rule bg-surface p-4 shadow-lg"
        >
          <h2 className="mb-3 text-sm font-semibold text-ink">Team invitations</h2>
          {loading && <p className="text-sm text-muted">Loading…</p>}
          {error && !loading && (
            <p role="alert" className="mb-3 text-sm text-danger">
              {error}
            </p>
          )}
          {actionError && (
            <p role="alert" className="mb-3 text-sm text-danger">
              {actionError}
            </p>
          )}
          {verificationRequired && (
            <div className="space-y-3 text-sm">
              <p>Verify your email to view team invitations.</p>
              <button type="button" className={btnSecondary} disabled={!!busyId} onClick={() => verify()}>
                {sent ? "Resend code" : "Email me a code"}
              </button>
              <input aria-label="Email verification code" placeholder="16-character code" autoComplete="one-time-code"
                className="w-full border border-rule bg-surface p-2" value={code} onChange={(e) => setCode(e.target.value)} />
              <button type="button" className={btnPrimary} disabled={!!busyId || code.trim().length !== 16}
                onClick={() => verify(code.trim())}>Verify email</button>
            </div>
          )}
          {!verificationRequired && !loading && !error && count === 0 && <p className="text-sm text-muted">No pending invitations.</p>}
          <ul className="space-y-3">
            {invitations.map((inv) => {
              const busy = busyId === inv.id;
              return (
                <li key={inv.id} className="rounded-lg border border-rule p-3">
                  <p className="text-sm font-medium text-ink">{inv.teamName}</p>
                  <p className="mt-0.5 text-xs text-muted">Invited by {inv.invitedByName ?? "a team Lead"}</p>
                  <div className="mt-3 flex gap-2">
                    <button type="button" className={btnPrimary} disabled={busy} onClick={() => respond(inv, "accept")}>
                      Accept
                    </button>
                    <button type="button" className={btnSecondary} disabled={busy} onClick={() => respond(inv, "reject")}>
                      Reject
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
