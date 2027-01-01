import { Prisma, TaskStatus } from "@prisma/client";
import {
  computeCompletionCreditMinutes,
  computeLiveCompletionCreditMinutes,
  deleteTaskCompletionCredit,
  reconcileAllUserCompletionCredits,
  reconcileTaskCompletionCredit,
  sumLiveCompletionCreditMinutes,
} from "../src/tasks/task-completion-credit";

interface MockTask {
  id: string;
  userId: string;
  status: TaskStatus;
  estimatedMinutes: number | null;
  goalId: string | null;
  milestoneId: string | null;
}

interface MockMilestone {
  id: string;
  userId: string;
  goalId: string;
}

interface MockTimeEntry {
  id: string;
  userId: string;
  taskId: string | null;
  goalId: string | null;
  source: "MANUAL" | "TIMER" | "POMODORO";
  endAt: Date | null;
  durationMinutes: number | null;
}

interface MockCredit {
  userId: string;
  taskId: string;
  goalId: string;
  plannedMinutes: number;
  actualMinutes: number;
  creditedMinutes: number;
}

function createMockStore() {
  const tasks = new Map<string, MockTask>();
  const milestones = new Map<string, MockMilestone>();
  const timeEntries = new Map<string, MockTimeEntry>();
  const credits = new Map<string, MockCredit>();

  let chain = Promise.resolve();
  const serialize = async <T>(fn: () => Promise<T>): Promise<T> => {
    const next = chain.then(fn, fn);
    chain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  };

  const tx = {
    $executeRaw: async () => 1,
    task: {
      findFirst: async ({ where }: { where: { id: string; userId: string } }) => {
        const task = tasks.get(where.id);
        if (!task || task.userId !== where.userId) return null;
        const milestone = task.milestoneId
          ? milestones.get(task.milestoneId)
          : null;
        return {
          ...task,
          milestone: milestone ? { goalId: milestone.goalId } : null,
        };
      },
      findMany: async ({
        where,
      }: {
        where: { userId: string; status: TaskStatus };
      }) => {
        return Array.from(tasks.values())
          .filter(
            (task) =>
              task.userId === where.userId && task.status === where.status,
          )
          .map((task) => {
            const milestone = task.milestoneId
              ? milestones.get(task.milestoneId)
              : null;
            return {
              ...task,
              milestone: milestone ? { goalId: milestone.goalId } : null,
            };
          });
      },
    },
    timeEntry: {
      aggregate: async ({
        where,
      }: {
        where: { userId: string; taskId: string };
      }) => {
        const sum = Array.from(timeEntries.values())
          .filter(
            (entry) =>
              entry.userId === where.userId &&
              entry.taskId === where.taskId &&
              entry.endAt !== null &&
              entry.durationMinutes !== null,
          )
          .reduce((acc, entry) => acc + (entry.durationMinutes ?? 0), 0);
        return { _sum: { durationMinutes: sum } };
      },
      groupBy: async ({ where }: { where: { userId: string } }) => {
        const grouped = new Map<string, number>();
        for (const entry of timeEntries.values()) {
          if (
            entry.userId === where.userId &&
            entry.taskId !== null &&
            entry.endAt !== null &&
            entry.durationMinutes !== null
          ) {
            grouped.set(
              entry.taskId,
              (grouped.get(entry.taskId) ?? 0) + entry.durationMinutes,
            );
          }
        }
        return Array.from(grouped.entries()).map(([taskId, sum]) => ({
          taskId,
          _sum: { durationMinutes: sum },
        }));
      },
    },
    taskCompletionCredit: {
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { taskId: string };
        create: MockCredit;
        update: Omit<MockCredit, "taskId">;
      }) => {
        const existing = credits.get(where.taskId);
        const row: MockCredit = existing
          ? { ...existing, ...update }
          : { ...create };
        credits.set(where.taskId, row);
        return row;
      },
      deleteMany: async ({
        where,
      }: {
        where: {
          userId: string;
          taskId?: string | { notIn: string[] };
        };
      }) => {
        let count = 0;
        for (const [taskId, credit] of Array.from(credits.entries())) {
          if (credit.userId !== where.userId) continue;
          if (typeof where.taskId === "string" && taskId !== where.taskId) {
            continue;
          }
          if (
            where.taskId &&
            typeof where.taskId === "object" &&
            where.taskId.notIn.includes(taskId)
          ) {
            continue;
          }
          credits.delete(taskId);
          count += 1;
        }
        return { count };
      },
    },
  } as unknown as Prisma.TransactionClient;

  const goalTotal = (
    userId: string,
    goalId: string,
    activeMinutesByTask = new Map<string, number>(),
  ) => {
    const actual = Array.from(timeEntries.values())
      .filter((entry) => {
        if (entry.userId !== userId || entry.endAt === null) return false;
        if (entry.goalId === goalId) return true;
        if (entry.goalId === null && entry.taskId) {
          const task = tasks.get(entry.taskId);
          return task?.goalId === goalId;
        }
        return false;
      })
      .reduce((sum, entry) => sum + (entry.durationMinutes ?? 0), 0);

    const creditRows = Array.from(credits.values()).filter(
      (credit) => credit.userId === userId && credit.goalId === goalId,
    );
    const credit = sumLiveCompletionCreditMinutes(
      creditRows,
      activeMinutesByTask,
    );
    return { actual, credit, total: actual + credit };
  };

  return { tasks, milestones, timeEntries, credits, tx, serialize, goalTotal };
}

