"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/http";
import type { TeamSnapshot } from "@/types/team";

/** How often the team page refreshes while it is visible. Polling, not SSE: see the team service notes. */
export const TEAM_POLL_MS = 15_000;

type SnapshotResult =
  | { kind: "ok"; data: TeamSnapshot }
  | { kind: "notFound" }
  | { kind: "error"; message: string }
  | { kind: "aborted" };

async function fetchSnapshot(teamId: string, signal?: AbortSignal): Promise<SnapshotResult> {
  try {
    const data = await api<TeamSnapshot>(`/api/teams/${encodeURIComponent(teamId)}/snapshot`, { signal });
    return { kind: "ok", data };
  } catch (err) {
    if ((err as Error).name === "AbortError") return { kind: "aborted" };
    if (err instanceof ApiError && err.status === 404) return { kind: "notFound" };
    return { kind: "error", message: (err as Error).message };
  }
}

/**
 * Loads the team snapshot and keeps it fresh. Polls every 15 seconds, pauses while the tab
 * is hidden, and refreshes straight away when the tab becomes visible again.
 * The whole snapshot is applied on every poll, because phase edits do not change `version`.
 */
export function useTeamSnapshot(teamId: string) {
  const [snapshot, setSnapshot] = useState<TeamSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const requestCounter = useRef(0);
  const lastJson = useRef<string | null>(null);

  const applyResult = useCallback((id: number, result: SnapshotResult) => {
    if (result.kind === "aborted" || id !== requestCounter.current) return; // stale or cancelled
    if (result.kind === "notFound") {
      setNotFound(true);
      return;
    }
    if (result.kind === "error") {
      setError(result.message);
      return;
    }
    const json = JSON.stringify(result.data);
    if (json !== lastJson.current) {
      lastJson.current = json;
      setSnapshot(result.data);
    }
    setError(null);
    setNotFound(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setInterval> | undefined;

    const load = () => {
      const id = ++requestCounter.current;
      void fetchSnapshot(teamId, controller.signal).then((result) => applyResult(id, result));
    };
    const stop = () => {
      if (timer !== undefined) {
        clearInterval(timer);
        timer = undefined;
      }
    };
    const start = () => {
      if (timer === undefined) timer = setInterval(load, TEAM_POLL_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        stop();
      } else {
        load();
        start();
      }
    };

    load();
    if (document.visibilityState !== "hidden") start();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stop();
      controller.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [teamId, applyResult]);

  /** Call after a local change so the change shows without waiting for the next poll. */
  const reload = useCallback(async () => {
    const id = ++requestCounter.current;
    applyResult(id, await fetchSnapshot(teamId));
  }, [teamId, applyResult]);

  return { snapshot, error, notFound, reload };
}
