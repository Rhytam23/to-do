# Changelog

All notable changes are listed here. Newest first. Dates are when the change was merged.

## v0.1 (2026-12-07)

Merged in PR #24. Closes milestone v0.1 except for the items below.

### Added
- **Home dashboard:** Today, Needs attention, Upcoming and Recently completed.
- **Progress from 0 to 100%** with a progress log (checkpoints) for personal tasks.
- **Archive:** archived tasks leave the main views and appear in Archived.
- **Teams:** create a team, invite members by email, roster with Lead and Member roles, team tasks with one assignee, and a roadmap of phases.
- **Only the assignee changes a team task's progress.** Leads can edit details and reassign.
- **Planning calendar** with task and event links, and completion analysis per day and week.
- **Analytics** with weekly and monthly targets, saved to your account.
- **Custom categories** with a filter and a manager in Settings.
- **CSV import** with column mapping, status mapping, duplicate handling and row-level errors.
- **Settings:** theme, default view, default sort, account name and categories.
- **On-time and late labels** on completed tasks.
- **Google name and profile photo** on sign-in.
- **Team updates** refresh every 15 seconds while the tab is visible.
- **Reminder cron route** (`/api/cron/reminders`). It needs `CRON_SECRET` and a delivery channel; neither is configured yet.
- Restrained entrance animations on the public pages, disabled for reduced motion.

### Changed
- Sidebar tag chips filter the list.
- Today and Upcoming are grouped. The editor opens as a side sheet on desktop and a bottom sheet on phones.
- Drag-and-drop in a filtered view keeps each task in its own slots (a bug where tasks moved outside the filter is fixed).

### Database
- Additive migration `20261206130000_v0_1_features`. Apply it before using this version.

### Not finished
- Reminders still fire only while a tab is open (#4).
- Drag-and-drop has not been checked in a browser or in production (#7).
- Invitation emails are not delivered: the mailer only logs to the server console (#12).
- Issue #8 tracks the remaining ViDo comparison items.

### Not verified
- Database-backed flows (team permissions under concurrency, calendar, analytics, CSV import under race conditions) were not run against a database when the PR was merged.

## Earlier

- **Redesign and docs pass (unreleased):** new visual system (see [docs/DESIGN.md](docs/DESIGN.md)).
- **Google sign-in:** state cookie fix; callback URL documented.
- **PostgreSQL migration:** switched from SQLite; `DIRECT_URL` for migrations.
- **Public landing page** for signed-out visitors.
- **Initial app:** tasks, lists, quick add, recurrence, reminders while open, drag and drop, undo, themes, email and password sign-in with password reset.
