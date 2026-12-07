# Release

How a version is prepared, deployed, verified and rolled back. The deployment steps themselves are in [DEPLOYMENT.md](DEPLOYMENT.md); this document says when and in what order to do them.

## Versioning

- The version is in `package.json` (currently `0.1.0`) and in the heading of each entry in [CHANGELOG.md](../CHANGELOG.md) (for example `## v0.1 (2026-12-07)`).
- Use semantic versioning as far as the project is pre-1.0: a breaking change to data or API bumps the minor version, a fix bumps the patch.
- The milestone name in GitHub (`v0.1`) matches the version.

## Release preparation

1. Confirm every issue in the milestone is closed by a merged PR, or move the open ones to the next milestone.
2. Pull `main` and check that CI passed on the commit you will release.
3. Run the checks in [TESTING.md](TESTING.md): `npx tsc --noEmit`, `npm test`, `npx eslint src tests` (compare with the baseline), `npm run build`.
4. Run `npm audit --omit=dev` and record the result. Known advisories are tracked in issue #31.
5. Check for new migrations: `git diff <last-release-tag> -- prisma/migrations`.

## Changelog

Add a new section at the top of CHANGELOG.md with:

- the version and date;
- **Added**, **Changed** and **Fixed** lists, with issue numbers;
- a **Database** section listing every migration, or "none";
- **Not finished** and **Not verified** lists. Be specific: say what was not run and why.

Do not describe a check as passed unless it was run for that release.

## Migration sequencing

Migrations run **before** the code that needs them is live. The `v0.1` release shows why: the code expected `User.avatarUrl`, and Google sign-in failed with Prisma error P2022 until the migration was applied.

Order for a release that contains migrations:

1. Review the migration SQL in the PR. Check that it is additive, or write down the data risk.
2. Apply it to the production database with `npx prisma migrate deploy`, using the direct connection (see DEPLOYMENT.md).
3. Verify the schema changed (for example a query against the new column).
4. Deploy the code that uses it.

Never edit a migration that has already been applied. Fix forward with a new migration.

## Deployment

The app is deployed from GitHub to Vercel. Pushing or merging to `main` builds the production deployment (see [DEPLOYMENT.md](DEPLOYMENT.md)). Environment variables are set in the Vercel project, not in the repository.

## Verification after deploy

- Open the production URL and log in with a test account.
- Check the home page, a task create and complete, and a team page if teams changed.
- Check the Vercel runtime logs for new errors (`/api/*` routes and `[google]` lines).
- Record what was checked in the release notes. If you did not check something, say so.

## Rollback

- **Code:** redeploy the previous production deployment in Vercel, or revert the merge commit on `main` through a new PR. Do not force-push `main`.
- **Database:** migrations are not reversed automatically. Prefer a new forward migration that fixes the problem. If data was changed, restore from the database provider's backup; check it exists before you start.
- **After a rollback:** reopen or file an issue for the cause, and note it in the CHANGELOG.

## Checklist

- [ ] Milestone issues closed or moved
- [ ] CI green on the release commit
- [ ] Checks run and results recorded
- [ ] `npm audit` recorded
- [ ] CHANGELOG updated, with Database section
- [ ] Migrations applied before code, and verified
- [ ] Post-deploy checks done and recorded
- [ ] Rollback path noted
