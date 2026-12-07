# Contributing

Thanks for working on To-Do. This file covers how to set up, what to check before a change, and how
changes are organised.

## Setup

Follow the quick start in [README.md](README.md). You need Node.js 20 or newer, Docker (or a local
PostgreSQL), and npm.

## Before you open a change

Run these from the project root. All of them must pass, apart from the known ESLint baseline below.

```powershell
npx prisma generate
npx tsc --noEmit
npx vitest run
npx eslint src tests      # 10 problems on main (9 errors, 1 warning); do not add to them
npm run build
```

If you change `prisma/schema.prisma`, create a migration with `npx prisma migrate dev --name <short_name>`,
commit the new folder under `prisma/migrations`, and make the migration additive where you can.
Do not edit an applied migration.

## Where things go

- A new screen: a route under `src/app/(app)/` that renders a component from `src/components/<feature>/`.
- A new rule: pure logic in `src/features/<feature>/` with a unit test in `tests/`.
- A new endpoint: a route handler in `src/app/api/` that parses with Zod (`src/types/`) and calls a service.
- Anything that reads or writes data: a function in `src/services/` that checks ownership or membership first.
- Styling: use tokens from `src/app/globals.css` and the shared classes in `src/components/ui/styles.ts`.
  Read [docs/DESIGN.md](docs/DESIGN.md) before adding a screen.

## Rules of the project

- Every query is scoped to the signed-in user, or to team membership for team data. Never trust an ID from
  the client without checking it.
- Do not change behaviour to satisfy a style rule. Preserve existing tests.
- Do not commit secrets. `.env` is git-ignored; keep it that way.
- Keep API error responses in the shape described in [docs/API.md](docs/API.md).
- Mark anything you could not verify in the change description, for example "not run against a database".

## Commits and pull requests

- Use short, imperative commit subjects ("Add checkpoint log to tasks").
- Link issues with `Closes #n` or `Refs #n`.
- Describe what you verified and what you did not.

## Issues and pull requests

The full lifecycle, labels, branch names, review and merge rules are in [docs/WORKFLOW.md](docs/WORKFLOW.md). The short version:

- Create an issue before you change any file, and put `Closes #n` in the PR description.
- Work on a branch named `<type>/<issue>-<description>`, created from `origin/main`. Never push to `main`.
- An issue closes only when its PR merges. Do not close issues by hand.

See [STARTUP.md](STARTUP.md) for the operating rules.
