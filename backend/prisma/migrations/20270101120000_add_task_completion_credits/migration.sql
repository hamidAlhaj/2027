-- CreateTable: Isolated, reversible task completion credits separate from actual TimeEntry rows
CREATE TABLE "TaskCompletionCredit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "plannedMinutes" INTEGER NOT NULL,
    "actualMinutes" INTEGER NOT NULL,
    "creditedMinutes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaskCompletionCredit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TaskCompletionCredit_taskId_key" ON "TaskCompletionCredit"("taskId");

-- CreateIndex
CREATE INDEX "TaskCompletionCredit_userId_idx" ON "TaskCompletionCredit"("userId");

-- CreateIndex
CREATE INDEX "TaskCompletionCredit_userId_goalId_idx" ON "TaskCompletionCredit"("userId", "goalId");

-- CreateIndex
CREATE INDEX "TaskCompletionCredit_goalId_idx" ON "TaskCompletionCredit"("goalId");

-- AddForeignKey
ALTER TABLE "TaskCompletionCredit" ADD CONSTRAINT "TaskCompletionCredit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskCompletionCredit" ADD CONSTRAINT "TaskCompletionCredit_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskCompletionCredit" ADD CONSTRAINT "TaskCompletionCredit_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Non-destructive backfill for existing completed tasks linked to a goal with positive estimatedMinutes.
-- Subtracts completed actual recorded TimeEntry minutes so work is never double-counted.
INSERT INTO "TaskCompletionCredit" (
    "id",
    "userId",
    "taskId",
    "goalId",
    "plannedMinutes",
    "actualMinutes",
    "creditedMinutes",
    "createdAt",
    "updatedAt"
)
SELECT
    'tcc_' || t."id",
    t."userId",
    t."id",
    COALESCE(t."goalId", m."goalId"),
    t."estimatedMinutes",
    COALESCE(actual."actualMinutes", 0),
    GREATEST(0, t."estimatedMinutes" - COALESCE(actual."actualMinutes", 0)),
    NOW(),
    NOW()
FROM "Task" t
LEFT JOIN "Milestone" m ON m."id" = t."milestoneId" AND m."userId" = t."userId"
LEFT JOIN (
    SELECT
        e."userId",
        e."taskId",
        SUM(GREATEST(0, COALESCE(e."durationMinutes", 0)))::INTEGER AS "actualMinutes"
    FROM "TimeEntry" e
    WHERE e."taskId" IS NOT NULL
      AND e."endAt" IS NOT NULL
      AND e."durationMinutes" IS NOT NULL
    GROUP BY e."userId", e."taskId"
) actual ON actual."taskId" = t."id" AND actual."userId" = t."userId"
WHERE t."status" = 'DONE'
  AND t."estimatedMinutes" IS NOT NULL
  AND t."estimatedMinutes" > 0
  AND COALESCE(t."goalId", m."goalId") IS NOT NULL
  AND GREATEST(0, t."estimatedMinutes" - COALESCE(actual."actualMinutes", 0)) > 0
ON CONFLICT ("taskId") DO NOTHING;
