import { TimeEntrySource } from "@prisma/client";

import {
  computePausedTransition,
  computeResumedTransition,
  computeStoppedTransition,
  getEntryEffectiveMinutes,
  getEntryElapsedSeconds,
  isEntryPaused,
} from "../src/time-entries/time-accounting";
import { GoalsService } from "../src/goals/goals.service";
import { DashboardService } from "../src/dashboard/dashboard.service";
import { TimeEntriesService } from "../src/time-entries/time-entries.service";

const T0 = Date.parse("2027-03-01T10:00:00.000Z");
const at = (sec: number) => new Date(T0 + sec * 1000);

describe("Server-authoritative timer accounting (unit)", () => {
  it("1. running timer counts elapsed focused seconds from runningSince", () => {
    const entry = {
      startAt: at(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 0,
      runningSince: at(0),
      pausedAt: null,
      plannedSeconds: null,
    };

    expect(isEntryPaused(entry)).toBe(false);
    expect(getEntryElapsedSeconds(entry, T0 + 600_000)).toBe(600);
    expect(getEntryEffectiveMinutes(entry, T0 + 600_000)).toBe(10);
  });

  it("2. paused timer freezes duration and excludes paused wall-clock intervals", () => {
    const running = {
      startAt: at(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 0,
      runningSince: at(0),
      pausedAt: null,
      plannedSeconds: null,
    };

    // Pause after 10 minutes
    const pausedState = computePausedTransition(running, at(600));
    const pausedEntry = { ...running, ...pausedState };

    expect(isEntryPaused(pausedEntry)).toBe(true);
    expect(pausedEntry.accumulatedSeconds).toBe(600);
    expect(pausedEntry.runningSince).toBeNull();

    // 45 minutes later while still paused -> MUST still be 10 minutes (600s)!
    expect(getEntryElapsedSeconds(pausedEntry, T0 + 3300_000)).toBe(600);
    expect(getEntryEffectiveMinutes(pausedEntry, T0 + 3300_000)).toBe(10);
  });

  it("3. resume after pause continues from accumulated duration", () => {
    const paused = {
      startAt: at(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 600,
      runningSince: null,
      pausedAt: at(600),
      plannedSeconds: null,
    };

    // Resume 20 minutes later (at +1800s)
    const resumed = { ...paused, ...computeResumedTransition(paused, at(1800)) };
    expect(isEntryPaused(resumed)).toBe(false);
    expect(resumed.accumulatedSeconds).toBe(600);
    expect(resumed.runningSince).toEqual(at(1800));

    // After 5 more focused minutes (+2100s) -> total 15m (900s), NOT 35m!
    expect(getEntryElapsedSeconds(resumed, T0 + 2100_000)).toBe(900);
    expect(getEntryEffectiveMinutes(resumed, T0 + 2100_000)).toBe(15);
  });

  it("4. handles multiple pause/resume cycles accurately", () => {
    let entry: any = {
      startAt: at(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 0,
      runningSince: at(0),
      pausedAt: null,
      plannedSeconds: null,
    };

    // Run 0..300 (5m), pause 300..900 (10m break)
    entry = { ...entry, ...computePausedTransition(entry, at(300)) };
    expect(getEntryElapsedSeconds(entry, T0 + 900_000)).toBe(300);

    // Resume 900..1500 (10m), pause 1500..2700 (20m break)
    entry = { ...entry, ...computeResumedTransition(entry, at(900)) };
    entry = { ...entry, ...computePausedTransition(entry, at(1500)) };
    expect(getEntryElapsedSeconds(entry, T0 + 2700_000)).toBe(900);

    // Resume 2700..3000 (5m) -> total 20m focused (1200s) over 50m wall-clock!
    entry = { ...entry, ...computeResumedTransition(entry, at(2700)) };
    expect(getEntryElapsedSeconds(entry, T0 + 3000_000)).toBe(1200);
    expect(getEntryEffectiveMinutes(entry, T0 + 3000_000)).toBe(20);
  });

  it("5. stop and save persists exact accumulated focused duration", () => {
    const entry = {
      startAt: at(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 900, // 15m accumulated before pause
      runningSince: null,
      pausedAt: at(1800), // paused for a long time
      plannedSeconds: null,
    };

    // Stop 1 hour after startAt while still paused -> saves 15m (900s), NOT 60m!
    const stopped = computeStoppedTransition(entry, at(3600));
    expect(stopped.accumulatedSeconds).toBe(900);
    expect(stopped.durationMinutes).toBe(15);
    expect(stopped.pausedAt).toBeNull();
    expect(stopped.runningSince).toBeNull();
    expect(stopped.endAt.getTime()).toBeGreaterThan(entry.startAt.getTime());
  });

  it("6. Pomodoro completion caps at 25m and excludes break time", () => {
    const pomo = {
      startAt: at(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 0,
      runningSince: at(0),
      pausedAt: null,
      plannedSeconds: 1500, // 25 min focus
    };

    // User tab wakes up 35 min later (25m focus + 10m break/idle) -> capped strictly at 25m!
    const stopped = computeStoppedTransition(pomo, at(2100));
    expect(stopped.accumulatedSeconds).toBe(1500);
    expect(stopped.durationMinutes).toBe(25);
  });

  it("7. Goal, Roadmap, and Dashboard exclude paused intervals identically", async () => {
    const now = new Date();
    const twoHoursAgo = new Date(now.getTime() - 120 * 60_000);
    const pausedAfterTenMinutes = new Date(twoHoursAgo.getTime() + 10 * 60_000);

    const pausedEntry = {
      id: "active-paused",
      startAt: twoHoursAgo,
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 600, // 10 minutes focused
      runningSince: null,
      pausedAt: pausedAfterTenMinutes,
      plannedSeconds: null,
      source: TimeEntrySource.TIMER,
      goal: { id: "g1", title: "Goal 400h" },
      task: null,
    };

    const goalTargetMinutes = 400 * 60; // 24000m (400h)

    const fakePrisma: any = {
      goal: {
        count: jest.fn().mockResolvedValue(1),
        findFirst: jest.fn().mockResolvedValue({
          id: "g1",
          userId: "u1",
          title: "Goal 400h",
          targetMinutes: goalTargetMinutes,
          milestones: [],
          tasks: [],
          _count: { tasks: 0, milestones: 0 },
        }),
        findMany: jest.fn().mockResolvedValue([
          {
            id: "g1",
            userId: "u1",
            title: "Goal 400h",
            targetMinutes: goalTargetMinutes,
            milestones: [],
            tasks: [],
            _count: { tasks: 0, milestones: 0 },
          },
        ]),
      },
      milestone: { count: jest.fn().mockResolvedValue(0) },
      task: {
        count: jest.fn().mockResolvedValue(0),
        groupBy: jest.fn().mockResolvedValue([]),
        findMany: jest.fn().mockResolvedValue([]),
      },
      timeEntry: {
        // 30 min completed MANUAL adjustment
        groupBy: jest.fn().mockResolvedValue([
          { source: TimeEntrySource.MANUAL, _sum: { durationMinutes: 30 } },
        ]),
        aggregate: jest.fn().mockResolvedValue({ _sum: { durationMinutes: 30 } }),
        findFirst: jest.fn().mockResolvedValue(pausedEntry),
        findMany: jest.fn().mockResolvedValue([pausedEntry]),
      },
      taskCompletionCredit: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    fakePrisma.milestone.findMany = jest.fn().mockResolvedValue([]);

    const goalsService = new GoalsService(fakePrisma);
    const dashboardService = new DashboardService(fakePrisma);

    const goal = await goalsService.findOne("u1", "g1");
    const roadmap = await goalsService.getRoadmap("u1");
    const dashboard = await dashboardService.getSummary("u1");

    // 30m MANUAL + 10m paused TIMER = 40m (NOT 150m from wall-clock!)
    expect(goal.manualMinutes).toBe(30);
    expect(goal.timerMinutes).toBe(10);
    expect(goal.loggedMinutes).toBe(40);
    expect(roadmap.goals[0].loggedMinutes).toBe(40);
    expect(dashboard.timeTracking.activeMinutes).toBe(10);
    expect(dashboard.timeTracking.totalMinutes).toBe(40);
    expect(dashboard.timeTracking.todayMinutes).toBe(10);
  });

  it("8. calculates exact decimal remaining hours for manual time adjustments", async () => {
    const fakePrisma: any = {
      goal: {
        findFirst: jest.fn().mockResolvedValue({
          id: "g400",
          userId: "u1",
          title: "400h Goal",
          targetMinutes: 400 * 60,
          milestones: [],
          tasks: [],
          _count: { tasks: 0, milestones: 0 },
        }),
      },
      timeEntry: {
        groupBy: jest.fn().mockResolvedValue([
          { source: TimeEntrySource.MANUAL, _sum: { durationMinutes: 30 } },
        ]),
        findMany: jest.fn().mockResolvedValue([]),
      },
      taskCompletionCredit: {
        findMany: jest.fn().mockResolvedValue([]),
      },
    };

    const goal = await new GoalsService(fakePrisma).findOne("u1", "g400");
    expect(goal.targetHours).toBe(400);
    expect(goal.loggedHours).toBe(0.5);
    expect(goal.remainingHours).toBe(399.5);
    expect(goal.manualMinutes).toBe(30);
    expect(goal.timerMinutes).toBe(0);
    expect(goal.pomodoroMinutes).toBe(0);
  });

  it("9. supports refresh recovery & legacy active entries seamlessly", () => {
    // Legacy active row created before pause columns existed
    const legacy = {
      startAt: at(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 0,
      runningSince: null,
      pausedAt: null,
      plannedSeconds: null,
    };
    expect(getEntryElapsedSeconds(legacy, T0 + 180_000)).toBe(180);

    // Pause transition on legacy row works cleanly without losing accumulated time
    const pausedLegacy = { ...legacy, ...computePausedTransition(legacy, at(180)) };
    expect(pausedLegacy.accumulatedSeconds).toBe(180);
    expect(getEntryElapsedSeconds(pausedLegacy, T0 + 3600_000)).toBe(180);
  });

  it("10. prevents duplicate sessions via clientSessionId and makes pause/resume/stop idempotent", async () => {
    const existingEntry = {
      id: "entry-1",
      userId: "u1",
      startAt: at(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 300,
      runningSince: null,
      pausedAt: at(300),
      plannedSeconds: 1500,
      source: TimeEntrySource.POMODORO,
      clientSessionId: "pomo-abc",
    };

    const findFirstOrThrow = jest.fn().mockResolvedValue(existingEntry);
    const fakePrisma: any = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: "entry-1" }]),
      $transaction: jest.fn().mockImplementation(async (fn: any) => fn(fakePrisma)),
      timeEntry: {
        findFirst: jest.fn().mockResolvedValue(existingEntry),
        findFirstOrThrow,
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    const service = new TimeEntriesService(fakePrisma);

    // Duplicate create with same clientSessionId returns existing without creating a second row
    const duplicate = await service.create("u1", {
      startAt: at(0).toISOString(),
      source: TimeEntrySource.POMODORO,
      clientSessionId: "pomo-abc",
    });
    expect(duplicate.id).toBe("entry-1");
    expect(fakePrisma.timeEntry.create).not.toHaveBeenCalled();

    // Calling pause again on an already paused entry does not double count or update DB
    const repaused = await service.pause("u1", "entry-1");
    expect(repaused.accumulatedSeconds).toBe(300);
    expect(fakePrisma.timeEntry.update).not.toHaveBeenCalled();

    // Stopping an already completed entry returns it without duplicating or updating
    findFirstOrThrow.mockResolvedValue({
      ...existingEntry,
      endAt: at(1500),
      durationMinutes: 25,
      accumulatedSeconds: 1500,
      pausedAt: null,
    });
    const restopped = await service.stop("u1", "entry-1");
    expect(restopped.durationMinutes).toBe(25);
    expect(fakePrisma.timeEntry.update).not.toHaveBeenCalled();
  });
});
