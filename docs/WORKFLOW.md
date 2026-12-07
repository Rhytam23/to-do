# Workflow

This document describes how work moves from a GitHub issue to a merged pull request. The rules that apply to every change are in [STARTUP.md](../STARTUP.md); this file covers the details.

**Issue first, implement second, PR third, merge last.**

## Issues

- Every independently actionable task has its own issue. Search for an existing one before you create a new one.
- Use the templates in `.github/ISSUE_TEMPLATE/` (bug report, feature request, task, security). Security problems go through GitHub private vulnerability reporting, never a public issue (see [SECURITY.md](SECURITY.md)).
- Every issue has acceptance criteria. An issue without them is not ready to implement.

### Labels

Labels that exist in the repository today:

| Kind | Labels |
|---|---|
| Type | `bug`, `enhancement`, `documentation`, `question`, `duplicate`, `invalid`, `wontfix`, `good first issue`, `help wanted` |
| Area | `area: tasks`, `area: teams`, `area: calendar`, `area: auth`, `area: import`, `area: analytics`, `area: ui`, `accessibility` |

Priority labels do **not** exist yet. Until they are added, record priority in the issue body or on a milestone. Do not invent label names in a template or PR without creating them first.

### Milestones

Issues are grouped by milestone. The repository currently has `v0.1` and a second milestone titled `V0.1`; use `v0.1` and consider removing the duplicate (manual).

## Priorities

Use these meanings when you set priority in an issue body:

- **P0**: security or data-loss problem, or a broken production path. Start now.
- **P1**: needed for the current milestone.
- **P2**: useful, not urgent.
- **P3**: idea, to be considered later.

## Assignment

Assign the issue to the person doing the work when work starts. Unassign it if you stop. An unassigned issue with an open PR is a sign the PR is abandoned (see below).

## Branches

Create each branch from the latest `origin/main`, named `<type>/<issue-number>-<short-description>`:

| Type | Use for |
|---|---|
| `feature/` | New behaviour |
| `fix/` | Bug fixes |
| `refactor/` | Structure with no behaviour change |
| `docs/` | Documentation only |
| `security/` | Security fixes |
| `chore/` | Tooling, templates, dependencies |

One branch per issue. Do not reuse a branch for a second issue.

## Commits

- Short, imperative subject line: "Add task filtering by priority".
- A body when the reason is not obvious.
- Keep unrelated changes out of the commit.

## Pull requests

- Target `main`.
- Put `Closes #<issue>` in the description. The PR check (issue #40) fails without a valid closing keyword (`Closes`, `Fixes` or `Resolves`, followed by `#n`). A plain issue URL does not count.
- Fill in every section of `.github/PULL_REQUEST_TEMPLATE.md`, including "not verified".
- Keep one issue per PR. If a change needs two issues, open two PRs.

## CI

Once issue #41 is merged, the CI workflow runs TypeScript, Vitest, ESLint and the production build on every PR to `main`. A PR must pass CI before merge. Until then, the author runs the commands in [DEVELOPMENT.md](DEVELOPMENT.md) and [TESTING.md](TESTING.md) and reports the results in the PR.

## Review

- Each PR needs at least one review from someone other than its author before it merges.
- Respond to every review comment, either with a change or with a reason in the thread.
- Re-request review after a substantial change.

**Repository setting (manual):** the default branch is not protected today. The GitHub API returns "Branch not protected" for `main`, and no rulesets exist. To enforce this section, a repository admin should add a protection rule or ruleset on `main` with:

- pull requests required, at least one approving review;
- status checks required: the CI job and the PR check, once they exist;
- branch must be up to date before merge;
- force pushes and branch deletion blocked;
- direct pushes blocked for everyone except the admin path the team chooses.

Do not record this as enabled until it has been checked in the repository settings.

## Merge strategy

The repository currently allows merge commits, squash merges and rebase merges. Automatic deletion of head branches is off, and auto-merge is off.

Recommended: **squash merge**, so `main` gets one commit per issue. The squash commit message must keep `Closes #n`. Delete the branch after merge (manual setting, or delete it by hand).

## Automatic issue closure

GitHub closes an issue when a PR containing a closing keyword merges into the default branch (`main`). Two consequences:

- Opening a PR does not close the issue.
- Closing the PR without merging leaves the issue open. Do not close the issue by hand to make up for this.

After a merge, check the issue shows as closed and note it in the PR or issue.

## Blocked issues

If work cannot continue, comment on the issue with the blocker (missing decision, missing access, dependency on another issue) and add the `help wanted` label if someone else could unblock it. Leave the issue open.

## Abandoned PRs

A PR with no activity for 14 days gets a comment asking whether it is still active. After 30 days with no reply, close the PR without merging and leave its issue open with a note that the work was abandoned. Someone can open a new PR later.

## Multiple PRs

- **Stacked work** (PR B needs PR A): open PR B against `main` after PR A merges, or base it on PR A's branch and say so in the description. Merge A first.
- **Overlapping files**: rebase the later branch on `main` after the earlier one merges. Do not merge a PR that is out of date with `main`.
- **Two PRs closing one issue**: avoid it. If it happens, the first PR to merge closes the issue; say in the other PR that it is superseded and close that PR without merging.
