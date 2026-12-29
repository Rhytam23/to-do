# Data model

The source of truth is `prisma/schema.prisma`. The DDL is in `prisma/migrations/*/migration.sql`.
The database is PostgreSQL. Enum-like fields are plain strings validated by Zod (`src/types/schemas.ts`),
so the schema does not depend on native database enums.

## Migrations

| Migration | What it does |
|---|---|
| `20261202120000_init_postgres` | Baseline PostgreSQL schema (users, sessions, projects, tasks, tags, checklists) |
| `20261206130000_v0_1_features` | Additive: task progress and archive, checkpoints, categories, teams, invitations, phases, calendar events, import key, Google profile fields, targets. No `DROP` statements. |
| `20261208120000_rate_limit` | Additive: `RateLimit` table for auth attempt counters. |
| `20261209120000_task_start_at` | Additive: `Task.startAt` (nullable, default entry time). Backfills existing rows from `createdAt`. |
| `20261210120000_task_backdated_completion` | Additive: `Task.completionRecordedAt` and `Task.completionBackdated` (default false). Backfills `completionRecordedAt` from `completedAt`. |

Apply with `npx prisma migrate deploy`. Builds do not run migrations. See [DEPLOYMENT.md](DEPLOYMENT.md).

## Rate limiting

`RateLimit` (`key` primary key, `count`, `windowStart`) stores fixed-window attempt counters for the auth routes (issue #25, migration `20261208120000_rate_limit`). Rows are not deleted; a key is reset in place when its window ends. The table is not user data and has no foreign keys.

## Core tables

| Table | Key columns | Notes |
|---|---|---|
| `User` | `id`, `email` (unique), `name`, `passwordHash?`, `googleId?` (unique), `avatarUrl?`, `defaultView`, `defaultSort`, `weeklyTarget?`, `monthlyTarget?` | Google-only accounts have no `passwordHash` |
| `Session` | `tokenHash` (unique), `expiresAt`, `userId` | Only the SHA-256 of the cookie token is stored |
| `PasswordResetToken` | `tokenHash` (unique), `expiresAt`, `usedAt?` | One-time, 1 hour |
| `Project` | `name`, `color`, `position`, `userId` | A list. Tasks with no project are in the Inbox. |
| `Category` | `name`, `color`, unique (`userId`, `name`) | One category per task |
| `Tag` / `TaskTag` | unique (`userId`, `name`) / composite key (`taskId`, `tagId`) | Tags are lower-cased |
| `ChecklistItem` | `title`, `done`, `position`, `taskId` | Lightweight checklist inside a task |

## Task

`Task` holds the work. Important columns:

| Column | Meaning |
|---|---|
| `projectId?`, `categoryId?`, `parentId?` | List, category, and parent task (subtasks) |
| `dueAt?`, `dueHasTime` | Date-only or timed due date |
| `priority` | `low`, `medium` or `high` |
| `progress` | 0 to 100. 100 means completed. |
| `completedAt?` | Set when completed; cleared when progress drops below 100 |
| `completionRecordedAt?` | When the finish was entered. Differs from `completedAt` for a back-entered finish. Cleared on reopen. |
| `completionBackdated` | `true` when the user entered a past finish date (back-entered). Cleared on reopen. |
| `startAt?` | When work started. New tasks without a start date store the entry time. Clearing it on an update resets it to `createdAt`. |
| `archivedAt?` | Archived tasks are hidden from every view except Archived |
| `deletedAt?` | Soft delete, so it can be undone |
| `recurrence?` | `daily`, `weekly`, `monthly` or `yearly`. Completing rolls the due date forward. |
| `reminderAt?`, `reminderSentAt?` | Reminder time and whether it was sent |
| `importKey?` | Stable key for CSV re-import; unique per user |
| `teamId?`, `assigneeId?` | Team task and its single assignee (a team member) |

Indexes: `(userId, deletedAt, completedAt)`, `(userId, dueAt)`, `(userId, projectId, position)`,
`(userId, archivedAt)`, `(teamId, deletedAt)`, `(parentId)`, and unique `(userId, importKey)`.

`TaskCheckpoint` is the progress log for a personal task: `progress`, `note`, `authorId`, `createdAt`.

## Teams (v0.1)

| Table | Key columns | Notes |
|---|---|---|
| `Team` | `name`, `description`, `createdById` | The creator becomes a Lead |
| `TeamMembership` | `role` (`lead` or `member`), unique (`teamId`, `userId`) | The last Lead cannot be removed |
| `TeamInvitation` | `email` (lower-cased), `status` (`pending`, `accepted`, `rejected`), `invitedUserId?` | Only the invited email can accept or reject |
| `TeamPhase` | `name`, `targetDate?`, `status` (`completed`, `active`, `upcoming`), `position` | Roadmap |

## Calendar

`CalendarEvent` has `title`, `startsAt`, `endsAt?`, `allDay`, and an optional `taskId` link to a task planned into it.

## Ownership rules

Every personal query is scoped by `userId`. Team queries check membership before reading or writing, and
return 404 to non-members. These rules are enforced in `src/services/`, not in the UI.

## Account deletion and export (issue #71)

`DELETE /api/me` permanently deletes the signed-in user after password verification (bcrypt, same
check as login). Google-only accounts (no `passwordHash`) are refused with a clear error for now.
`GET /api/me/export` returns the user's own data as JSON (tasks, projects, categories, calendar
events, checkpoints), scoped by `userId`.

