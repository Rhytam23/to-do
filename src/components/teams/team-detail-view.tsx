"use client";

import { useState } from "react";
import Link from "next/link";
import { useTeamSnapshot } from "@/hooks/use-team-snapshot";
import { EmptyState } from "@/components/ui/empty-state";
import { btnSecondary } from "@/components/ui/styles";
import { InviteLink } from "./invite-link";
import { TeamRoster } from "./team-roster";
import { TeamRoadmap } from "./team-roadmap";
import { TeamTasks } from "./team-tasks";
import { roleLabel } from "./shared";

/** One team: roster, roadmap and team tasks. Refreshes itself about every 15 seconds while visible. */
export function TeamDetailView({ teamId }: { teamId: string }) {
  const [page, setPage] = useState(1);
  return <TeamPage key={teamId + ":" + page} teamId={teamId} page={page} setPage={setPage} />;
}

function TeamPage({ teamId, page, setPage }: { teamId: string; page: number; setPage: (page: number) => void }) {
  const { snapshot, error, notFound, reload } = useTeamSnapshot(teamId, page);

  if (notFound) {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8">
        <EmptyState
          title="Team not found"
          description="It may have been removed, or you may not be a member."
          action={
            <Link href="/teams" className={btnSecondary}>
              Back to teams
            </Link>
          }
        />
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8">
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : (
          <p className="text-sm text-muted">Loading team…</p>
        )}
      </div>
    );
  }

  const isLead = snapshot.role === "lead";

  return (
    <div className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
      <Link href="/teams" className="mb-4 inline-block text-sm text-muted hover:text-ink">
        Back to teams
      </Link>
      <header className="mb-8 [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-display text-3xl text-ink">{snapshot.team.name}</h1>
          <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent">
            {roleLabel(snapshot.role)}
          </span>
        </div>
        {snapshot.team.description && <p className="mt-2 max-w-2xl text-sm text-muted">{snapshot.team.description}</p>}
        <p aria-live="polite" className="mt-3 text-xs text-muted">
          {error
            ? `Could not refresh just now (${error}). Showing the last update.`
            : "Updates automatically every 15 seconds while this page is open."}
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="space-y-6">
          {isLead && <InviteLink teamId={teamId} link={snapshot.inviteLink} reload={reload} />}
          <TeamRoster
            teamId={teamId}
            members={snapshot.members}
            viewerUserId={snapshot.viewerUserId}
            isLead={isLead}
            onChanged={reload}
          />
          <TeamRoadmap teamId={teamId} phases={snapshot.phases} isLead={isLead} onChanged={reload} />
        </div>
        <div>
          {(page > 1 || snapshot.truncated) && (
            <nav className="mb-4 flex items-center gap-4 text-sm" aria-label="Team task pages">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
              Page {page}
              <button disabled={!snapshot.truncated} onClick={() => setPage(page + 1)}>Next</button>
            </nav>
          )}
          <TeamTasks
            teamId={teamId}
            tasks={snapshot.tasks}
            members={snapshot.members}
            viewerUserId={snapshot.viewerUserId}
            isLead={isLead}
            truncated={false}
            onChanged={reload}
          />
        </div>
      </div>
    </div>
  );
}
