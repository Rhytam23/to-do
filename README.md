# To-Do

A daybook for your tasks. Type what you need to do the way you would say it, and see what is due.
Built with Next.js (App Router), TypeScript, Tailwind CSS, Prisma and PostgreSQL.

## What it does

- **Quick add:** press `Q` and type `Pay rent tomorrow 5pm !high #bills @home`. Dates, times, priorities, tags, lists and `every week` are read from the words.
- **Today, Upcoming, All, Completed, Inbox, Archived**, plus lists and categories.
- **Home:** Today, Needs attention (overdue), Upcoming and Recently completed in one place.
- **Progress:** 0 to 100% per task, with a progress log. Completing a task sets progress to 100.
- **Recurring tasks** roll forward to the next occurrence and reset their checklist.
- **Search, filter and sort** by title, notes, priority, tag, due date and list. `/` searches.
- **Undo** for deletes and completions.
- **Reminders** appear while the app is open (see Known limits).
- **Teams (v0.1):** rosters with Lead and Member roles, invitations by email, team tasks with one assignee, and a roadmap of phases.
- **Calendar and analytics:** a planning calendar with task links, and weekly and monthly completion targets.
- **CSV import** with column mapping and duplicate handling.
- **Accounts:** email and password, or Google sign-in when configured. Password reset links are single-use, but they are not yet delivered by email (see Known limits).

The design system is described in [docs/DESIGN.md](docs/DESIGN.md).

## Quick start (Windows PowerShell)

The app uses PostgreSQL locally and on Vercel. Docker is the easiest way to run Postgres locally:

```powershell
docker run --name todo-pg -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=todo -p 5432:5432 -d postgres:16
```

Then:

```powershell
npm install                  # also runs `prisma generate`
Copy-Item .env.example .env  # DATABASE_URL already points at the Docker container above
npx prisma migrate dev       # applies prisma/migrations to the local database
npm run dev                  # http://localhost:3000
```

Other scripts:

```powershell
npm test           # unit tests (Vitest)
npm run build      # production build
npm start          # run the production build
npm run db:studio  # browse the database
```

In development, password-reset links are printed to the server console (`[mailer]` lines), because no email provider is configured.

## Documentation

| Document | What it covers |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, request flow, authentication and background work |
| [docs/DATA-MODEL.md](docs/DATA-MODEL.md) | Tables, columns, migrations and ownership rules |
| [docs/API.md](docs/API.md) | Every route, its method, and the error shape |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Vercel setup, environment variables, migrations and checks |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Node version, environment, database setup, scripts, debugging |
| [docs/TESTING.md](docs/TESTING.md) | Test layers, layout, what is and is not covered |
| [docs/SECURITY.md](docs/SECURITY.md) | Authentication, authorization, headers, open gaps |
| [docs/WORKFLOW.md](docs/WORKFLOW.md) | Issue, branch, PR and merge lifecycle |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Architecture decision records |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Priorities and planned work, linked to issues |
| [docs/RELEASE.md](docs/RELEASE.md) | Versioning, release steps, migration order, rollback |
| [docs/DESIGN.md](docs/DESIGN.md) | Colour, type, shape, motion and the checklist for new screens |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Setup, checks before a change, and where code goes |
| [STARTUP.md](STARTUP.md) | Operating rules for developers and AI agents. Read first. |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each release, and what was not verified |
| [PLAN.md](PLAN.md) | The original build plan (historical) |
| [AGENTS.md](AGENTS.md) | Notes for AI coding agents working on this repo |

## Project structure

```
prisma/schema.prisma   data model (single source of truth)
src/
  app/                 routes only: pages, layouts, API route handlers
  components/          UI grouped by feature
  hooks/               client data hooks (optimistic updates)
  services/            business rules; every query is scoped to the user or team
  features/            pure feature logic, tested without a database
  lib/                 infrastructure: Prisma, sessions, passwords, mailer, Google OAuth
  types/               domain types and Zod schemas
  proxy.ts             redirect for protected pages
tests/                 Vitest unit tests
```

## Contributing

Work starts with a GitHub issue. Create or find one before you change a file, work on a branch named `<type>/<issue>-<description>`, and open a PR that contains `Closes #<issue>`. The issue closes when the PR merges.

Read [STARTUP.md](STARTUP.md) for the rules and [CONTRIBUTING.md](CONTRIBUTING.md) for the checks. The workflow is in [docs/WORKFLOW.md](docs/WORKFLOW.md).

## Known limits

- **Reminders** fire only while a tab is open. The server reminder route is ready but has no delivery channel yet.
- **Invitation and password-reset emails** are not delivered. The mailer only logs to the console, so reset links appear in server logs (issue [#30](https://github.com/Rhytam23/to-do/issues/30)).
- **No rate limiting** on login, signup or password reset yet (issue [#25](https://github.com/Rhytam23/to-do/issues/25)).
- **Drag-and-drop** is covered by type checks and unit tests for the ordering rules, but not yet by a browser test.
- **Team features and the newest analytics, calendar and import code** were merged without a database-backed test run. See [CHANGELOG.md](CHANGELOG.md).
- **Preview deployments** cannot complete Google sign-in unless their URL is added to the Google OAuth client.

## Deploying

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Apply database migrations before you deploy code that needs them.
