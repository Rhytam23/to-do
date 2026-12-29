# API reference

All routes live under `src/app/api/`. Every route parses input with Zod, calls a service in `src/services/`,
and returns JSON. Every request is scoped to the signed-in user; team routes also check membership.

## Errors

Every error has one shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Title is required.", "fields": { "title": "Title is required." } } }
```

| Status | Code | Meaning |
|---|---|---|
| 400 | `BAD_REQUEST` | Malformed request (for example, invalid JSON) |
| 401 | `UNAUTHORIZED` | No valid session, or wrong credentials |
| 403 | `FORBIDDEN` | Signed in, but the role does not allow the action (for example, a non-assignee changing progress) |
| 404 | `NOT_FOUND` | Missing, or not visible to this user. Team routes return 404 for non-members so they do not reveal that a team exists. |
| 409 | `CONFLICT` | Duplicate or state clash (for example, the last Lead cannot leave a team) |
| 429 | `RATE_LIMITED` | Too many attempts on login, signup, forgot-password or reset-password. The message gives the wait in minutes. |
| 422 | `VALIDATION_ERROR` | Input failed validation; `fields` lists per-field messages |
| 503 | (varies) | Feature disabled or not configured (cron without `CRON_SECRET`, reminder delivery without a channel) |

## Authentication

Sessions are a random token in an httpOnly cookie. The server stores only its SHA-256 hash.
`src/proxy.ts` checks that a cookie exists for protected pages, but every API route checks the session in the database.

## Auth

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/signup` | Create an account with email and password |
| POST | `/api/auth/login` | Log in with email and password |
| POST | `/api/auth/logout` | End the current session |
| POST | `/api/auth/forgot-password` | Request a reset link. Same response whether or not the account exists. |
| POST | `/api/auth/reset-password` | Set a new password with a one-time token (1 hour). Signs out all sessions. |
| GET | `/api/auth/google` | Start Google sign-in (sets the `oauth_state` cookie) |
| GET | `/api/auth/google/callback` | Google redirect target; checks the state cookie |

