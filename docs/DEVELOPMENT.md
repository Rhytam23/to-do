# Development

How to set up and run the app on your machine. For the rules that apply to every change, read [STARTUP.md](../STARTUP.md).

## Requirements

- **Node.js 20.9 or newer.** Next.js 16 declares `>=20.9.0` in its `engines` field. CONTRIBUTING.md says "20 or newer". Other versions have not been tested here.
- **npm.** The repository has a `package-lock.json` and no `packageManager` field, so use npm.
- **PostgreSQL.** Docker is the easiest way to run it locally (see the README).
- **PowerShell** commands below are for Windows. The same `npm` and `npx` commands work on other systems.

## Installation

```powershell
npm install
```

`postinstall` runs `prisma generate`, which builds the Prisma client into `node_modules`. If you change `prisma/schema.prisma`, run `npx prisma generate` again.

## Environment variables

Copy `.env.example` to `.env` (git-ignored) and fill in the values. Names as they appear in `.env.example`:

| Variable | Used for |
|---|---|
| `DATABASE_URL` | PostgreSQL connection for the app (`prisma/schema.prisma`). |
| `APP_URL` | Public URL, used for Google redirect URIs and reset links. Defaults to `http://localhost:3000` in code. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in. Google sign-in is hidden when these are empty. |
| `CRON_SECRET` | Protects `/api/cron/reminders`. Empty keeps the route disabled (503). |

`prisma/schema.prisma` also reads `DIRECT_URL` for migrations. It is **not** listed in `.env.example` today, so add it yourself when you use a pooled database such as Supabase. Adding it to `.env.example` is a documentation gap to fix.

Never commit `.env`, and never paste real values into an issue, PR or log.

## Database setup

```powershell
docker run --name todo-pg -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=todo -p 5432:5432 -d postgres:16
npx prisma migrate dev     # applies prisma/migrations to the local database
```

Migrations live in `prisma/migrations/`. Use `npx prisma migrate dev --name <short_name>` after you change the schema. Do not edit a migration that has already been applied. See [DATA-MODEL.md](DATA-MODEL.md).

## Running locally

```powershell
npm run dev        # development server, http://localhost:3000
npm run build      # production build
npm start          # serve the production build (run npm run build first)
npm run db:studio  # browse the database in Prisma Studio
```

Use `npm run build` followed by `npm start` when you need to check production behaviour, such as security headers or redirects.

## Scripts

From `package.json`:

| Script | Command | Purpose |
|---|---|---|
| `dev` | `next dev` | Development server |
| `build` | `next build` | Production build (also type-checks the app) |
| `start` | `next start` | Serve the production build |
| `lint` | `eslint` | Lint (the project's ESLint config) |
| `test` | `vitest run` | Unit tests |
| `postinstall` | `prisma generate` | Runs after `npm install` |
| `db:migrate` | `prisma migrate dev` | Create and apply a migration |
| `db:studio` | `prisma studio` | Database browser |

The checks in STARTUP.md are the ones to run before a PR: `npx tsc --noEmit`, `npm test`, `npx eslint src tests`, `npm run build`. See [TESTING.md](TESTING.md).

## Debugging

- **Server logs:** errors thrown in route handlers are logged with the prefix `[api] unexpected error`. Google sign-in failures log `[google] sign-in failed`.
- **Password reset and invitations:** with `RESEND_API_KEY` and `MAIL_FROM` set, messages are sent through Resend. Without them, development logs only the recipient and subject (`[mailer] no mail provider configured`); the body, including any reset link, is never logged.
- **Session state:** the session cookie is `todo_session`. It is `httpOnly`, and `Secure` only in production, so local HTTP works.
- **Redirect loops:** `src/proxy.ts` redirects signed-in users away from the login page. A stale cookie can loop, which the `?expired=1` parameter prevents. See [ARCHITECTURE.md](ARCHITECTURE.md).

## Common errors

These were seen in this repository:

- **`The column ... does not exist` (Prisma error P2022):** the database is missing a migration. Run `npx prisma migrate dev`, or apply the missing migration in production (see [RELEASE.md](RELEASE.md)).
- **Missing `DATABASE_URL`:** Prisma fails on the first query. Check `.env` exists and is loaded.
- **Stale Prisma types after a schema change:** run `npx prisma generate`.
- **ESLint reports 10 problems:** the known baseline (9 errors, 1 warning). Only new problems matter.
- **Login redirects back to login:** the session cookie is set but the session row is gone. Sign in again.

## Notes for agents

Read [STARTUP.md](../STARTUP.md) first. Run the commands above and report their real output. Do not claim a command passed unless you ran it.

Theme and sidebar preferences subscribe to browser storage with useSyncExternalStore. The editor is keyed by task ID, so switching tasks resets the draft and subtasks together.
