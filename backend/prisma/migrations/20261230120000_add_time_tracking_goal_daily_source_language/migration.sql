-- CreateEnum
CREATE TYPE "TimeEntrySource" AS ENUM ('MANUAL', 'TIMER', 'POMODORO');

-- AlterTable: persist the account language preference (additive, default English)
ALTER TABLE "Setting" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';

-- AlterTable: link time entries to goals, track their source and activity date,
-- and keep an optional client session key for idempotent Pomodoro/timer saves.
ALTER TABLE "TimeEntry" ADD COLUMN "goalId" TEXT,
ADD COLUMN "source" "TimeEntrySource" NOT NULL DEFAULT 'MANUAL',
ADD COLUMN "activityDate" TIMESTAMP(3),
ADD COLUMN "clientSessionId" TEXT;

-- Backfill goal ownership for existing tracked time without modifying any rows' time.
UPDATE "TimeEntry" te
SET "goalId" = COALESCE(t."goalId", m."goalId")
FROM "Task" t
LEFT JOIN "Milestone" m ON m."id" = t."milestoneId"
WHERE te."taskId" = t."id" AND te."goalId" IS NULL;

-- CreateIndex
CREATE INDEX "TimeEntry_userId_goalId_idx" ON "TimeEntry"("userId", "goalId");
CREATE INDEX "TimeEntry_userId_activityDate_idx" ON "TimeEntry"("userId", "activityDate");
CREATE INDEX "TimeEntry_goalId_idx" ON "TimeEntry"("goalId");
CREATE UNIQUE INDEX "TimeEntry_userId_clientSessionId_key" ON "TimeEntry"("userId", "clientSessionId");

-- AddForeignKey
ALTER TABLE "TimeEntry" ADD CONSTRAINT "TimeEntry_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