## Account

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/me` | Current user and preferences |
| PATCH | `/api/me` | Update name and preferences (validated by `profileUpdateSchema` in `src/types/user.ts`) |

## Tasks

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/tasks` | List tasks. Query: `status`, `projectId` (or `none`), `categoryId`, `q`, `priority`, `tag`, `dueFrom`, `dueTo`, `noDue`, `archived`, `completedSince`, `overdueNow`, `overdueDayStart`, `sort` |
| POST | `/api/tasks` | Create a task. Omitting `projectId` places it in a list inferred from the title (created if missing); `null` means Inbox. Omitting `priority` suggests one from the due date in the sent `timeZone`, otherwise medium (issue #146). |
| GET | `/api/tasks/:id` | Read one task |
| PATCH | `/api/tasks/:id` | Update fields, including `completed`, `progress`, `archived`, `checklist`, `tags`, `recurrence` |
| DELETE | `/api/tasks/:id` | Soft delete (undo with restore) |
| POST | `/api/tasks/:id/restore` | Restore the task and only subtasks deleted with it. Repeating the request leaves other deletions intact. |
| GET, POST | `/api/tasks/:id/checkpoints` | POST saves progress and its history entry in one transaction. The response includes the saved task and checkpoint. A repeating task can advance to 0% while the checkpoint records 100%. |
| POST | `/api/tasks/reorder` | Save a manual order for the visible list |
| GET | `/api/tasks/similar?title=` | Earlier personal tasks with the same title (case-insensitive, trimmed). Returns `summary` (`count`, `lastDoneDaysAgo`, `priority`, `deadlineGapDays`) or `null`. Read-only. Used by the new-task hint (#58). |
| POST | `/api/import` | CSV import (1 MB, 2000 rows, UTF-8). Duplicates are skipped or updated. |

Same-day rule: a title can be completed once per local day in the task's time zone. A second completion returns `409 CONFLICT` with `You already completed "<title>" today. Try again on another day.` and writes nothing (issue #145).

Back-entered finish: `completedAt` (ISO) on a PATCH that also sets `progress` to 100 (or `completed: true`). It must not be after now or before `startAt`, and it is rejected for recurring tasks. The server stores `completionBackdated: true` and `completionRecordedAt` set to the request time.

Start date: `startAt` (ISO) on create and update. Leaving it empty stores the entry time; on update, `null` resets it to `createdAt`.

Progress rules: 100 completes the task. Setting progress below 100 clears `completedAt`. Reopening caps
progress at 99. A single PATCH can edit the schedule and complete the task together.
The server checks a submitted finish against the resulting start date and recurrence.
If the task still has a repeat rule and a due date, completion advances that date by
one interval, shifts any reminder by the same amount, resets progress to 0 and
unchecks all checklist items, including those sent in the PATCH. Clearing the rule
or due date allows ordinary completion. A cleared reminder stays cleared.

## Projects, categories, tags

| Method | Path | Purpose |
|---|---|---|
| GET, POST | `/api/projects` | List lists (with open counts) / create a list |
| PATCH, DELETE | `/api/projects/:id` | Rename or recolour / delete (its tasks move to the Inbox) |
| GET, POST | `/api/categories` | List / create a category |
| PATCH, DELETE | `/api/categories/:id` | Rename / delete |
| GET | `/api/tags` | Tags with counts |

## Dashboard, analytics, calendar

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/dashboard/home` | Do first order, Today, Needs attention, Upcoming and Recently completed |
| GET | `/api/dashboard/needs-attention` | Overdue tasks, oldest first. Timed tasks are overdue once their time passes; date-only tasks from the start of the next local day. |
| GET | `/api/analytics` | Completions per week and month against targets |
| PATCH | `/api/analytics/targets` | Save weekly and monthly targets |
| GET | `/api/calendar` | Events and tasks in a range |
| POST | `/api/calendar/events` | Create an event |
| PATCH, DELETE | `/api/calendar/events/:id` | Update / delete an event |
| POST | `/api/calendar/events/:id/import-task` | Create a task from an event |
| POST | `/api/calendar/tasks/:taskId/event` | Put a task on the calendar |

## Reminders

| Method | Path | Purpose |
|---|---|---|
| POST, PATCH | `/api/reminders/due` | Lease and acknowledge a batch of notifications |
| GET, POST | `/api/cron/reminders` | Server cron. Needs `Authorization: Bearer <CRON_SECRET>`. Returns 503 when `CRON_SECRET` is unset or no delivery channel is configured, and then claims nothing. |

## Teams (v0.1)

| Method | Path | Purpose |
|---|---|---|
| GET, POST | `/api/teams` | List my teams / create a team (creator becomes Lead) |
| GET | `/api/teams/:teamId` | Team with roster |
| POST | `/api/teams/:teamId/invitations` | Lead invites by email (409 if already a member or pending) |
| DELETE | `/api/teams/:teamId/members/:userId` | Lead removes a member (the last Lead is protected) |
| GET | `/api/teams/:teamId/snapshot` | Live view data, polled every 15 seconds |
| GET, POST | `/api/teams/:teamId/tasks` | Team tasks with one assignee |
| PATCH | `/api/teams/:teamId/tasks/:taskId` | Only the assignee can change progress; Leads can edit details and reassign |
| GET, POST | `/api/teams/:teamId/phases` | Roadmap phases |
| PATCH, DELETE | `/api/teams/:teamId/phases/:phaseId` | Edit or delete a phase |
| POST | `/api/teams/:teamId/phases/reorder` | Save phase order |
| GET | `/api/invitations` | My pending invitations (shown in the bell) |
| POST | `/api/invitations/:id/accept` | Accept (only the invited email can) |
| POST | `/api/invitations/:id/reject` | Reject (only the invited email can) |

## Not verified

The PR that added the v0.1 routes lists the database-backed behaviour as unverified: team 409s and
race conditions, the calendar and analytics endpoints, and the CSV import under concurrent writes.

Send the browser IANA timeZone for dated task creation, edits and multipart imports. Recurring completions count toward analytics. To undo a rollover send its saved updatedAt as undoOccurrence along with the previous due date and progress.
POST /api/reminders/due leases up to 25 due reminders. PATCH the same route with lease and ids after display. Scheduled delivery uses authenticated GET or POST /api/cron/reminders.
POST /api/invitations/verify with an empty JSON object to email a code, then submit the code within 15 minutes. Pending invitation details and actions require a verified mailbox.
Teams is the default signed-in workspace. GET /api/teams/{teamId}/snapshot accepts a one-based page and the previous opaque version. An unchanged snapshot returns 204 after membership checks. Only current members can load a team. Private lists remain account-scoped.
Home accepts weekStart at local Monday midnight. Needs attention accepts a one-based page of 200 items and returns page, tasks and total.
GET /api/tasks accepts a one-based page. Each page contains up to 1,000 tasks in database order and truncated signals another page. Reorder accepts up to 1,000 open task IDs.
For overdue queries send overdueNow and overdueDayStart together as ISO instants. Timed tasks use the first boundary and date-only tasks use local midnight. Search remains active.

## Shareable invitations

- POST /api/teams/[teamId]/invite-link requires a Lead session. Send JSON with action create to receive linkId and token once. The UI copies the current origin followed by /join# and the token. Each team can create up to 20 links per hour.
- Send action revoke with linkId, or approve or decline with requestId, to the same endpoint. Approvals grant the member role. All decisions serialize on the team row.
- GET /api/teams/[teamId]/snapshot includes inviteLink for leads with an active link. This lists the oldest 100 pending requests with account verification status. Decisions reveal the next requests. Other viewers see null.
- POST /api/join requires a session and JSON containing token and action preview or request. The limit is 60 attempts per account per minute. Only members receive the team ID. Status is available, pending, declined or member. Preview never requests membership.
- GET /api/auth/google?next=/join binds a fixed return path to the existing OAuth state. No user-provided redirect target is forwarded to Google.
