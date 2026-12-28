ALTER TABLE "Task" ADD COLUMN "timeZone" TEXT;
CREATE TABLE "TaskOccurrence" (
  "taskId" TEXT NOT NULL REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "dueAt" TIMESTAMP(3) NOT NULL,
  "completedAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("taskId", "dueAt")
);
CREATE INDEX "TaskOccurrence_completedAt_idx" ON "TaskOccurrence"("completedAt");
