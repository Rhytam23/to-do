-- Additive: back-entered completions. completionRecordedAt is the time the finish was
-- entered; completionBackdated marks a finish date the user typed in, not the entry time.
-- NOT APPLIED to the shared database: needs owner approval first (see PR for #57).

-- AlterTable
ALTER TABLE "Task" ADD COLUMN "completionRecordedAt" TIMESTAMP(3),
ADD COLUMN "completionBackdated" BOOLEAN NOT NULL DEFAULT false;

-- Existing completed tasks: the finish was recorded when it was set (no back-entry is known)
UPDATE "Task" SET "completionRecordedAt" = "completedAt" WHERE "completedAt" IS NOT NULL;
