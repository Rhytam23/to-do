ALTER TABLE "Task" ADD COLUMN "reminderLease" TEXT, ADD COLUMN "reminderLeaseUntil" TIMESTAMP(3);
CREATE INDEX "Task_reminderSentAt_reminderAt_idx" ON "Task"("reminderSentAt", "reminderAt");
