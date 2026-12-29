# Deployment

The app runs on Vercel's default Node.js runtime (Fluid Compute) and needs a hosted PostgreSQL database.
Builds do not touch the database. Migrations are a separate step you run once per new migration.

## 1. Create a PostgreSQL database

- **Vercel Marketplace Postgres (Neon):** in the Vercel dashboard, open the project, go to **Storage** (or **Marketplace**), and add **Neon Postgres**. If the integration names the connection string `POSTGRES_URL`, copy that value into `DATABASE_URL`.
- **Supabase:** create a project and copy the connection strings from **Connect**. Use the pooler (port 6543) for `DATABASE_URL` and append `?pgbouncer=true`. Use the direct connection (port 5432) for `DIRECT_URL` and for migrations.

## 2. Environment variables

Set these in **Vercel → Project → Settings → Environment Variables** for Production (and Preview if previews need them).

| Variable | Required | Example | Notes |
|---|---|---|---|
| `DATABASE_URL` | Yes | `postgresql://user:password@host/db?sslmode=require` | Runtime connection string. Secret. |
| `DIRECT_URL` | Yes for migrations | `postgresql://...:5432/...` | Direct connection used by migrations. Secret. |
| `APP_URL` | Yes | `https://your-project.vercel.app` | Public URL, no trailing slash. Used for Google redirects and links. |
| `GOOGLE_CLIENT_ID` | No | `1234-abc.apps.googleusercontent.com` | Leave empty to hide Google sign-in |
| `GOOGLE_CLIENT_SECRET` | No | `GOCSPX-...` | Secret. Set together with `GOOGLE_CLIENT_ID`. |
| `RESEND_API_KEY` | Yes for email | `re_...` | Sends password-reset and team invitation emails. Secret. In production, sends fail until it is set. |
| `MAIL_FROM` | Yes for email | `To-do <noreply@your-domain.com>` | Sender address; the domain must be verified with Resend. |
| `CRON_SECRET` | No | a long random string | Protects `/api/cron/reminders`. Without it that route returns 503. Secret. |

Google sign-in needs this redirect URI in the Google Cloud OAuth client:
`<APP_URL>/api/auth/google/callback`. Preview deployments have other URLs, so Google sign-in works on the
production URL unless each preview URL is also added.

## 3. Apply migrations

Run this from a terminal on your machine, with the production URL in `DIRECT_URL` and the runtime connection in `DATABASE_URL`:

```powershell
$env:DATABASE_URL = "postgresql://user:password@host/db?sslmode=require"
$env:DIRECT_URL = "postgresql://user:password@direct-host/db?sslmode=require"
npx prisma migrate deploy
Remove-Item Env:DIRECT_URL
Remove-Item Env:DATABASE_URL
```

`migrate deploy` applies only migrations that are in `prisma/migrations` and have not run yet. It does not
delete data. Do not commit the connection string.

**Before you deploy a version with new migrations, apply them first.** If the code expects a column the
database does not have, requests that touch it fail. For example, the v0.1 code reads `User.avatarUrl`
(added by `20261206130000_v0_1_features`); without that migration, Google sign-in fails with Prisma error P2022.

## 4. Deploy

Push to the branch Vercel watches, or run `vercel --prod`. Then open `APP_URL`, sign up, and create a task.
Check **Runtime Logs** in Vercel if anything fails.

## Reminders on a schedule

Configure REMINDER_CHANNEL=email, CRON_SECRET, RESEND_API_KEY and MAIL_FROM. Schedule GET /api/cron/reminders every minute with Authorization Bearer followed by the secret. POST also works. Browser delivery remains available without a scheduler. Lost acknowledgements retry after three minutes. Delivery is at least once.

## Checks after deploying

- `GET /` loads and shows the landing page.
- Sign up, create a task, and complete it.
- With Google configured: sign in with Google and check the profile picture loads.
- Runtime errors: in Vercel, open **Runtime Logs** or run `get_runtime_errors` for the last 24 hours.

Set the GitHub repository variable PRODUCTION_APP_URL to the verified HTTPS origin without a trailing slash. A successful Production deployment status runs public smoke checks. Apply migrations before deploying application changes.

## Invite links without a sender domain

Apply 20261229090000_team_links before deploying the new team snapshot. Keep APP_URL equal to the public origin where links are created and opened. Register that exact origin followed by /api/auth/google/callback in Google Cloud. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server. A Vercel hostname works. Use the same tab and origin through sign-in.

For a live check, create a link as a lead, open it in another browser profile and sign in with Google. Request access. Check that the lead sees the expected address and approves the request, then open Teams in the second profile. Revoke the link and confirm the new member keeps access. No email service is required for this flow. Password resets and sending invitation messages still need a mail provider.
