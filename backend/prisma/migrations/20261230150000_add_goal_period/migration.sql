-- CreateEnum
CREATE TYPE "GoalPeriod" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY', 'SIX_MONTH', 'YEARLY', 'CUSTOM');

-- AlterTable: add goal planning period (additive, default CUSTOM for existing rows)
ALTER TABLE "Goal" ADD COLUMN "period" "GoalPeriod" NOT NULL DEFAULT 'CUSTOM';
