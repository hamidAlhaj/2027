-- AlterTable
ALTER TABLE "Goal" ADD COLUMN     "targetMinutes" INTEGER;

-- Enforce at most one active timer (endAt IS NULL) at the database level.
CREATE UNIQUE INDEX "TimeEntry_single_active_idx"
ON "TimeEntry" ((1))
WHERE "endAt" IS NULL;
