# To-Do

A full-stack task manager built with Next.js (App Router), TypeScript, Tailwind CSS and Prisma.
It starts as a general-purpose to-do app and is organised so larger features can be added as
new folders, not rewrites.

## Features

- **Auth:** sign up, log in, log out, forgot/reset password (one-time, 1-hour tokens), Google sign-in (when configured), protected routes, and per-user data isolation.
- **Tasks:** create, edit, delete (soft, with undo), complete (with undo). Fields: title, notes, due date and time, priority (low/medium/high), tags, list, recurrence, reminder, checklist, subtasks.
- **Lists and views:** Today, Upcoming, All, Completed, Inbox (no list), and custom lists (create, rename, delete; deleting moves tasks to Inbox).
- **Search, filter, sort:** search title and notes; filter by priority, tag, due date (overdue, today, next 7 days, no date); sort by manual, due, priority, newest, title.
- **Quick add:** press `Q`, type `Pay rent tomorrow 5pm !high #bills @home`, press Enter. Supports today/tomorrow/weekdays/"in 3 days"/dates, times (5pm, 17:30, noon), `!priority`, `#tags`, `@list`, and `every day|week|month|year|monday`.
- **Recurring tasks:** completing one rolls it to the next occurrence (month ends clamp, e.g. Jan 31 to Feb 28) and resets its checklist.
- **Reminders:** set a reminder time; the open app checks every minute and shows a toast once per reminder.
- **Drag and drop:** reorder in manual sort (pointer, touch, or keyboard via the handle).
- **UI:** collapsible sidebar on desktop, drawer on phones, light/dark/system theme, skeleton loaders, empty states, optimistic updates with rollback, toasts with Undo, keyboard focus styles, `/` to search.

## Quick start (Windows PowerShell)

The app uses PostgreSQL (locally and on Vercel). Start a local Postgres first. Docker is the easiest way:

```powershell
docker run --name todo-pg -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=todo -p 5432:5432 -d postgres:16
```

Then:

```powershell
npm install                # also runs `prisma generate`
Copy-Item .env.example .env   # DATABASE_URL already points at the Docker container above
npx prisma migrate dev     # applies prisma/migrations to the local database
npm run dev                # http://localhost:3000
```

If you have an old `prisma/dev.db` from the SQLite version, delete it. The migration history was rewritten for PostgreSQL, so the old file cannot be migrated.

Other scripts:

```powershell
npm test          # unit tests (Vitest): quick-add parser, recurrence, sorting, views, validation
npm run build     # production build
npm start         # run the production build
npm run db:studio # browse the database
```

Password-reset emails are printed to the server console in development (`[mailer]` lines), because no email provider is configured.

## Deploy to Vercel

The app runs on Vercel's default Node.js runtime (Fluid Compute). It needs a hosted PostgreSQL database, because Vercel's filesystem is read-only and SQLite cannot be used there.

### 1. Create a PostgreSQL database

Use either option. Both work the same way for this app.

- **Vercel Marketplace Postgres (Neon):** in the Vercel dashboard, open the project, go to **Storage** (or **Marketplace**), and add **Neon Postgres**. Copy its connection string. If the integration names it `POSTGRES_URL`, copy that value into `DATABASE_URL`.
- **Supabase:** create a project, then copy the connection string from **Connect**. Use the pooler URL (port 6543) for `DATABASE_URL` and append `?pgbouncer=true`. Use the direct URL (port 5432) for migrations (step 3).

### 2. Set the environment variables

Add these in **Vercel → Project → Settings → Environment Variables**, for Production (and Preview if you want previews to work):

| Variable | Example | Notes |
|---|---|---|
| `DATABASE_URL` | `postgresql://user:password@host/db?sslmode=require` | PostgreSQL connection string from step 1. Secret. |
| `APP_URL` | `https://your-project.vercel.app` | Public URL of the deployment, no trailing slash. Used for Google redirects and links. |
| `GOOGLE_CLIENT_ID` | `1234-abc.apps.googleusercontent.com` | Optional. Leave empty to hide Google sign-in. |
| `GOOGLE_CLIENT_SECRET` | `GOCSPX-...` | Optional. Secret. Set together with `GOOGLE_CLIENT_ID`. |

