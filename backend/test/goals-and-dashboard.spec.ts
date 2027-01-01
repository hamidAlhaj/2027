import { BadRequestException } from "@nestjs/common";

import { DashboardService } from "../src/dashboard/dashboard.service";
import { GoalsService } from "../src/goals/goals.service";
import { MilestonesService } from "../src/milestones/milestones.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { SchedulesService } from "../src/schedules/schedules.service";
import { TasksService } from "../src/tasks/tasks.service";
import { TimeEntriesService } from "../src/time-entries/time-entries.service";
import {
  createTestPrisma,
  createTestUser,
  resetTestDatabase,
} from "./test-utils";

describe("GoalsService and DashboardService time accounting (integration)", () => {
  let prisma: PrismaService;
  let goalsService: GoalsService;
  let milestonesService: MilestonesService;
  let tasksService: TasksService;
  let timeEntriesService: TimeEntriesService;
  let schedulesService: SchedulesService;
  let dashboardService: DashboardService;
  let userId: string;

  beforeAll(() => {
    prisma = createTestPrisma();
    goalsService = new GoalsService(prisma);
    milestonesService = new MilestonesService(prisma);
    tasksService = new TasksService(prisma);
    timeEntriesService = new TimeEntriesService(prisma);
    schedulesService = new SchedulesService(prisma);
    dashboardService = new DashboardService(prisma);
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
    const user = await createTestUser(prisma);
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("computes goal logged/remaining minutes from tracked time only", async () => {
    const goal = await goalsService.create(userId, {
      title: "Learn TypeScript",
      targetMinutes: 120,
    });
    const milestone = await milestonesService.create(userId, goal.id, {
      title: "First milestone",
    });
    const linkedTask = await tasksService.create(userId, {
      title: "Study task",
      goalId: goal.id,
      milestoneId: milestone.id,
    });
    const otherGoal = await goalsService.create(userId, { title: "Other goal" });
    const otherTask = await tasksService.create(userId, {
      title: "Other task",
      goalId: otherGoal.id,
    });

    await timeEntriesService.create(userId, {
      startAt: "2027-01-10T09:00:00.000Z",
      endAt: "2027-01-10T10:30:00.000Z",
      taskId: linkedTask.id,
    });

    const activeStart = new Date(Date.now() - 20 * 60 * 1000 - 500);
    await timeEntriesService.create(userId, {
      startAt: activeStart.toISOString(),
      taskId: linkedTask.id,
    });

    await timeEntriesService.create(userId, {
      startAt: "2027-01-11T09:00:00.000Z",
      endAt: "2027-01-11T10:00:00.000Z",
      taskId: otherTask.id,
    });

    // Planned schedule time must not be counted as actual tracked time.
    await schedulesService.create(userId, {
      title: "Planned study block",
      startAt: "2027-01-12T09:00:00.000Z",
      endAt: "2027-01-12T12:00:00.000Z",
      taskId: linkedTask.id,
    });

    const detail = await goalsService.findOne(userId, goal.id);

    expect(detail.loggedMinutes).toBe(110);
    expect(detail.remainingMinutes).toBe(10);
    expect(detail.targetMinutes).toBe(120);
    expect(detail.tasks).toHaveLength(1);
    expect(detail.milestones).toHaveLength(1);

    const summary = await dashboardService.getSummary(userId);
    expect(summary.timeTracking.loggedMinutes).toBe(150);
    expect(summary.timeTracking.activeMinutes).toBe(20);
    expect(summary.timeTracking.totalMinutes).toBe(170);
    expect(summary.overview.totalGoals).toBe(2);
    expect(summary.overview.totalTasks).toBe(2);
  });

  it("tracks manual goal time without tasks and updates progress on edit/delete", async () => {
    // 400h target; 30 minutes logged = 0.125% progress and 399h 30m remaining.
    const goal = await goalsService.create(userId, {
      title: "400 hour goal",
      targetMinutes: 400 * 60,
    });

    const manual = await timeEntriesService.create(userId, {
      goalId: goal.id,
      durationMinutes: 30,
      activityDate: "2027-01-10",
      note: "Direct manual work",
    });

    expect(manual.goalId).toBe(goal.id);
    expect(manual.source).toBe("MANUAL");
    expect(manual.durationMinutes).toBe(30);

    let detail = await goalsService.findOne(userId, goal.id);
    expect(detail.loggedMinutes).toBe(30);
    expect(detail.remainingMinutes).toBe(399 * 60 + 30);
    expect(detail.progressPercent).toBeCloseTo(0.125, 6);

    // Completing a task without estimatedMinutes adds 0 completion credit.
    const task = await tasksService.create(userId, {
      title: "Unrelated completion",
      goalId: goal.id,
      status: "DONE",
    });
    expect(task.status).toBe("DONE");

    await timeEntriesService.update(userId, manual.id, {
      durationMinutes: 60,
      activityDate: "2027-01-11",
    });

    detail = await goalsService.findOne(userId, goal.id);
    expect(detail.loggedMinutes).toBe(60);
    expect(detail.remainingMinutes).toBe(399 * 60);
    expect(detail.progressPercent).toBeCloseTo(0.25, 6);

    await timeEntriesService.remove(userId, manual.id);
    detail = await goalsService.findOne(userId, goal.id);
    expect(detail.loggedMinutes).toBe(0);
    expect(detail.progressPercent).toBe(0);

    const summary = await dashboardService.getSummary(userId);
    expect(summary.timeTracking.loggedMinutes).toBe(0);
    expect(summary.timeTracking.totalMinutes).toBe(0);
  });

  it("reports no remaining target when a goal has no target", async () => {
    const goal = await goalsService.create(userId, { title: "No target goal" });

    expect(goal.targetMinutes).toBeNull();
    expect(goal.loggedMinutes).toBe(0);
    expect(goal.remainingMinutes).toBeNull();
    expect(goal.progressPercent).toBeNull();
  });

  it("rejects target date before start date and supports clearing target minutes", async () => {
    await expect(
      goalsService.create(userId, {
        title: "Invalid dates",
        startDate: "2027-05-10T00:00:00.000Z",
        targetDate: "2027-05-01T00:00:00.000Z",
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const goal = await goalsService.create(userId, {
      title: "Target goal",
      targetMinutes: 60,
    });
    const cleared = await goalsService.update(userId, goal.id, {
      targetMinutes: null,
    });

    expect(cleared.targetMinutes).toBeNull();
    expect(cleared.remainingMinutes).toBeNull();
  });
});
