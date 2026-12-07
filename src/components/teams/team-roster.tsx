"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "@/lib/http";
import { TextInput } from "@/components/ui/field";
import { btnPrimary } from "@/components/ui/styles";
import type { TeamDetail, TeamMember, TeamPendingInvitation } from "@/types/team";
import { errorMessage, fieldErrorsOf, roleLabel, sectionClass, sectionTitleClass, smallButtonClass } from "./shared";

interface TeamRosterProps {
  teamId: string;
  members: TeamMember[];
  viewerUserId: string;
  isLead: boolean;
  onChanged: () => Promise<void>;
}

/** Roster for everyone. Leads also see the invite form, pending invitations and remove buttons. */
export function TeamRoster({ teamId, members, viewerUserId, isLead, onChanged }: TeamRosterProps) {
  const [pending, setPending] = useState<TeamPendingInvitation[]>([]);
  const [email, setEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const loadPending = useCallback(async () => {
    try {
      const res = await api<{ team: TeamDetail }>(`/api/teams/${encodeURIComponent(teamId)}`);
      setPending(res.team.pendingInvitations);
    } catch (err) {
      setFormError(errorMessage(err));
    }
  }, [teamId]);

  useEffect(() => {
    if (!isLead) return;
    void api<{ team: TeamDetail }>(`/api/teams/${encodeURIComponent(teamId)}`).then(
      (res) => setPending(res.team.pendingInvitations),
      (err: unknown) => setFormError(errorMessage(err)),
    );
  }, [isLead, teamId]);

  async function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setFieldErrors({});
    setFormError(null);
    setNotice(null);
    try {
      const sent = email.trim();
      await api(`/api/teams/${encodeURIComponent(teamId)}/invitations`, { method: "POST", body: { email: sent } });
      setEmail("");
      // Wording matters: the mailer may only log in development, so do not claim delivery.
      setNotice(`Invitation created for ${sent}. They will see it in Teams when they sign in.`);
      await loadPending();
    } catch (err) {
      setFieldErrors(fieldErrorsOf(err));
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(member: TeamMember) {
    if (!window.confirm(`Remove ${member.name ?? member.email} from this team?`)) return;
    setRemoveError(null);
    try {
      await api(`/api/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(member.userId)}`, {
        method: "DELETE",
      });
      await onChanged();
    } catch (err) {
      setRemoveError(errorMessage(err));
    }
  }

  return (
    <section aria-labelledby="roster-title" className={sectionClass}>
      <h2 id="roster-title" className={sectionTitleClass}>
        Members
      </h2>
      <ul className="space-y-3">
        {members.map((m) => (
          <li key={m.userId} className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">
                {m.name ?? m.email}
                {m.userId === viewerUserId && <span className="ml-1.5 text-xs text-muted">(you)</span>}
              </p>
              <p className="truncate text-xs text-muted">
                {m.name ? m.email : ""} {m.name ? "·" : ""} {roleLabel(m.role)}
              </p>
            </div>
            {isLead && m.userId !== viewerUserId && (
              <button type="button" className={smallButtonClass} onClick={() => remove(m)} aria-label={`Remove ${m.name ?? m.email} from the team`}>
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      {removeError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {removeError}
        </p>
      )}

      {isLead && (
        <div className="mt-6 border-t border-rule pt-5">
          <h3 className="mb-3 text-sm font-semibold text-ink">Invite someone</h3>
          <form onSubmit={invite} noValidate className="space-y-3">
            <TextInput
              label="Email address"
              name="email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={fieldErrors.email}
            />
            {formError && (
              <p role="alert" className="text-sm text-danger">
                {formError}
              </p>
            )}
            {notice && (
              <p role="status" className="text-sm text-muted">
                {notice}
              </p>
            )}
            <button type="submit" className={btnPrimary} disabled={busy || email.trim() === ""}>
              {busy ? "Inviting…" : "Send invitation"}
            </button>
          </form>

          {pending.length > 0 && (
            <div className="mt-5">
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Pending</h4>
              <ul className="space-y-1.5 text-sm text-muted">
                {pending.map((p) => (
                  <li key={p.id} className="truncate">
                    {p.email}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
