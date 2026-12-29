"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { joinToken, type JoinPreview } from "@/features/teams/join";
import { btnPrimary, btnSecondary } from "@/components/ui/styles";
import { api } from "@/lib/http";
import { errorMessage } from "./shared";

const key = "team-join";
const invalid = "Reopen the invitation link or ask the team lead for a new one.";

export function JoinTeam({ email, google }: { email: string | null; google: boolean }) {
  const [token, setToken] = useState("");
  const [info, setInfo] = useState<JoinPreview>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    async function open() {
      setInfo(undefined);
      setError("");
      setToken("");
      try {
        // Keep the secret in this tab during OAuth. Never include it in a redirect URL.
        const value = location.hash ? location.hash.slice(1) : sessionStorage.getItem(key);
        const parsed = joinToken.safeParse(value);
        if (!parsed.success) {
          sessionStorage.removeItem(key);
          setError(invalid);
          return;
        }
        sessionStorage.setItem(key, parsed.data);
        history.replaceState(history.state, "", "/join");
        setToken(parsed.data);
        if (!email) return;
        const data = await api<JoinPreview>("/api/join", { body: { token: parsed.data, action: "preview" } });
        if (current) setInfo(data);
      } catch (err) {
        if (current) setError(errorMessage(err));
      }
    }
    void open();
    const changed = () => location.reload();
    window.addEventListener("hashchange", changed);
    return () => { current = false; window.removeEventListener("hashchange", changed); };
  }, [email]);

  async function request() {
    setBusy(true);
    setError("");
    try {
      setInfo(await api<JoinPreview>("/api/join", { body: { token, action: "request" } }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="w-full max-w-md space-y-5 rounded-sm border border-rule bg-surface p-7 text-sm [overflow-wrap:anywhere]">
      <h1 className="font-display text-3xl text-ink">{info?.teamName ?? "Join a team"}</h1>
      {error && <p role="alert" className="text-danger">{error}</p>}
      {!error && !info && (!token || email) && <p>Opening invitation...</p>}
      {!email && token && (
        <>
          <p>Sign in to see the team and request access. A team lead reviews each request.</p>
          {google && <a className={btnPrimary + " w-full"} href="/api/auth/google?next=/join">Continue with Google</a>}
          <div className="flex flex-wrap justify-between gap-3">
            <Link className="text-accent" href="/login?next=/join" prefetch={false}>Log in with password</Link>
            <Link className="text-accent" href="/signup?next=/join" prefetch={false}>Create an account</Link>
          </div>
        </>
      )}
      {info?.status === "available" && (
        <>
          <p>Signed in as <strong>{email}</strong>. Leads will see your name and email. Once approved, your teammates can also see them.</p>
          <button className={btnPrimary} disabled={busy} onClick={request}>Request to join</button>
        </>
      )}
      {info?.status === "pending" && (
        <>
          <p role="status">Waiting for a team lead to approve your request. Once approved, the team will appear in Teams.</p>
          <button className={btnSecondary} onClick={() => location.reload()}>Check status</button>
        </>
      )}
      {info?.status === "declined" && <p>Your request is closed. Contact a team lead for a new invitation.</p>}
      {info?.status === "member" && <Link className={btnPrimary} href={"/teams/" + info.teamId}>Open team</Link>}
      <Link className="block text-muted hover:underline" href={email ? "/teams" : "/"}>{email ? "View my teams" : "Back to home"}</Link>
    </main>
  );
}
