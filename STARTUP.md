# STARTUP: operating manual for this repository

Read this before you change anything. It applies to people and to AI coding agents alike.

**ISSUE FIRST. IMPLEMENT SECOND. PR THIRD. MERGE LAST.**

## A. Project overview

A full-stack to-do app (repository `Rhytam23/to-do`, deployed on Vercel). Verified against the code:

- **Personal tasks:** create, edit, complete, archive and restore tasks, with priority, due date and time, notes, tags, checklist items, subtasks, progress (0 to 100), recurrence, reminders, projects, categories, and a progress checkpoint log (`TaskCheckpoint`).
- **Views:** Home (`/home`), Today, Upcoming, All, Completed, Inbox, Archived, Needs attention, project pages, Calendar (`/calendar`), Analytics (`/analytics`), and CSV import (`/import`).
- **Teams:** teams with Lead and member roles, invitations by email, team tasks with assignees (only the assignee can change progress), and a roadmap of phases.
- **Calendar:** events, and the option to turn an event into a task.
- **Accounts:** email and password sign-up and login, and Google sign-in. Password reset exists, but it only logs the reset link (see open issue #30).

**Stack** (from `package.json`): Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Prisma 6 on PostgreSQL, Zod 4 for validation, bcryptjs for password hashing, Vitest for tests, ESLint 9, dnd-kit for drag and drop, lucide-react for icons.

**Architecture** (see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)): route handlers in `src/app/api/` parse input with Zod and call a service. Services in `src/services/` check ownership or team membership, then use Prisma. Pure rules live in `src/features/` with tests in `tests/`. `src/proxy.ts` is an optimistic redirect gate (it checks only whether a session cookie exists). Every protected route and API handler checks the session again on the server.

**Important directories**

| Path | Contents |
|---|---|
| `src/app/` | Pages (`(app)`, `(auth)`), API route handlers, layouts |
| `src/components/` | UI, grouped by feature |
| `src/features/` | Pure logic per feature (recurrence, reminders, import, teams) |
| `src/services/` | Database access with ownership checks |
| `src/lib/` | Session, password, errors, API helpers, mailer, Prisma client |
| `src/types/` | Zod schemas and shared types |
| `prisma/` | `schema.prisma` and migrations |
| `tests/` | Vitest suites |
| `docs/` | Architecture, API, data model, deployment and design documents |

**Important dependencies:** `@prisma/client` and `prisma` (database), `zod` (validation), `bcryptjs` (passwords), `next` and `react` (framework), `vitest` (tests).

## B. Non-negotiable development rules

These rules apply to every change: a one-line documentation fix, a refactor, a dependency update, and a bug fix alike.

1. **No issue, no implementation.** Create a GitHub issue before you modify any project file. If an equivalent issue exists, use it instead of creating a duplicate.
2. **No issue, no PR.** Every PR references its issue with a closing keyword.
3. **One issue, one focused PR.** Do not mix unrelated changes into a PR.
4. **No direct commits to `main`.** Implementation happens on an issue-specific branch.
5. **No unrelated changes.** Do not reformat, rename or restructure code that the issue does not cover.
6. **No undocumented database changes.** A schema change needs a migration in `prisma/migrations/` and a note in the PR (see [docs/DATA-MODEL.md](docs/DATA-MODEL.md)).
7. **No unverified claims.** Say which checks ran and their results. Say which did not run. Never claim a test passed without running it, or that a deployment succeeded without checking it.
8. **No manual issue closure.** An issue closes only when its linked PR merges.

## C. Mandatory development lifecycle

1. Understand the request.
2. Inspect the existing implementation.
3. Search GitHub for an existing issue.
4. Create an issue if none exists.
5. Record the issue number.
6. Write acceptance criteria in the issue.
7. Create a branch named for the issue (section E).
8. Investigate and plan the change.
9. Implement only what the issue covers.
10. Run the checks in section H.
11. Commit with a clear message (section F).
12. Push the branch and open a PR against `main`.
13. Put `Closes #ISSUE_NUMBER` in the PR description.
14. Wait for review and CI.
15. Merge the PR into `main`.
16. Confirm GitHub closed the issue automatically.
17. Verify the behaviour after merge, and say what you checked.

