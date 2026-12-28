# Architecture

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Prisma 6 on PostgreSQL, Zod 4,
bcryptjs for passwords, dnd-kit for drag and drop, Vitest for unit tests.

## Layers

Code is organised in layers. Each layer may depend only on the ones below it.

```
src/app/            routes only: pages, layouts, API route handlers
src/components/     UI grouped by feature (ui/, layout/, tasks/, teams/, calendar/, analytics/, import/, auth/)
src/hooks/          client data hooks (useTasks with optimistic updates, useProjects, useTheme)
src/services/       business rules. Every query is scoped by the user (or team membership).
src/features/       pure feature logic: quick-add parser, recurrence, sorting, reorder, Do first ranking,
                    teams roles, analytics maths, calendar buckets, CSV import rules, reminder delivery
src/lib/            infrastructure: Prisma client, sessions, passwords, errors, API wrapper,
                    mailer, Google OAuth, dates, fetch wrapper
src/types/          domain types and Zod schemas, shared by client and server
src/proxy.ts        optimistic redirect for protected pages (Next.js 16 "proxy")
prisma/             schema and migrations
tests/              Vitest unit tests for task logic and feature rules
```

Dependency direction: `app -> components/hooks -> lib/http`, and `app/api -> services -> lib/prisma`.
`types/` and `features/` never import React or Prisma, so they can be tested without a database.

## Request flow

1. A component calls a hook (for example `useTasks`), which updates local state immediately.
2. The hook calls `fetch /api/...`.
3. The route handler parses input with Zod, then calls a service.
4. The service checks ownership or membership, applies the business rule, and calls Prisma.
5. Errors go through `errorResponse` so every response has the same error shape.
6. On failure the hook reloads the list, so the UI rolls back.

## Authentication

- Passwords use bcrypt, cost 12. Login compares against a dummy hash for unknown emails, so timing does not reveal accounts.
- Sessions are random 256-bit tokens in httpOnly cookies. Only their hash is stored.
- Google sign-in uses the authorisation-code flow with `fetch`, and a `oauth_state` cookie.
- `src/proxy.ts` checks only that a session cookie exists, to redirect early. Every page and API route checks
  the session in the database.

## Background work

- **Reminders:** the open app checks every minute (`reminder-watcher`). A server route, `/api/cron/reminders`,
  is ready for a delivery channel, but no channel is configured, so it currently returns 503 and sends nothing.
- **Team snapshot:** polled every 15 seconds while the tab is visible.

## Decisions

- **Prisma and PostgreSQL everywhere.** SQLite cannot run on Vercel, whose filesystem is read-only.
  The schema avoids native enums, so the database stays portable across Postgres hosts.
- **Soft delete for undo.** Deleted tasks keep `deletedAt` and can be restored. There is no trash view yet.
- **Completion undo** restores the previous progress. For a dated repeat it also restores the prior
  due date, reminder and checklist. A normal reopen still caps progress at 99.
- **Recurrence rolls forward.** Completing a recurring task moves its due date and keeps the same row.
- **Quick Add** interprets dates and times in the browser's local time. A repeat rule without a date
  starts today. A weekday rule starts on the next matching weekday. A month and day without a year
  use the next valid occurrence, including today. Impossible dates and invalid times stay in the title.
- **Sorting and filtering on the server.** Sorting lives in `features/tasks/query.ts`, which is pure and tested.
- **Integer positions.** Manual order is saved as a reindex of the visible list.
- **`cacheComponents` is off.** The app is per-user and dynamic.
- **Polling for teams.** Server-sent events do not work across serverless instances with an in-process bus.

See [DATA-MODEL.md](DATA-MODEL.md) for the tables and [API.md](API.md) for the routes.

Home counts all matching tasks. Do first ranks the first 500 deadlines (undated tasks last) against the latest 2,000 completions with deadlines in the past year. Only three ranked tasks load their related records. Large lists may have other candidates outside that sample.