Team-lead rule enforced by `src/services/account.service.ts` before deletion:

- If the user is the **only Lead** of a team that still has other members, deletion is refused with
  a clear message asking them to transfer leadership first.
- If the user is the only Lead and the **only member** of a team (a solo team), that team is deleted.
- If the team has **other Leads** besides this user, the team is kept; the user's membership is
  removed by the `User -> TeamMembership` `onDelete: Cascade`.
- Memberships in teams the user does not lead are removed by the same cascade.

Schema cascades on `User` delete remove user-owned rows: sessions, password reset tokens, projects,
tasks (and their tags/checklist/checkpoints/events links via task cascades), tags, categories,
task checkpoints (as author), calendar events, team memberships, and invitations sent by the user
(`invitedBy`). Invitations addressed to the user keep the row with `invitedUserId` set null
(`onDelete: SetNull`). Tasks assigned to the user in other teams keep the row with `assigneeId`
set null (`onDelete: SetNull`). No schema migration was required; this relies on existing cascades.

Migration 20261228120000_schedule_history adds Task.timeZone and TaskOccurrence keyed by task and scheduled instant. New dated repeats use calendar arithmetic in the saved zone. Undo removes that occurrence atomically. Existing rows have unknown zones until edited. Historical completions that have already been overwritten cannot be reconstructed.
Migration 20261228110000_reminder_leases adds an expiring three-minute lease and due index. Only the matching lease may mark its batch delivered.
Migration 20261228100000_invitation_verification adds nullable email verification time and a short-lived challenge digest and expiry. Existing accounts confirm their mailbox when opening invitations. Configure Resend before rollout.
Migration 20261228090000_consistent_progress repairs completed rows below 100% and reopens inconsistent 100% rows with no finish time at 0%. Reimporting an open row preserves unfinished work.

## Shareable team links

Migration 20261229090000_team_links adds TeamInviteLink and TeamJoinRequest. A team has at most one link. Only the SHA-256 digest of its 32 random bytes is stored. The link expires after seven days. Revoking or replacing it deletes its requests without changing memberships. Expiry blocks new requests and approvals. Expired rows remain until replacement or deletion. Requests are unique by link and account. An approved or declined request cannot be submitted again for that link. Deleting a user removes their requests.

Google sign-in can populate the existing User.emailVerifiedAt for a matching, verified Gmail or Google Workspace mailbox. A password account is never automatically attached to a Google account.