If you use Google sign-in, add this authorised redirect URI in the Google Cloud OAuth client: `<APP_URL>/api/auth/google/callback` (for example `https://your-project.vercel.app/api/auth/google/callback`). Preview deployments have other URLs, so Google sign-in works on the production URL only unless you add each preview URL too.

### 3. Apply the database migrations

Builds do not run migrations, so the database schema must be applied once, and again after any new migration. Run this from a terminal on your machine, with the production `DATABASE_URL` (use the direct URL if you use Supabase's pooler):

```powershell
$env:DATABASE_URL = "postgresql://user:password@host/db?sslmode=require"
npx prisma migrate deploy
Remove-Item Env:DATABASE_URL
```

Do not commit the connection string. `npx prisma migrate deploy` only applies migrations that are already in `prisma/migrations`, and it never deletes data.

### 4. Deploy

Push to the branch Vercel watches, or run `vercel --prod`. Then open `APP_URL`, sign up, and create a task. Check the `Runtime Logs` tab in Vercel if anything fails.

Vercel's build runs `npm install` (which runs `prisma generate`) and then `npm run build`. Neither needs database access.

## Project structure

```
prisma/schema.prisma        data model (single source of truth for the DB)
src/
  app/                      routes only: pages, layouts, API route handlers
    (auth)/                 login, signup, forgot-password, reset-password
    (app)/                  protected shell + today, upcoming, all, completed, inbox, project/[id]
    api/                    REST endpoints (thin: parse with Zod, call a service, return JSON)
  components/               UI grouped by feature: ui/ (primitives), layout/, tasks/, auth/
  hooks/                    client data hooks: useTasks (optimistic), useProjects, useTheme
  services/                 business rules. Every query is scoped by userId.
  features/                 self-contained feature logic: quick-add parser, recurrence,
                            task views and sorting, reminder notifier (pure where possible)
  lib/                      infrastructure: Prisma client, sessions, passwords, errors, API
                            wrapper, mailer, Google OAuth, date helpers, fetch wrapper
  types/                    domain types and Zod schemas (shared client and server)
  proxy.ts                  optimistic redirect for protected pages (Next.js 16 "proxy")
tests/                      Vitest unit tests for task logic
```

Dependency direction: `app -> components/hooks -> lib/http`, and `app/api -> services -> lib/prisma`.
Types and `features/` never import from React or Prisma, so they can be tested and reused.

## Data model

| Table | Key columns | Notes |
|---|---|---|
| `User` | id, email (unique), name, passwordHash?, googleId? (unique) | Google-only accounts have no passwordHash |
| `Session` | id, userId, tokenHash (unique), expiresAt | Random token in an httpOnly cookie; only its SHA-256 is stored |
| `PasswordResetToken` | id, userId, tokenHash (unique), expiresAt, usedAt | One-time, 1-hour |
| `Project` | id, userId, name, color, position | A list. Tasks with no project are in the Inbox |
| `Task` | id, userId, projectId?, parentId?, title, notes, dueAt, dueHasTime, priority, completedAt, position, recurrence, reminderAt, reminderSentAt, deletedAt | `parentId` makes a subtask; `deletedAt` is a soft delete |
| `Tag` | id, userId, name, unique(userId, name) | Lowercased |
| `TaskTag` | taskId, tagId (composite PK) | Many-to-many |
| `ChecklistItem` | id, taskId, title, done, position | Lightweight checklist inside a task |

Indexes: `Task(userId, deletedAt, completedAt)`, `Task(userId, dueAt)`, `Task(userId, projectId, position)`, `Task(parentId)`.

Full DDL: `prisma/migrations/*/migration.sql`.

## API

All errors use one shape: `{ "error": { "code", "message", "fields?" } }`. Codes: `BAD_REQUEST`, `VALIDATION_ERROR` (422, with per-field messages), `UNAUTHORIZED`, `NOT_FOUND`, `CONFLICT`, `INTERNAL_ERROR`.

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/signup`, `/login`, `/logout` | Session management |
| POST | `/api/auth/forgot-password`, `/reset-password` | Password reset |
| GET | `/api/auth/google`, `/google/callback` | Google OAuth (state cookie checked) |
| GET | `/api/me` | Current user |
| GET, POST | `/api/tasks` | List (query: status, projectId or `none`, q, priority, tag, dueFrom, dueTo, noDue, sort) / create |
| GET, PATCH, DELETE | `/api/tasks/:id` | Read / update (incl. `completed`, `checklist`, `tags`) / soft delete |
| POST | `/api/tasks/:id/restore` | Undo a delete |
| POST | `/api/tasks/reorder` | Save a manual order |
| GET, POST | `/api/projects` | List (with open counts) / create |
| PATCH, DELETE | `/api/projects/:id` | Rename or recolor / delete |
| GET | `/api/tags` | Tags with counts |
| POST | `/api/reminders/due` | Claim reminders that are due (marks them sent) |

## Decisions I made (and why)

- **Prisma + PostgreSQL everywhere.** The first version used SQLite for local development. It cannot run on Vercel, whose filesystem is read-only, so the datasource is now PostgreSQL and the migration history was rewritten for it. The schema still avoids native enums and database-specific types, so the choice stays portable across any Postgres host.
- **Case-insensitive search on PostgreSQL.** SQLite's `LIKE` ignored case, but PostgreSQL's does not. Title and notes search sets `mode: "insensitive"` explicitly, so search results do not change.
- **Custom auth instead of a hosted auth service.** Passwords use bcrypt (cost 12). Sessions are random 256-bit tokens, stored hashed, in httpOnly cookies. Login runs a dummy hash compare for unknown emails to avoid timing leaks. Password reset returns the same message whether or not the account exists, and changing the password signs out all sessions.
- **Google OAuth without an SDK.** It is the standard authorization-code flow with a state cookie. The button is shown as an error state when the env vars are missing.
- **Soft delete for undo.** Deleted tasks keep a `deletedAt` timestamp and can be restored. There is no trash screen yet.
- **Recurrence rolls forward.** Completing a recurring task moves its due date to the next occurrence instead of creating a new row, so the completed list stays clean and undo is a simple PATCH.
- **Sorting and filtering on the server, with sorting in memory.** Lists are capped at 1000 rows per query. Sorting lives in `features/tasks/query.ts`, which is pure and tested.
- **Integer positions.** Manual order is saved as a reindex of the visible list. This is simple and fine at personal scale.
- **Proxy is a UX redirect only.** `src/proxy.ts` checks cookie presence. Every protected page and API route re-checks the session in the database.
- **`cacheComponents` is off.** The app is entirely per-user and dynamic, and Next 16's cache-components mode made route handlers fail prerendering.

## Roadmap

1. **Email:** implement `Mailer` with a provider (Resend, Postmark, SES). Reset links already flow through it.
2. **Notifications:** implement the `Notifier` interface in `src/features/reminders/notifier.ts` with browser push (Web Push) or email. The server endpoint already returns due reminders once.
3. **Trash view** for deleted tasks, and undo history beyond the toast.
4. **Deeper subtasks**, and subtask dates. Only one nesting level is allowed today.
5. **Realtime sync** across devices (Supabase Realtime or SSE).
6. **Sharing and collaboration:** add a `ProjectMember` table and check membership in the services. The `userId` scoping pattern makes this a contained change.
7. **Calendar sync** (ICS export, then Google Calendar).
8. **Mobile:** the API is plain JSON, so a React Native or PWA client can reuse it. A PWA manifest is a quick win.
9. **Natural-language dates for other locales** in the quick-add parser.

## Known gaps

- Reminders fire only while a tab is open (polling). They are not background push.
- The sidebar tag chips are labels only. Filtering by tag is available in the filter bar.
- Google sign-in is implemented but needs real OAuth credentials to test end to end.
- Drag-and-drop is covered by the build and type checks, not by an automated browser test.
- Vercel deploys are off for this project until the steps in "Deploy to Vercel" are done.
- Preview deployments cannot complete Google sign-in unless their URL is added to the Google OAuth client.
