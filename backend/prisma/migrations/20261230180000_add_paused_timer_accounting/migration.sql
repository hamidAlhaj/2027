-- AlterTable: Add server-authoritative paused timer accounting fields to TimeEntry
-- All defaults keep existing historical and active rows fully compatible.
ALTER TABLE "TimeEntry"
ADD COLUMN "accumulatedSeconds" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "runningSince" TIMESTAMP(3),
ADD COLUMN "pausedAt" TIMESTAMP(3),
ADD COLUMN "plannedSeconds" INTEGER;

-- Backfill runningSince for any currently active legacy timer rows
UPDATE "TimeEntry"
SET "runningSince" = "startAt"
WHERE "endAt" IS NULL AND "pausedAt" IS NULL AND "runningSince" IS NULL;

-- Backfill accumulatedSeconds for completed legacy rows from durationMinutes
UPDATE "TimeEntry"
SET "accumulatedSeconds" = "durationMinutes" * 60
WHERE "endAt" IS NOT NULL AND "durationMinutes" IS NOT NULL AND "accumulatedSeconds" = 0;
