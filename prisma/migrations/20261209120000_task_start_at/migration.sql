-- Additive: when work on a task started. Entry time is the default for new rows.
-- NOT APPLIED to the shared database: needs owner approval first (see PR for #56).

-- AlterTable
ALTER TABLE "Task" ADD COLUMN "startAt" TIMESTAMP(3);

-- Backfill existing tasks from their entry time
UPDATE "Task" SET "startAt" = "createdAt" WHERE "startAt" IS NULL;

-- New rows without a value get the entry time
ALTER TABLE "Task" ALTER COLUMN "startAt" SET DEFAULT CURRENT_TIMESTAMP;
