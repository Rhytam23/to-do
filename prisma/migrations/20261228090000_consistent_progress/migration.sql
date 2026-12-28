-- Preserve completion dates and repair records from historical imports.
UPDATE "Task" SET "progress" = 100,
  "completionRecordedAt" = COALESCE("completionRecordedAt", "completedAt")
WHERE "completedAt" IS NOT NULL AND ("progress" <> 100 OR "completionRecordedAt" IS NULL);

UPDATE "Task" SET "progress" = 0, "completionRecordedAt" = NULL, "completionBackdated" = false
WHERE "completedAt" IS NULL AND "progress" = 100;
