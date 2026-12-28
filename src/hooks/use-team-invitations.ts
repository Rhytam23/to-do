"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/http";
import type { TeamInvitation } from "@/types/team";

type ListResult =
  | { kind: "ok"; invitations: TeamInvitation[]; verificationRequired: boolean }
  | { kind: "error"; message: string }
  | { kind: "aborted" };

async function fetchInvitations(signal?: AbortSignal): Promise<ListResult> {
  try {
    const res = await api<{ invitations: TeamInvitation[]; verificationRequired: boolean }>("/api/invitations", { signal });
    return { kind: "ok", ...res };
  } catch (err) {
    if ((err as Error).name === "AbortError") return { kind: "aborted" };
    return { kind: "error", message: (err as Error).message };
  }
}

/** Pending invitations for the signed-in user. Loads on mount; accept and reject reload the list. */
export function useTeamInvitations() {
  const [invitations, setInvitations] = useState<TeamInvitation[]>([]);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestCounter = useRef(0);

  const applyResult = useCallback((id: number, result: ListResult) => {
    if (result.kind === "aborted" || id !== requestCounter.current) return;
    if (result.kind === "error") {
      setError(result.message);
    } else {
      setVerificationRequired(result.verificationRequired);
      setInvitations(result.invitations);
      setError(null);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const id = ++requestCounter.current;
    void fetchInvitations(controller.signal).then((result) => applyResult(id, result));
    return () => controller.abort();
  }, [applyResult]);

  const reload = useCallback(async () => {
    const id = ++requestCounter.current;
    applyResult(id, await fetchInvitations());
  }, [applyResult]);

  /** Accepts or rejects an invitation. Throws ApiError on failure so the caller can show it. */
  const answer = useCallback(
    async (invitation: TeamInvitation, action: "accept" | "reject") => {
      await api(`/api/invitations/${encodeURIComponent(invitation.id)}/${action}`, { method: "POST" });
      if (action === "accept") window.dispatchEvent(new Event("teams:changed"));
      await reload();
    },
    [reload],
  );

  return { invitations, verificationRequired, loading, error, answer, reload };
}
