# Roadmap

A living list of what is being worked on, what is planned, and what has been done. **GitHub issues are the source of truth** for every actionable item. Each item here links to its issue. If an item has no issue, it is an idea, not a commitment. Create an issue before you start it (see [STARTUP.md](../STARTUP.md)).

## Current priorities

Security items from the review (open):

- [#30](https://github.com/Rhytam23/to-do/issues/30): choose a mail provider; reset links must stop reaching logs. Blocks password reset in production.
- [#25](https://github.com/Rhytam23/to-do/issues/25): rate limiting on login, signup and password reset. Needs a decision on where counters are stored.
- [#31](https://github.com/Rhytam23/to-do/issues/31): high-severity dependency advisories through Prisma tooling. Needs a planned Prisma upgrade.
- [#27](https://github.com/Rhytam23/to-do/issues/27): signup still reveals registered emails. Needs an email-verification decision.

Repository workflow (in progress):

- [#33](https://github.com/Rhytam23/to-do/issues/33) to [#42](https://github.com/Rhytam23/to-do/issues/42): STARTUP, WORKFLOW, DEVELOPMENT, TESTING, SECURITY, DECISIONS, ROADMAP, RELEASE, templates, PR checks, CI, README.

## Planned improvements

From the ViDo comparison ([#8](https://github.com/Rhytam23/to-do/issues/8)), still open:

- Timestamped checkpoint log per task (partly built: the `TaskCheckpoint` model and its UI exist).
- Show whether a task was completed on time or late.
- Deadline presets (Tomorrow, This week) and a "No priority" filter.
- Weekly and monthly planning calendar that shows tasks and events.
- Completion analytics with weekly and monthly targets (partly built on `/analytics`).
- Team workspaces: email invitations with accept or reject in the notification bell ([#12](https://github.com/Rhytam23/to-do/issues/12)).
- A guest demo at `/preview` with sample data.
- Show the signed-in user's Google name and photo.

Other open items:

- [#4](https://github.com/Rhytam23/to-do/issues/4): reminders only fire while a tab is open. Needs a delivery channel (see `src/features/reminders/delivery.ts`).
- [#7](https://github.com/Rhytam23/to-do/issues/7): check drag-and-drop reorder in production.

## Future considerations

Ideas without issues yet. Open an issue before work starts.

- Estimated time per task, and batching of related tasks.
- Forecast of likely finish dates from completion history.
- Real-time updates in shared team views.
- A nonce-based Content Security Policy to remove `'unsafe-inline'` for scripts.
- API route and database tests (see [TESTING.md](TESTING.md)).

## Completed work

- **v0.1** (2026-12-07, see [CHANGELOG.md](../CHANGELOG.md)): task progress 0 to 100, archive, needs-attention view, home dashboard, teams with invitations and roadmap phases, calendar, analytics, CSV import, checkpoints, Google sign-in, login redirect fix.
- **Security fixes, merged in PR #32:** open redirect after login ([#29](https://github.com/Rhytam23/to-do/issues/29)), security headers ([#26](https://github.com/Rhytam23/to-do/issues/26)), 72-byte password limit and expired-session cleanup ([#28](https://github.com/Rhytam23/to-do/issues/28)).
- **Home summary row and new-task filing line**, merged in PR #32 ([#8](https://github.com/Rhytam23/to-do/issues/8), partly).

## How to update this file

- Move an item to "Completed work" only after its issue is closed by a merged PR.
- Keep links current. Remove an item only if its issue was closed as not planned, and say so in the issue.
