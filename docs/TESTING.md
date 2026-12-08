# Testing

How the project is tested, what each layer covers, and what is not covered yet. Run the commands from the project root.

## Tools

- **Vitest 3** (`vitest.config.ts`). The `@` alias maps to `src/`. Tests run in the `node` environment.
- **TypeScript**: `npx tsc --noEmit` type-checks the whole project, including tests.
- **ESLint 9** with `eslint-config-next`: `npx eslint src tests`.
- **Production build**: `npm run build`. It runs the TypeScript checks and compiles the app.

## Commands

```powershell
npx tsc --noEmit          # type check
npm test                  # vitest run (all unit tests)
npx eslint src tests      # lint
npm run build             # production build
```

Run one test file with `npx vitest run tests/safe-redirect.test.ts`.

## Test directory

All tests are in `tests/`. The Vitest config includes `tests/**/*.test.ts`. Name a file after the rule or module it tests, with the suffix `.test.ts`.

Current suites (18 files) cover:

| Area | Files |
|---|---|
| Task rules | `task-logic`, `completion`, `checkpoints`, `task-view-query`, `group`, `quick-add`, `reorder`, `do-first` |
| Teams | `teams-rules` |
| Reminders | `reminders` (mocks Prisma) |
| Calendar | `calendar-logic`, `calendar-schemas` |
| Analytics | `analytics-logic` |
| Import | `import-csv`, `import-rules` |
| Profile, categories, auth helpers | `profile`, `auth-prefs`, `categories-schema`, `safe-redirect` |

## Layers

**Unit tests (pure logic).** Most suites. Functions in `src/features/` and `src/types/` take plain values and return plain values. Test edge cases here: date boundaries, empty input, invalid input, and the rules in the docs.

**Schema tests.** Zod schemas in `src/types/` are tested with valid and invalid inputs (for example `profileUpdateSchema`, `categoryUpdateSchema`, `calendar-schemas`). Add one whenever you change a schema.

**Service tests (with mocks).** `tests/reminders.test.ts` replaces `@/lib/prisma` with a mock (`vi.mock`) and checks what a service asks the database to do. Use this pattern for services. Do not connect to a real database from a unit test.

**API tests.** None today. Route handlers in `src/app/api/` are only checked by hand. Adding them is a planned improvement.

**Database tests.** None today. Migrations are applied by hand (see [DATA-MODEL.md](DATA-MODEL.md)). Do not add tests that need a shared database.

**Authorization tests.** None as a dedicated layer. Ownership checks live in `src/services/`, and the team rules in `src/features/teams/` are unit-tested. A test that one user cannot read another user's task is a planned improvement.

**Regression tests.** When you fix a bug, add a test that fails without the fix, if the bug is in pure logic. Name the test after the issue.

## What a PR must report

- The exact commands run and their result (pass, or the count of failures).
- The ESLint count compared with the baseline (9 errors and 1 warning on `main` at the time of writing).
- Anything not run, for example the production build without a database. Say so.

## Not covered by tests

- Routes, the proxy and the layouts (no HTTP tests).
- The database schema and migrations.
- The UI (no component or browser tests).
- Google sign-in and email delivery.

Check these by hand in a browser or with `curl` against `npm run build` and `npm start`, and record what you checked.
