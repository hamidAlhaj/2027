import { Prisma, TaskStatus } from "@prisma/client";

/**
 * Single authoritative source of truth for task completion credit accounting.
 *
 * Rule:
 *   Completion Credit = MAX(0, Planned Duration - Actual Recorded Time for That Task)
 *
 * Stored in TaskCompletionCredit (never as TimeEntry rows) so credits remain:
 * - identifiable
 * - reversible
 * - strictly separate from actual manual/timer/pomodoro sessions
 * - impossible to duplicate per task (unique taskId)
 */

export interface CompletionCreditCalculation {
  plannedMinutes: number;
  actualMinutes: number;
  creditedMinutes: number;
}

export function computeCompletionCreditMinutes(
  plannedMinutes: number | null | undefined,
  actualMinutes: number | null | undefined,
): CompletionCreditCalculation {
  const safePlanned = Math.max(0, Math.floor(plannedMinutes ?? 0));
  const safeActual = Math.max(0, Math.floor(actualMinutes ?? 0));
  return {
    plannedMinutes: safePlanned,
    actualMinutes: safeActual,
    creditedMinutes: Math.max(0, safePlanned - safeActual),
  };
}

/**
 * Adjusts a task's stored completion credit against any currently active
 * (in-progress or paused) timer minutes on that same task, preventing
 * temporary double-counting before the timer is stopped.
 */
export function computeLiveCompletionCreditMinutes(
  storedCreditedMinutes: number,
  activeTaskMinutes: number,
): number {
  const safeStored = Math.max(0, Math.floor(storedCreditedMinutes));
  const safeActive = Math.max(0, Math.floor(activeTaskMinutes));
  return Math.max(0, safeStored - safeActive);
}

/**
 * Sums live completion credits across credit rows while subtracting any
 * currently active timer minutes recorded on each credited task.
 */
export function sumLiveCompletionCreditMinutes(
  credits: ReadonlyArray<{ taskId: string; creditedMinutes: number }>,
  activeMinutesByTaskId: ReadonlyMap<string, number>,
): number {
  let total = 0;
  for (const credit of credits) {
    const activeForTask = activeMinutesByTaskId.get(credit.taskId) ?? 0;
    total += computeLiveCompletionCreditMinutes(
      credit.creditedMinutes,
      activeForTask,
    );
  }
  return total;
}

/**
 * Per-user transaction advisory lock acquired LAST during task/time mutations
 * so concurrent completion and time-entry transitions serialize without
 * deadlocking against task-order lock (20270001) or TimeEntry FOR UPDATE locks.
 */
export async function acquireCompletionCreditLock(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(20270002, hashtext(${userId}))`;
}

/**
 * Reconciles the single TaskCompletionCredit row for one task inside an
 * active database transaction.
 *
 * Caller should hold acquireCompletionCreditLock(tx, userId).
 */
export async function reconcileTaskCompletionCredit(
  tx: Prisma.TransactionClient,
  userId: string,
  taskId: string,
): Promise<void> {
  const task = await tx.task.findFirst({
    where: { id: taskId, userId },
    select: {
      id: true,
      status: true,
      estimatedMinutes: true,
      goalId: true,
      milestone: {
        select: { goalId: true },
      },
    },
  });

  const effectiveGoalId = task?.goalId ?? task?.milestone?.goalId ?? null;

  if (!task || task.status !== TaskStatus.DONE || !effectiveGoalId) {
    await tx.taskCompletionCredit.deleteMany({
      where: { userId, taskId },
    });
    return;
  }

  const actualAggregate = await tx.timeEntry.aggregate({
    where: {
      userId,
      taskId,
      endAt: { not: null },
      durationMinutes: { not: null },
    },
    _sum: { durationMinutes: true },
  });

  const calculation = computeCompletionCreditMinutes(
    task.estimatedMinutes,
    actualAggregate._sum.durationMinutes ?? 0,
  );

  if (calculation.creditedMinutes <= 0) {
    await tx.taskCompletionCredit.deleteMany({
      where: { userId, taskId },
    });
    return;
  }

  await tx.taskCompletionCredit.upsert({
    where: { taskId: task.id },
    create: {
      userId,
      taskId: task.id,
      goalId: effectiveGoalId,
      plannedMinutes: calculation.plannedMinutes,
      actualMinutes: calculation.actualMinutes,
      creditedMinutes: calculation.creditedMinutes,
    },
    update: {
      userId,
      goalId: effectiveGoalId,
      plannedMinutes: calculation.plannedMinutes,
      actualMinutes: calculation.actualMinutes,
      creditedMinutes: calculation.creditedMinutes,
    },
  });
}

/**
 * Removes any task completion credit explicitly before task deletion.
 * (Also protected at the DB level by ON DELETE CASCADE.)
 */
export async function deleteTaskCompletionCredit(
  tx: Prisma.TransactionClient,
  userId: string,
  taskId: string,
): Promise<void> {
  await tx.taskCompletionCredit.deleteMany({
    where: { userId, taskId },
  });
}

/**
 * Reconciles completion credits for all tasks belonging to a user.
 * Used after backup restore so credits always match restored tasks and entries.
 */
export async function reconcileAllUserCompletionCredits(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<void> {
  await acquireCompletionCreditLock(tx, userId);

  const [tasks, actualGroups] = await Promise.all([
    tx.task.findMany({
      where: {
        userId,
        status: TaskStatus.DONE,
      },
      select: {
        id: true,
        estimatedMinutes: true,
        goalId: true,
        milestone: {
          select: { goalId: true },
        },
      },
    }),
    tx.timeEntry.groupBy({
      by: ["taskId"],
      where: {
        userId,
        taskId: { not: null },
        endAt: { not: null },
        durationMinutes: { not: null },
      },
      _sum: { durationMinutes: true },
    }),
  ]);

  const actualByTaskId = new Map<string, number>();
  for (const row of actualGroups) {
    if (row.taskId) {
      actualByTaskId.set(
        row.taskId,
        Math.max(0, row._sum.durationMinutes ?? 0),
      );
    }
  }

  const keepTaskIds: string[] = [];

  for (const task of tasks) {
    const effectiveGoalId = task.goalId ?? task.milestone?.goalId ?? null;
    if (!effectiveGoalId) {
      continue;
    }

    const calculation = computeCompletionCreditMinutes(
      task.estimatedMinutes,
      actualByTaskId.get(task.id) ?? 0,
    );

    if (calculation.creditedMinutes <= 0) {
      continue;
    }

    keepTaskIds.push(task.id);

    await tx.taskCompletionCredit.upsert({
      where: { taskId: task.id },
      create: {
        userId,
        taskId: task.id,
        goalId: effectiveGoalId,
        plannedMinutes: calculation.plannedMinutes,
        actualMinutes: calculation.actualMinutes,
        creditedMinutes: calculation.creditedMinutes,
      },
      update: {
        userId,
        goalId: effectiveGoalId,
        plannedMinutes: calculation.plannedMinutes,
        actualMinutes: calculation.actualMinutes,
        creditedMinutes: calculation.creditedMinutes,
      },
    });
  }

  await tx.taskCompletionCredit.deleteMany({
    where: {
      userId,
      ...(keepTaskIds.length > 0 ? { taskId: { notIn: keepTaskIds } } : {}),
    },
  });
}
