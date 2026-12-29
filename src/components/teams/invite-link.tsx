"use client";

import { useState } from "react";
import { Copy, Link2 } from "lucide-react";
import type { LeadLink, LinkAction } from "@/features/teams/join";
import { btnPrimary, btnSecondary } from "@/components/ui/styles";
import { api } from "@/lib/http";
import { errorMessage, sectionClass, sectionTitleClass, smallButtonClass } from "./shared";

interface Props {
  teamId: string;
  link: LeadLink | null;
  reload: () => Promise<void>;
}

export function InviteLink({ teamId, link, reload }: Props) {
  const [created, setCreated] = useState<{ id: string; url: string }>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const url = created && created.id === link?.id ? created.url : null;

  async function manage(body: LinkAction) {
    if (body.action === "revoke" && !confirm("Revoke this link and cancel all pending link requests? Existing members keep access.")) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api<{ linkId?: string; token?: string }>("/api/teams/" + encodeURIComponent(teamId) + "/invite-link", { body });
      if (result.token && result.linkId) {
        setCreated({ id: result.linkId, url: location.origin + "/join#" + result.token });
      } else if (body.action === "revoke") {
        setCreated(undefined);
        setNotice("Link revoked.");
      } else {
        setNotice(body.action === "approve" ? "Member added." : "Request declined.");
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      await reload();
      setBusy(false);
    }
  }

  async function copy() {
    if (!url) return;
    setError("");
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copied.");
    } catch {
      setError("Select the link and copy it manually.");
    }
  }

  return (
    <section className={sectionClass} aria-labelledby="link-heading">
      <h2 id="link-heading" className={sectionTitleClass}>Invite by link</h2>
      <div className="space-y-3 text-sm">
        {!link ? (
          <>
            <p className="text-muted">Share a link for seven days. A lead approves each person before they can see this team.</p>
            <button className={btnPrimary} disabled={busy} onClick={() => manage({ action: "create" })}>
              <Link2 size={16} aria-hidden /> Create invite link
            </button>
          </>
        ) : (
          <>
            <p className="text-muted">Expires {new Date(link.expiresAt).toLocaleString()}. Only approved members get access.</p>
            {url ? (
              <>
                <input aria-label="Invitation link" readOnly value={url} className="w-full rounded-sm border border-edge bg-surface p-2" onFocus={(e) => e.target.select()} />
                <p className="text-xs text-muted">Copy this link before leaving the page.</p>
              </>
            ) : <p className="text-xs text-muted">Lost the link? Review requests before revoking it to create another.</p>}
            <div className="flex flex-wrap gap-2">
              {url && <button type="button" className={btnSecondary} onClick={copy}><Copy size={14} aria-hidden /> Copy link</button>}
              <button className={smallButtonClass} disabled={busy} onClick={() => manage({ action: "revoke", linkId: link.id })}>Revoke link</button>
            </div>
            <h3 className="border-t border-rule pt-4 font-semibold">Join requests ({link.requests.length})</h3>
            {link.requests.length === 0 && <p className="text-muted">No pending requests.</p>}
            {link.requests.map((r) => (
              <div key={r.id} className="space-y-2 [overflow-wrap:anywhere]">
                {r.name && <p className="font-medium">{r.name}</p>}
                <p>{r.email}</p>
                {r.verified ? <p className="text-xs text-muted">Verified email</p> :
                  <p className="text-xs text-danger">Unverified email. Confirm identity with this person before approving.</p>}
                <div className="flex flex-wrap gap-2">
                  <button className={btnPrimary} disabled={busy} onClick={() => manage({ action: "approve", requestId: r.id })}>Approve</button>
                  <button className={smallButtonClass} disabled={busy} onClick={() => manage({ action: "decline", requestId: r.id })}>Decline</button>
                </div>
              </div>
            ))}
          </>
        )}
        {notice && <p role="status" className="text-muted">{notice}</p>}
        {error && <p role="alert" className="text-danger">{error}</p>}
      </div>
    </section>
  );
}
