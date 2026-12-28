"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError } from "@/lib/http";
import { btnPrimary, cardClass } from "@/components/ui/styles";
import { EmptyState } from "@/components/ui/empty-state";
import { TextArea, TextInput } from "@/components/ui/field";
import type { TeamSummary } from "@/types/team";

/** The /teams page: your teams, and a form to create one. Pending invitations live in the top-bar bell. */
export function TeamsView() {
  const router = useRouter();
  const [teams, setTeams] = useState<TeamSummary[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => api<{ teams: TeamSummary[] }>("/api/teams")
      .then((res) => {
        if (active) { setTeams(res.teams); setLoadError(null); }
      })
      .catch((err: Error) => {
        if (active) setLoadError(err.message);
      });
    void load();
    window.addEventListener("teams:changed", load);
    return () => {
      window.removeEventListener("teams:changed", load);
      active = false;
    };
  }, []);

  async function createTeam(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    setFormError(null);
    try {
      const res = await api<{ team: TeamSummary }>("/api/teams", {
        method: "POST",
        body: { name, description },
      });
      router.push(`/teams/${res.team.id}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fields ?? {});
        setFormError(err.message);
      } else {
        setFormError("Something went wrong. Please try again.");
      }
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-8 sm:px-8">
      <h1 className="mb-2 font-display text-3xl text-ink">Teams</h1>
      <p className="mb-8 text-sm text-muted">Open a shared workspace to assign tasks and plan milestones. Team members see the same roadmap and task list.</p>

      <section aria-labelledby="my-teams" className="mb-10">
        <h2 id="my-teams" className="mb-3 text-base font-semibold text-ink">
          Your teams
        </h2>
        {loadError && (
          <p role="alert" className="text-sm text-danger">
            {loadError}
          </p>
        )}
        {!teams && !loadError && <p className="text-sm text-muted">Loading teams…</p>}
        {teams && teams.length === 0 && (
          <EmptyState
            title="No teams yet"
            description="Create a team below, or accept an invitation from the bell in the top bar."
          />
        )}
        {teams && teams.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2">
            {teams.map((team) => (
              <li key={team.id}>
                <Link
                  href={`/teams/${team.id}`}
                  className={`${cardClass} block p-4 transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-accent`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-semibold text-ink">{team.name}</h3>
                    <span className="shrink-0 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                      {team.role === "lead" ? "Lead" : "Member"}
                    </span>
                  </div>
                  {team.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{team.description}</p>}
                  <p className="mt-3 text-xs text-muted">
                    {team.memberCount} {team.memberCount === 1 ? "member" : "members"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="create-team" className={`${cardClass} p-5`}>
        <h2 id="create-team" className="mb-4 text-base font-semibold text-ink">
          Create a team
        </h2>
        <form onSubmit={createTeam} noValidate className="space-y-4">
          <TextInput
            label="Team name"
            name="name"
            required
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={fieldErrors.name}
          />
          <TextArea
            label="Description (optional)"
            name="description"
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            error={fieldErrors.description}
          />
          {formError && (
            <p role="alert" className="text-sm text-danger">
              {formError}
            </p>
          )}
          <button type="submit" className={btnPrimary} disabled={saving}>
            {saving ? "Creating…" : "Create team"}
          </button>
        </form>
      </section>
    </div>
  );
}