GitHub closes an issue automatically only when a linked PR merges into the default branch. If a PR is closed without merging, the issue stays open. See [docs/WORKFLOW.md](docs/WORKFLOW.md) for labels, priorities and multi-PR cases.

## D. AI agent instructions

An agent must:

- read this file before starting work;
- inspect the current repository state (`git status`, branch, `git log`);
- inspect the relevant GitHub issues and PRs;
- create an issue before any implementation;
- use an issue-specific branch;
- implement only the approved scope;
- run the relevant tests and checks;
- create a PR that references the issue;
- report the actual results, including the failures.

An agent must **never**:

- modify code before the issue exists;
- skip issue creation for a small change;
- invent issue numbers, PR URLs, or test or deployment results;
- push to `main`;
- claim tests passed without running them;
- claim a deployment succeeded without verifying it;
- merge without explicit authorization from the user;
- close an issue by hand to avoid the merge lifecycle.

If GitHub access is unavailable, stop before you change project files and say what access is missing.

## E. Branch naming

Use `<type>/<issue-number>-<short-description>`:

- `feature/42-task-filter-priority`
- `fix/43-recurring-date`
- `refactor/44-team-service`
- `docs/45-workflow`
- `security/46-rate-limit`
- `chore/47-issue-templates`

Create branches from the latest `origin/main`.

## F. Commit conventions

- Short, imperative subject: "Add task filtering by priority", "Fix recurring task date calculation", "Document authentication workflow".
- The body explains why when the reason is not obvious.
- Add the `Co-Authored-By` line when an AI agent wrote the change.

## G. Pull request requirements

Every PR must have:

- the issue it closes, as `Closes #ISSUE_NUMBER` in the description;
- a summary and the problem being solved;
- the implementation details;
- the testing performed, with results;
- database changes, or "none";
- security considerations, or "none";
- screenshots for UI changes;
- a list of anything not verified.

The template is in `.github/PULL_REQUEST_TEMPLATE.md` once issue #39 lands. The PR check (issue #40) fails when the reference is missing.

## H. Definition of done

A task is done only when all of these are true:

- an issue exists, and its acceptance criteria are met;
- the change is committed on its own branch;
- `npx tsc --noEmit` passes;
- `npx vitest run` passes;
- `npx eslint src tests` reports no new problems beyond the known baseline (10 problems on `main` as of this writing: 9 errors and 1 warning; re-check the count before you rely on it);
- `npm run build` passes;
- a PR exists and contains `Closes #ISSUE_NUMBER`;
- the required review is complete and the PR is merged;
- GitHub closed the linked issue;
- post-merge behaviour is verified and reported.

Commands are listed in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) and [docs/TESTING.md](docs/TESTING.md).

## I. Project engineering standards

- **Ownership:** every query is scoped to the signed-in user, or to team membership for team data. Never trust an ID from the client without checking it. See [docs/SECURITY.md](docs/SECURITY.md).
- **Validation:** parse every request body and query with a Zod schema in `src/types/` or `src/features/`. Return errors in the shape described in [docs/API.md](docs/API.md).
- **Database:** Prisma on PostgreSQL. Migrations are additive where possible and never edited after they are applied. See [docs/DATA-MODEL.md](docs/DATA-MODEL.md) and [docs/RELEASE.md](docs/RELEASE.md) for ordering.
- **UI:** tokens from `src/app/globals.css` and shared classes from `src/components/ui/styles.ts`. Read [docs/DESIGN.md](docs/DESIGN.md) before adding a screen.
- **Tests:** pure rules get a unit test in `tests/`. Preserve existing tests; do not weaken them to make a change pass.
- **Secrets:** never commit `.env`. It is git-ignored. `.env.example` holds placeholders only.
- **Documentation:** update the document that covers a change in the same PR. Do not delete useful existing documents.