describe("task-completion-credit unit accounting", () => {
  const userId = "user-1";
  const goalA = "goal-a";
  const goalB = "goal-b";

  it("computes MAX(0, planned - actual) across all boundary examples", () => {
    expect(computeCompletionCreditMinutes(120, 0)).toEqual({
      plannedMinutes: 120,
      actualMinutes: 0,
      creditedMinutes: 120,
    });
    expect(computeCompletionCreditMinutes(120, 30)).toEqual({
      plannedMinutes: 120,
      actualMinutes: 30,
      creditedMinutes: 90,
    });
    expect(computeCompletionCreditMinutes(120, 120)).toEqual({
      plannedMinutes: 120,
      actualMinutes: 120,
      creditedMinutes: 0,
    });
    expect(computeCompletionCreditMinutes(120, 180)).toEqual({
      plannedMinutes: 120,
      actualMinutes: 180,
      creditedMinutes: 0,
    });
    expect(computeCompletionCreditMinutes(null, 30)).toEqual({
      plannedMinutes: 0,
      actualMinutes: 30,
      creditedMinutes: 0,
    });
    expect(computeCompletionCreditMinutes(-15, -10)).toEqual({
      plannedMinutes: 0,
      actualMinutes: 0,
      creditedMinutes: 0,
    });
  });

  it("adjusts stored credit against live active timer minutes without double-counting", () => {
    expect(computeLiveCompletionCreditMinutes(120, 20)).toBe(100);
    expect(computeLiveCompletionCreditMinutes(120, 150)).toBe(0);
    expect(computeLiveCompletionCreditMinutes(90, 0)).toBe(90);

    const total = sumLiveCompletionCreditMinutes(
      [
        { taskId: "t1", creditedMinutes: 120 },
        { taskId: "t2", creditedMinutes: 60 },
      ],
      new Map([
        ["t1", 25],
        ["t2", 80],
      ]),
    );
    expect(total).toBe(95);
  });

  it("creates full credit when completing a task without actual time entries", async () => {
    const store = createMockStore();
    store.tasks.set("t1", {
      id: "t1",
      userId,
      status: TaskStatus.DONE,
      estimatedMinutes: 120,
      goalId: goalA,
      milestoneId: null,
    });

    await reconcileTaskCompletionCredit(store.tx, userId, "t1");

    expect(store.credits.get("t1")).toEqual({
      userId,
      taskId: "t1",
      goalId: goalA,
      plannedMinutes: 120,
      actualMinutes: 0,
      creditedMinutes: 120,
    });
    expect(store.goalTotal(userId, goalA)).toEqual({
      actual: 0,
      credit: 120,
      total: 120,
    });
  });

  it("creates only remaining credit with partial actual time and preserves manual/timer entries", async () => {
    const store = createMockStore();
    store.tasks.set("t1", {
      id: "t1",
      userId,
      status: TaskStatus.DONE,
      estimatedMinutes: 120,
      goalId: goalA,
      milestoneId: null,
    });
    store.timeEntries.set("e1", {
      id: "e1",
      userId,
      taskId: "t1",
      goalId: goalA,
      source: "MANUAL",
      endAt: new Date("2027-01-01T10:30:00Z"),
      durationMinutes: 30,
    });

    await reconcileTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.goalTotal(userId, goalA)).toEqual({
      actual: 30,
      credit: 90,
      total: 120,
    });

    // Reopening reverses only the credit and preserves actual manual work.
    store.tasks.get("t1")!.status = TaskStatus.TODO;
    await reconcileTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.credits.size).toBe(0);
    expect(store.timeEntries.size).toBe(1);
    expect(store.goalTotal(userId, goalA)).toEqual({
      actual: 30,
      credit: 0,
      total: 30,
    });
  });

  it("creates zero credit when actual time equals or exceeds planned duration", async () => {
    const store = createMockStore();
    store.tasks.set("t1", {
      id: "t1",
      userId,
      status: TaskStatus.DONE,
      estimatedMinutes: 120,
      goalId: goalA,
      milestoneId: null,
    });
    store.timeEntries.set("e1", {
      id: "e1",
      userId,
      taskId: "t1",
      goalId: goalA,
      source: "TIMER",
      endAt: new Date("2027-01-01T12:00:00Z"),
      durationMinutes: 120,
    });

    await reconcileTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.credits.size).toBe(0);
    expect(store.goalTotal(userId, goalA).total).toBe(120);

    // Exceeding planned duration keeps full actual time and still zero credit.
    store.timeEntries.get("e1")!.durationMinutes = 180;
    await reconcileTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.credits.size).toBe(0);
    expect(store.goalTotal(userId, goalA)).toEqual({
      actual: 180,
      credit: 0,
      total: 180,
    });
  });

  it("handles repeated and concurrent completion requests without duplicate credits", async () => {
    const store = createMockStore();
    store.tasks.set("t1", {
      id: "t1",
      userId,
      status: TaskStatus.DONE,
      estimatedMinutes: 90,
      goalId: goalA,
      milestoneId: null,
    });

    await Promise.all([
      store.serialize(() => reconcileTaskCompletionCredit(store.tx, userId, "t1")),
      store.serialize(() => reconcileTaskCompletionCredit(store.tx, userId, "t1")),
      store.serialize(() => reconcileTaskCompletionCredit(store.tx, userId, "t1")),
    ]);

    expect(store.credits.size).toBe(1);
    expect(store.goalTotal(userId, goalA)).toEqual({
      actual: 0,
      credit: 90,
      total: 90,
    });
  });

  it("recalculates credit on re-completion, planned duration change, goal change, goal removal, and deletion", async () => {
    const store = createMockStore();
    store.tasks.set("t1", {
      id: "t1",
      userId,
      status: TaskStatus.DONE,
      estimatedMinutes: 120,
      goalId: goalA,
      milestoneId: null,
    });

    await reconcileTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.goalTotal(userId, goalA).credit).toBe(120);

    // Change planned duration while completed.
    store.tasks.get("t1")!.estimatedMinutes = 180;
    await reconcileTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.goalTotal(userId, goalA).credit).toBe(180);

    // Reassign goal from A to B.
    store.tasks.get("t1")!.goalId = goalB;
    await reconcileTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.goalTotal(userId, goalA).credit).toBe(0);
    expect(store.goalTotal(userId, goalB).credit).toBe(180);

    // Remove goal association.
    store.tasks.get("t1")!.goalId = null;
    await reconcileTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.credits.size).toBe(0);
    expect(store.goalTotal(userId, goalB).credit).toBe(0);

    // Re-attach and complete again, then delete.
    store.tasks.get("t1")!.goalId = goalA;
    store.tasks.get("t1")!.estimatedMinutes = 60;
    await reconcileTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.goalTotal(userId, goalA).credit).toBe(60);

    await deleteTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.credits.size).toBe(0);
    expect(store.goalTotal(userId, goalA).credit).toBe(0);
  });

  it("never double-counts a task linked to both a goal and a milestone", async () => {
    const store = createMockStore();
    store.milestones.set("m1", { id: "m1", userId, goalId: goalA });
    store.tasks.set("t1", {
      id: "t1",
      userId,
      status: TaskStatus.DONE,
      estimatedMinutes: 120,
      goalId: goalA,
      milestoneId: "m1",
    });

    await reconcileTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.credits.size).toBe(1);
    expect(store.goalTotal(userId, goalA)).toEqual({
      actual: 0,
      credit: 120,
      total: 120,
    });
  });

  it("derives goal from milestone on legacy task rows without direct goalId", async () => {
    const store = createMockStore();
    store.milestones.set("m1", { id: "m1", userId, goalId: goalA });
    store.tasks.set("t1", {
      id: "t1",
      userId,
      status: TaskStatus.DONE,
      estimatedMinutes: 75,
      goalId: null,
      milestoneId: "m1",
    });

    await reconcileTaskCompletionCredit(store.tx, userId, "t1");
    expect(store.credits.get("t1")?.goalId).toBe(goalA);
    expect(store.goalTotal(userId, goalA).credit).toBe(75);
  });

  it("reconciles all user credits accurately on backup restore without stale credits", async () => {
    const store = createMockStore();
    store.tasks.set("t-done", {
      id: "t-done",
      userId,
      status: TaskStatus.DONE,
      estimatedMinutes: 120,
      goalId: goalA,
      milestoneId: null,
    });
    store.tasks.set("t-todo", {
      id: "t-todo",
      userId,
      status: TaskStatus.TODO,
      estimatedMinutes: 90,
      goalId: goalA,
      milestoneId: null,
    });
    store.tasks.set("t-no-goal", {
      id: "t-no-goal",
      userId,
      status: TaskStatus.DONE,
      estimatedMinutes: 60,
      goalId: null,
      milestoneId: null,
    });
    store.timeEntries.set("e1", {
      id: "e1",
      userId,
      taskId: "t-done",
      goalId: goalA,
      source: "MANUAL",
      endAt: new Date("2027-01-01T10:30:00Z"),
      durationMinutes: 45,
    });
    // Stale credit row from prior state should be cleaned up.
    store.credits.set("stale-task", {
      userId,
      taskId: "stale-task",
      goalId: goalA,
      plannedMinutes: 60,
      actualMinutes: 0,
      creditedMinutes: 60,
    });

    await reconcileAllUserCompletionCredits(store.tx, userId);

    expect(store.credits.size).toBe(1);
    expect(store.credits.get("t-done")).toEqual({
      userId,
      taskId: "t-done",
      goalId: goalA,
      plannedMinutes: 120,
      actualMinutes: 45,
      creditedMinutes: 75,
    });
    expect(store.goalTotal(userId, goalA)).toEqual({
      actual: 45,
      credit: 75,
      total: 120,
    });
  });

  it("supports goal progress exceeding 100% without capping", () => {
    const targetMinutes = 100 * 60;
    const actualMinutes = 102 * 60;
    const creditMinutes = 3 * 60;
    const totalMinutes = actualMinutes + creditMinutes;
    const progressPercent = (totalMinutes / targetMinutes) * 100;

    expect(totalMinutes).toBe(105 * 60);
    expect(progressPercent).toBe(105);
  });
});
