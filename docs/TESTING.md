# Testing

Run these checks from the repository root with Node 22.

- npm ci installs locked dependencies and generates Prisma Client.
- npx tsc --noEmit checks source and tests.
- npm test runs Vitest in Node. Feature rules and service tests use fixtures and mocks.
- npx eslint src tests --max-warnings=0 enforces a clean lint run.
- npm run build compiles the production app.

## Integration checks

Use a disposable PostgreSQL database on localhost. Set DATABASE_URL and DIRECT_URL to that database. Run npx prisma migrate deploy and set RATE_LIMIT_TEST_DB=1 to include real concurrent database tests. Keep this flag unset against shared databases.

Run node scripts/check-workspace.mjs after building with Chrome installed. It starts a local server on port 3137, creates isolated accounts, verifies private data boundaries and checks verified invitations, assignee-only completion, polling, mobile layout, recurring Undo, reminders, CSV import and large lists. Set REVIEW_OUTPUT to a directory to capture desktop and mobile screenshots. The verification challenge uses a test fixture with external email disabled. It leaves fixtures in the disposable database. GitHub Actions provisions a fresh PostgreSQL service per run.

## Release

Include check results, browser screenshots for UI changes and anything unverified in the PR. External mail, Google OAuth, drag-and-drop and deployment configuration still need environment-specific checks. See DEPLOYMENT.md for smoke checks.

The workspace check also opens a share link in a third browser profile, completes signup, tests access before and after lead approval, and checks expiry, duplicate requests and revocation. Google redirect and mailbox rules use test doubles in Vitest. Use a real Google account only for a separate manual check on a registered OAuth origin.
