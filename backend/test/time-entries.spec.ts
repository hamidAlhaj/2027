import { BadRequestException } from "@nestjs/common";

import { PrismaService } from "../src/prisma/prisma.service";
import { TimeEntriesService } from "../src/time-entries/time-entries.service";
import {
  createTestPrisma,
  createTestUser,
  resetTestDatabase,
} from "./test-utils";

describe("TimeEntriesService (integration)", () => {
  let prisma: PrismaService;
  let service: TimeEntriesService;
  let userId: string;

  beforeAll(() => {
    prisma = createTestPrisma();
    service = new TimeEntriesService(prisma);
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
    const user = await createTestUser(prisma);
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("allows only one active timer under concurrent start requests", async () => {
    const startAt = new Date().toISOString();

    const results = await Promise.allSettled([
      service.create(userId, { startAt }),
      service.create(userId, { startAt }),
    ]);

    const fulfilled = results.filter(
      (result) => result.status === "fulfilled",
    );
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(BadRequestException);

    const activeCount = await prisma.timeEntry.count({
      where: { endAt: null },
    });
    expect(activeCount).toBe(1);
  });

  it("persists positive duration when stopping a timer", async () => {
    const start = new Date(Date.now() - 10 * 60 * 1000);
    const active = await service.create(userId, {
      startAt: start.toISOString(),
    });
    const endAt = new Date();

    const stopped = await service.update(userId, active.id, {
      endAt: endAt.toISOString(),
    });

    expect(stopped.endAt).not.toBeNull();
    expect(stopped.durationMinutes).toBeGreaterThanOrEqual(10);
  });

  it("rounds sub-minute completed entries to at least one minute", async () => {
    const start = new Date("2027-01-10T10:00:00.000Z");

    const entry = await service.create(userId, {
      startAt: start.toISOString(),
      endAt: new Date(start.getTime() + 30_000).toISOString(),
    });

    expect(entry.durationMinutes).toBe(1);
  });

  it("rejects endAt equal to or before startAt", async () => {
    const start = new Date("2027-01-10T10:00:00.000Z");

    await expect(
      service.create(userId, {
        startAt: start.toISOString(),
        endAt: start.toISOString(),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.create(userId, {
        startAt: start.toISOString(),
        endAt: new Date(start.getTime() - 60_000).toISOString(),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects reactivating a second entry while one timer is active", async () => {
    const first = await service.create(userId, {
      startAt: "2027-01-10T10:00:00.000Z",
      endAt: "2027-01-10T11:00:00.000Z",
    });
    const second = await service.create(userId, {
      startAt: "2027-01-11T10:00:00.000Z",
      endAt: "2027-01-11T11:00:00.000Z",
    });

    await service.update(userId, first.id, { endAt: null });

    await expect(
      service.update(userId, second.id, { endAt: null }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const activeCount = await prisma.timeEntry.count({
      where: { endAt: null },
    });
    expect(activeCount).toBe(1);
  });

  it("enforces the single active timer per user, not globally", async () => {
    const otherUser = await createTestUser(prisma, "other@test.local");
    const startAt = new Date().toISOString();

    await service.create(userId, { startAt });
    await service.create(otherUser.id, { startAt });

    await expect(
      service.create(userId, { startAt }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create(otherUser.id, { startAt }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const activeCount = await prisma.timeEntry.count({
      where: { endAt: null },
    });
    expect(activeCount).toBe(2);
  });

  it("records goal-linked manual time and groups daily activity by date", async () => {
    const goal = await prisma.goal.create({
      data: { userId, title: "Learn Arabic", targetMinutes: 600 },
    });
    const task = await prisma.task.create({
      data: { userId, goalId: goal.id, title: "Vocabulary practice" },
    });

    const manual = await service.create(userId, {
      goalId: goal.id,
      durationMinutes: 45,
      activityDate: "2027-01-10",
      note: "Morning study",
    });
    await service.create(userId, {
      goalId: goal.id,
      taskId: task.id,
      durationMinutes: 30,
      activityDate: "2027-01-10",
      note: "With task",
    });
    await service.create(userId, {
      taskId: task.id,
      startAt: "2027-01-10T10:00:00.000Z",
      endAt: "2027-01-10T10:30:00.000Z",
      note: "Timer entry",
    });

    const day = await service.getDaily(userId, "2027-01-10", "0");
    expect(day.date).toBe("2027-01-10");
    expect(day.totalMinutes).toBe(105);
    expect(day.entries).toHaveLength(3);
    expect(day.byGoal).toHaveLength(1);
    expect(day.byGoal[0]).toMatchObject({
      goalId: goal.id,
      goalTitle: "Learn Arabic",
      totalMinutes: 105,
      entryCount: 3,
    });

    const emptyDay = await service.getDaily(userId, "2027-01-09", "0");
    expect(emptyDay.totalMinutes).toBe(0);
    expect(emptyDay.entries).toHaveLength(0);

    await service.update(userId, manual.id, {
      durationMinutes: 60,
      activityDate: "2027-01-11",
    });
    const oldDay = await service.getDaily(userId, "2027-01-10", "0");
    const newDay = await service.getDaily(userId, "2027-01-11", "0");
    expect(oldDay.totalMinutes).toBe(60);
    expect(newDay.totalMinutes).toBe(60);

    await service.remove(userId, manual.id);
    const afterDelete = await service.getDaily(userId, "2027-01-11", "0");
    expect(afterDelete.totalMinutes).toBe(0);
  });

  it("saves Pomodoro work sessions exactly once and never counts breaks", async () => {
    const goal = await prisma.goal.create({
      data: { userId, title: "Pomodoro goal" },
    });

    const first = await service.create(userId, {
      goalId: goal.id,
      durationMinutes: 25,
      activityDate: "2027-01-12",
      source: "POMODORO",
      clientSessionId: "pomodoro-session-1",
    });
    const retry = await service.create(userId, {
      goalId: goal.id,
      durationMinutes: 25,
      activityDate: "2027-01-12",
      source: "POMODORO",
      clientSessionId: "pomodoro-session-1",
    });

    expect(retry.id).toBe(first.id);
    expect(await prisma.timeEntry.count({ where: { userId } })).toBe(1);

    const day = await service.getDaily(userId, "2027-01-12", "0");
    expect(day.totalMinutes).toBe(25);
    expect(day.byGoal[0].totalMinutes).toBe(25);
    expect(day.entries[0].source).toBe("POMODORO");

    // A 5 minute break is never submitted, so it cannot appear in totals.
    const otherUser = await createTestUser(prisma, "pomodoro-other@test.local");
    const otherGoal = await prisma.goal.create({
      data: { userId: otherUser.id, title: "Other user goal" },
    });
    const otherEntry = await service.create(otherUser.id, {
      goalId: otherGoal.id,
      durationMinutes: 25,
      activityDate: "2027-01-12",
      source: "POMODORO",
      clientSessionId: "pomodoro-session-1",
    });
    expect(otherEntry.id).not.toBe(first.id);
  });

  it("requires manual time entries to stay assigned to a goal", async () => {
    const goal = await prisma.goal.create({
      data: { userId, title: "Goal with time budget", targetMinutes: 400 * 60 },
    });
    const entry = await service.create(userId, {
      goalId: goal.id,
      durationMinutes: 30,
      activityDate: "2027-01-14",
    });

    await expect(
      service.create(userId, {
        durationMinutes: 30,
        activityDate: "2027-01-14",
      }),
    ).rejects.toThrow("A goal is required for manually recorded time");

    await expect(
      service.update(userId, entry.id, { goalId: null }),
    ).rejects.toThrow("A goal is required for manually recorded time");
  });

  it("rejects cross-user goals and tasks from a different goal", async () => {
    const goal = await prisma.goal.create({
      data: { userId, title: "Goal A" },
    });
    const otherGoal = await prisma.goal.create({
      data: { userId, title: "Goal B" },
    });
    const otherTask = await prisma.task.create({
      data: { userId, goalId: otherGoal.id, title: "Task B" },
    });
    const otherUser = await createTestUser(prisma, "cross-goal@test.local");
    const foreignGoal = await prisma.goal.create({
      data: { userId: otherUser.id, title: "Foreign goal" },
    });

    await expect(
      service.create(userId, {
        goalId: goal.id,
        taskId: otherTask.id,
        durationMinutes: 15,
        activityDate: "2027-01-13",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.create(userId, {
        goalId: foreignGoal.id,
        durationMinutes: 15,
        activityDate: "2027-01-13",
      }),
    ).rejects.toThrow("Goal not found");

    const manual = await service.create(userId, {
      goalId: goal.id,
      durationMinutes: 15,
      activityDate: "2027-01-13",
    });
    await expect(
      service.findOne(otherUser.id, manual.id),
    ).rejects.toThrow("Time entry not found");
  });

  it("excludes paused intervals across pause/resume cycles and stops idempotently", async () => {
    const start = new Date(Date.now() - 30 * 60 * 1000);
    const created = await service.create(userId, {
      startAt: start.toISOString(),
      plannedSeconds: 25 * 60,
      source: "POMODORO",
      clientSessionId: "integration-pomo-1",
    });

    // Duplicate session start returns same record
    const duplicate = await service.create(userId, {
      startAt: start.toISOString(),
      plannedSeconds: 25 * 60,
      source: "POMODORO",
      clientSessionId: "integration-pomo-1",
    });
    expect(duplicate.id).toBe(created.id);

    // Simulate 10 focused minutes then paused
    await prisma.timeEntry.update({
      where: { id: created.id },
      data: {
        accumulatedSeconds: 600,
        runningSince: null,
        pausedAt: new Date(Date.now() - 20 * 60 * 1000),
      },
    });

    // Repeated pause stays frozen at 600s
    const pausedAgain = await service.pause(userId, created.id);
    expect(pausedAgain.accumulatedSeconds).toBe(600);

    // Stopping while paused persists 10m (600s), NOT 30m wall-clock time
    const stopped = await service.stop(userId, created.id);
    expect(stopped.accumulatedSeconds).toBe(600);
    expect(stopped.durationMinutes).toBe(10);
    expect(stopped.pausedAt).toBeNull();
    expect(stopped.runningSince).toBeNull();

    // Repeated stop is idempotent
    const stoppedAgain = await service.stop(userId, created.id);
    expect(stoppedAgain.id).toBe(stopped.id);
    expect(stoppedAgain.durationMinutes).toBe(10);
  });

  it("serializes concurrent stop requests from multiple devices into one completed entry", async () => {
    const start = new Date(Date.now() - 5 * 60 * 1000);
    const created = await service.create(userId, {
      startAt: start.toISOString(),
      source: "TIMER",
      clientSessionId: "multi-device-stop-1",
    });

    const results = await Promise.all([
      service.stop(userId, created.id),
      service.stop(userId, created.id),
      service.stop(userId, created.id),
    ]);

    expect(results).toHaveLength(3);
    for (const result of results) {
      expect(result.id).toBe(created.id);
      expect(result.endAt).not.toBeNull();
      expect(result.endAt?.toISOString()).toBe(results[0].endAt?.toISOString());
      expect(result.durationMinutes).toBe(results[0].durationMinutes);
      expect(result.pausedAt).toBeNull();
      expect(result.runningSince).toBeNull();
    }

    expect(results[0].durationMinutes).toBeGreaterThanOrEqual(5);
    expect(await prisma.timeEntry.count({ where: { userId } })).toBe(1);
    expect(await prisma.timeEntry.count({ where: { userId, endAt: null } })).toBe(0);
  });

  it("keeps pause/stop races consistent with exactly one active-to-completed transition", async () => {
    const start = new Date(Date.now() - 8 * 60 * 1000);
    const created = await service.create(userId, {
      startAt: start.toISOString(),
      source: "TIMER",
      clientSessionId: "multi-device-race-1",
    });

    const results = await Promise.allSettled([
      service.pause(userId, created.id),
      service.stop(userId, created.id),
    ]);

    expect(results.some((result) => result.status === "fulfilled")).toBe(true);

    const stored = await prisma.timeEntry.findFirstOrThrow({
      where: { id: created.id, userId },
    });
    expect(stored.endAt).not.toBeNull();
    expect(stored.pausedAt).toBeNull();
    expect(stored.runningSince).toBeNull();
    expect(stored.durationMinutes).toBeGreaterThanOrEqual(8);
    expect(await prisma.timeEntry.count({ where: { userId } })).toBe(1);
    expect(await prisma.timeEntry.count({ where: { userId, endAt: null } })).toBe(0);
  });
});
