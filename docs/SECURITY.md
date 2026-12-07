# Security

How the app protects accounts and data, what is checked where, and what is still open. This describes the code as it is. Open gaps link to GitHub issues.

**Report a vulnerability privately.** Do not open a public issue or PR for a security problem. Use GitHub private vulnerability reporting on the repository (Security tab). Do not put exploit details, credentials or personal data in a public issue.

## Authentication

- **Passwords** are hashed with bcryptjs at cost 12 (`src/lib/password.ts`). Passwords must be 8 to 128 characters (`src/types/schemas.ts`). bcrypt only uses the first 72 bytes, so longer passwords are rejected.
- **Login** always runs a bcrypt comparison, using a dummy hash when the email is unknown (`DUMMY_HASH`), so response time does not reveal whether an account exists.
- **Sessions** are random 256-bit tokens. Only the SHA-256 hash is stored, in the `Session` table, with an expiry 30 days out (`src/lib/session.ts`). Expired rows are deleted when a user logs in.
- **Cookie** `todo_session`: `httpOnly`, `SameSite=lax`, `Secure` in production, path `/`.
- **Password reset** tokens are random, stored hashed, valid for one hour and single-use. A successful reset deletes every session for that user (`src/services/auth.service.ts`).
- **Google sign-in** uses the authorization code flow without an SDK (`src/lib/google.ts`). The `state` value is stored in an `oauth_state` cookie that lasts 10 minutes and is compared on return (`src/app/api/auth/google/`). An existing email/password account is linked only when Google reports the address as verified.

## Route protection

- `src/proxy.ts` redirects requests without a session cookie away from protected pages. It checks only that the cookie exists. It is a usability gate, not a security control.
- Every protected page and API route checks the session again on the server, through `getCurrentUser` or `requireUser`.

## Authorization and ownership

- **Personal data:** service functions filter by the signed-in user's ID (for example `findFirst({ where: { id, userId } })`). An ID from the client is never trusted alone.
- **Team data:** `requireMembership` in `src/services/team.service.ts` checks membership, and a Lead role where needed. Team task queries are scoped by `teamId`.
- **Task progress:** only the assignee can change a team task's progress (`canChangeProgress` in `src/features/teams/`).
- **Team invitations:** only a Lead can invite. An invitation addressed to someone else is reported as not found, so its existence is not revealed.
- **Mass assignment:** update schemas are Zod objects, which drop unknown fields before they reach Prisma.

## Input validation

- Every request body and query is parsed with Zod (`src/types/`, `src/features/`) before a service runs.
- `src/lib/api.ts` turns thrown errors into one response shape. Known errors return their message. Unknown errors return a generic `INTERNAL_ERROR` and log the original on the server.
- Imports are capped at 1 MB and must be `.csv` multipart uploads (`src/app/api/import/route.ts`).

## Headers and browser protections

`next.config.ts` sends these headers on every route:

- `Content-Security-Policy` with `frame-ancestors 'none'`, `default-src 'self'`, and `object-src 'none'`. Scripts allow `'unsafe-inline'` because Next.js hydration and the theme script need it. A nonce-based policy is a follow-up.
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy` disabling camera, microphone, geolocation, payment and USB.

HSTS is set by Vercel.

Post-login redirects go through `safeNextPath` (`src/lib/safe-redirect.ts`), which accepts only same-origin paths.

## Secrets

- `.env` is git-ignored. `.env.example` holds names and placeholders only.
- `CRON_SECRET` protects `/api/cron/reminders`. The comparison is constant-time, and the route is disabled (503) when the secret is unset (`src/features/reminders/cron-auth.ts`).
- Never put real values in issues, PRs, logs or docs.

## Database

- PostgreSQL through Prisma. The app connects with `DATABASE_URL`, and migrations use `DIRECT_URL`.
- Migrations are additive where possible. See [DATA-MODEL.md](DATA-MODEL.md) and [RELEASE.md](RELEASE.md).
- Foreign keys cascade or set null as documented in the schema. Check the schema before you add a relation.

## Logging

- Unexpected errors are logged with `console.error` and the original error object. Do not log request bodies, passwords, session tokens or reset links.
- **Known problem (issue #30):** the development mailer (`src/lib/mailer.ts`) prints every message, including password-reset links, to the server console. Until a real provider is added, those links appear in logs.

## Open gaps

| Gap | Issue |
|---|---|
| No rate limiting on login, signup, forgot-password or reset-password | [#25](https://github.com/Rhytam23/to-do/issues/25) |
| Signup reveals whether an email is registered | [#27](https://github.com/Rhytam23/to-do/issues/27) |
| Reset links written to logs; reset and invitation emails not delivered | [#30](https://github.com/Rhytam23/to-do/issues/30) |
| Four high-severity dependency advisories through Prisma tooling | [#31](https://github.com/Rhytam23/to-do/issues/31) |
| Inline scripts allowed by CSP | Follow-up to [#26](https://github.com/Rhytam23/to-do/issues/26) (fixed in part) |

## Dependencies

- Run `npm audit --omit=dev` before a release and record the result in the release notes.
- Keep a dependency update in its own PR with its own issue.
- Current status: see issue #31.

## Checklist for a security-related PR

- Ownership or membership is checked before every read and write.
- Input is parsed with Zod.
- Errors do not reveal other users' data.
- No secrets or tokens are logged.
- A test covers the rule where it can be tested in pure logic.
- The PR says what was not verified.
