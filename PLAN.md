# To-Do App: Build Plan (historical)

> This is the original v1 plan. It is kept for context and is out of date: the app now runs on PostgreSQL, not SQLite, and has teams, analytics and calendar features that this plan does not cover. For the current state see README.md, docs/ARCHITECTURE.md and CHANGELOG.md.

## Goal
A full-stack task manager (Next.js App Router, TypeScript, Tailwind) that starts simple but is structured so large features (sharing, calendar, notifications, AI, mobile) can be added without rewrites.

## Key decisions
| Decision | Choice | Why |
|---|---|---|
| Database | Prisma + SQLite locally (`DATABASE_URL=file:./dev.db`) | Supabase project credentials are not available in this environment, and the brief explicitly allows Prisma + SQLite for local dev. Prisma schema uses only portable types, so switching to Postgres/Supabase is a provider change plus a migration. |
| Auth | Custom: bcrypt password hashes, HMAC-signed httpOnly session cookie, DB-backed sessions, Google OAuth code flow via `fetch`, hashed one-time reset tokens | Avoids depending on a third-party auth service that I cannot provision here. Every auth path is explicit and testable. |
| Password reset email | `Mailer` interface; dev implementation logs the link to the server console | No email provider credentials are available. |
| Validation | Zod schemas in `types/` and `services/validation` | One source of truth for API input. |
| Drag and drop | `@dnd-kit` | Accessible keyboard sensors, works on touch. |
| Tests | Vitest for pure task logic (quick-add parser, recurrence, filtering/sorting, validation) | Fast, no DB needed. |
| Ordering | Integer `position` column (float-free, reindexed on move) | Simple and deterministic. |

## Architecture (layers)
1. **Types** (`src/types`): domain types and Zod schemas. No React, no Prisma.
2. **Lib** (`src/lib`): infra only: Prisma client, session cookie signing, password hashing, errors, mailer, date helpers.
3. **Services** (`src/services`): business logic per feature (tasks, projects, tags, auth). Take a `userId` and never trust client-supplied ownership. Pure functions where possible.
4. **API layer** (`src/app/api/**/route.ts`): thin handlers. Parse with Zod, call a service, map errors through one `handleApiError` so every response has `{ error: { code, message, fields? } }`.
5. **Hooks** (`src/hooks`): client data hooks (`useTasks`, `useProjects`, `useUndo`), with optimistic updates.
6. **Components** (`src/components`): UI grouped by feature (`tasks/`, `projects/`, `layout/`, `ui/`).
7. **Features** (`src/features`): optional per-feature folders for things that grow (reminders, recurrence). Core stays in the layers above.

Request flow: UI component -> hook (optimistic state) -> `fetch /api/...` -> route handler -> `services/*` -> Prisma -> SQLite/Postgres.

## Data model
- `User` (id, email unique, name, passwordHash nullable for Google-only accounts, googleId unique nullable, createdAt)
- `Session` (id, userId, tokenHash, expiresAt)
- `PasswordResetToken` (id, userId, tokenHash, expiresAt, usedAt)
- `Project` (id, userId, name, color, position, isInbox bool, createdAt). Default "Inbox" per user.
- `Task` (id, userId, projectId, title, notes, dueAt nullable, dueHasTime bool, priority enum low|medium|high, completedAt nullable, position, recurrence nullable JSON-as-string (rule), reminderAt nullable, parentTaskId nullable for subtasks, createdAt, updatedAt, deletedAt nullable for soft delete (enables undo))
- `Tag` (id, userId, name, unique per user)
- `TaskTag` (taskId, tagId) composite PK
- `ChecklistItem` (id, taskId, title, done, position). Lightweight checklist. Subtasks are full tasks with `parentTaskId` so they can have a due date later.

Indexes: `Task(userId, completedAt)`, `Task(userId, dueAt)`, `Task(userId, projectId, position)`, `Task(parentTaskId)`.

Every query is scoped by `userId`. That is the "users see only their own data" guarantee, enforced in the service layer and covered by tests.

## Folder structure
```
src/
  app/
    (auth)/login, signup, forgot-password, reset-password
    (app)/layout.tsx          protected shell (sidebar + header)
    (app)/today, upcoming, all, completed, inbox, project/[id]
    api/auth/*, api/tasks/*, api/projects/*, api/tags/*
  components/ui, layout, tasks, projects, auth
  hooks/
  services/   auth.service.ts, task.service.ts, project.service.ts, tag.service.ts
  lib/        prisma.ts, session.ts, password.ts, errors.ts, api.ts, mailer.ts, dates.ts, google.ts
  features/   quick-add/ (parser), recurrence/, reminders/ (notifier interface)
  types/      task.ts, project.ts, auth.ts, api.ts, schemas (zod)
  proxy.ts    protects (app) routes (Next 16 replaced middleware with proxy)
prisma/       schema.prisma, migrations
tests/        vitest unit tests
```

## Build order
1. Scaffold, deps, Prisma schema, migration.
2. Lib + services + types (testable without UI).
3. Auth (credentials, session, Google, reset) and proxy protection.
4. Task/project/tag API routes.
5. UI shell, views, task editor, quick add, search/filter/sort.
6. Subtasks, checklist, recurrence, reminders plumbing.
7. Drag and drop, undo, optimistic updates, skeletons, empty states, theming.
8. Tests, build, run, browser verification.
9. README, .env.example, summary.

## Out of scope for v1 (roadmap in README)
Real email delivery, push notifications, Supabase/Postgres migration, realtime sync, sharing/collaboration, mobile apps, calendar sync.
