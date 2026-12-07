# Architecture decision records

Decisions that shape the code, recorded with the evidence in the repository. Each entry names the file that shows the decision. New decisions use the template below and get a new number.

## Template

```markdown
## ADR-NNN: <short title>

- **Status:** proposed | accepted | superseded by ADR-NNN
- **Date:** YYYY-MM-DD
- **Issue:** #n

**Context.** What problem or constraint led to the decision.

**Decision.** What we chose.

**Consequences.** What gets easier, what gets harder, what we will need to revisit.

**Evidence.** Files that show the decision in the code.
```

## Decisions in use

### ADR-001: PostgreSQL with Prisma

- **Status:** accepted (in use since the first migration)
- **Context:** the app needs relational data with per-user ownership, transactions and migrations that can run on Vercel.
- **Decision:** PostgreSQL, accessed through Prisma Client. Migrations are SQL files in `prisma/migrations/`.
- **Consequences:** queries are typed. Schema changes need a migration in the same PR. Prisma CLI commands are slow on some local setups, so applying a migration may need a workaround. Dependency advisories currently come through Prisma tooling (issue #31).
- **Evidence:** `prisma/schema.prisma` (datasource `postgresql`, `directUrl`), `prisma/migrations/`, `package.json` (`@prisma/client`, `prisma`).

### ADR-002: Enum-like fields are strings checked by Zod

- **Status:** accepted
- **Context:** database enums are hard to change in migrations.
- **Decision:** the schema stores enum-like fields as plain strings. Zod validates allowed values in `src/types/schemas.ts`.
- **Consequences:** adding a value needs no migration, but the Zod list must change. A bad value in the database is not stopped by the database.
- **Evidence:** the comment at the top of `prisma/schema.prisma`; `src/types/schemas.ts`.

### ADR-003: Database-backed sessions with hashed tokens

- **Status:** accepted
- **Context:** sessions must be revocable (for example after a password reset) without a third-party auth service.
- **Decision:** a random token in an httpOnly cookie; the `Session` table stores its SHA-256 hash. Deleting rows signs a user out everywhere.
- **Consequences:** every protected request reads the database. Expired rows need cleaning up (done at login).
- **Evidence:** `src/lib/session.ts`, `src/services/auth.service.ts` (`resetPassword` deletes sessions).

### ADR-004: Optimistic redirect in the proxy, real checks in the server

- **Status:** accepted
- **Context:** the proxy runs before a page renders, but the Node runtime checks in it do not validate the session.
- **Decision:** `src/proxy.ts` redirects on cookie presence only. Every page and route re-checks the session.
- **Consequences:** a stale cookie can cause redirects; the `expired=1` parameter breaks the loop. The proxy must never be the only check.
- **Evidence:** `src/proxy.ts` (its header comment says it is not security); `src/components/layout/app-shell.tsx`; `src/app/(app)/layout.tsx`.

### ADR-005: Services own data access and ownership checks

- **Status:** accepted
- **Context:** route handlers should stay thin, and ownership rules must be in one place.
- **Decision:** route handlers parse input and call functions in `src/services/`, which scope every query to the user or team.
- **Consequences:** new endpoints have a clear place for checks. Services are harder to unit test without mocks (see `tests/reminders.test.ts`).
- **Evidence:** `src/app/api/*/route.ts`, `src/services/*.ts`, `CONTRIBUTING.md` ("Where things go").

### ADR-006: Pure rules live in `src/features/`

- **Status:** accepted
- **Context:** rules such as recurrence, completion and the teams role matrix must be testable without a database.
- **Decision:** rules are plain functions in `src/features/<name>/` with unit tests in `tests/`.
- **Consequences:** most logic is covered by fast tests. UI and routes have no tests yet (see TESTING.md).
- **Evidence:** `src/features/` directories; `tests/` (18 suites).

### ADR-007: Google sign-in without an SDK

- **Status:** accepted
- **Context:** Google sign-in is one redirect and one token exchange.
- **Decision:** implement the authorization code flow directly with `fetch`.
- **Consequences:** less code to keep up to date. The state cookie and the verified-email rule are our responsibility.
- **Evidence:** `src/lib/google.ts` (header comment: "without an SDK"), `src/app/api/auth/google/`.

### ADR-008: Development mailer prints to the console

- **Status:** accepted as a placeholder; to be superseded
- **Context:** no email provider has been chosen.
- **Decision:** `src/lib/mailer.ts` prints messages to the server console. Its comment says to swap it for a provider.
- **Consequences:** reset links and invitations never reach users, and reset links appear in logs. This must be superseded before production relies on password reset (issue #30).
- **Evidence:** `src/lib/mailer.ts`; the README's note on reset links.

### ADR-009: Design tokens in CSS variables

- **Status:** accepted
- **Context:** light and dark modes must share one palette.
- **Decision:** colours are CSS variables in `src/app/globals.css`, mapped into Tailwind `@theme`. Shared control classes are in `src/components/ui/styles.ts`.
- **Consequences:** a palette change is made in one file. Screens must use tokens, not raw colours.
- **Evidence:** `src/app/globals.css`, `src/components/ui/styles.ts`, `docs/DESIGN.md`.

### ADR-010: One error shape for all API responses

- **Status:** accepted
- **Context:** the client needs one way to show errors and field messages.
- **Decision:** `{ error: { code, message, fields? } }`, with codes listed in `docs/API.md`. `route()` in `src/lib/api.ts` converts thrown errors to this shape.
- **Consequences:** every new error must use an `errors.*` helper or `AppError`. Unknown errors become `INTERNAL_ERROR`.
- **Evidence:** `src/lib/api.ts`, `src/lib/errors.ts`, `docs/API.md`.
