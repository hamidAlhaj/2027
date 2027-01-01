import { TaskStatus, TimeEntrySource } from "@prisma/client";
import { DashboardService } from "../src/dashboard/dashboard.service";
import { GoalsService } from "../src/goals/goals.service";
import { MilestonesService } from "../src/milestones/milestones.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { TasksService } from "../src/tasks/tasks.service";
import { TimeEntriesService } from "../src/time-entries/time-entries.service";
import {
  createTestPrisma,
  createTestUser,
  resetTestDatabase,
} from "./test-utils";

describe("Task completion credits (integration)", () => {
  let prisma: PrismaService;
  let goalsService: GoalsService;
  let milestonesService: MilestonesService;
  let tasksService: TasksService;
  let timeEntriesService: TimeEntriesService;
  let dashboardService: DashboardService;
  let userId: string;

  beforeAll(() => {
    prisma = createTestPrisma();
    goalsService = new GoalsService(prisma);
    milestonesService = new MilestonesService(prisma);
    tasksService = new TasksService(prisma);
    timeEntriesService = new TimeEntriesService(prisma);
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

  it("credits full planned duration on completion with no actual time entries and keeps tracked time pure", async () => {
    const goal = await goalsService.create(userId, {
      title: "IELTS Listening",
      targetMinutes: 100 * 60,
    });
    const task = await tasksService.create(userId, {
      title: "IELTS Listening Practice",
      goalId: goal.id,
      estimatedMinutes: 120,
    });

    await tasksService.update(userId, task.id, { status: TaskStatus.DONE });

    const detail = await goalsService.findOne(userId, goal.id);
    expect(detail.loggedMinutes).toBe(120);
    expect(detail.loggedHours).toBe(2);
    expect(detail.actualMinutes).toBe(0);
    expect(detail.completionCreditMinutes).toBe(120);
    expect(detail.completionCreditHours).toBe(2);
    expect(detail.manualMinutes).toBe(0);
    expect(detail.timerMinutes).toBe(0);
    expect(detail.pomodoroMinutes).toBe(0);
    expect(detail.remainingMinutes).toBe(98 * 60);
    expect(detail.progressPercent).toBeCloseTo(2, 6);

    const dashboard = await dashboardService.getSummary(userId);
    expect(dashboard.timeTracking.loggedMinutes).toBe(0);
    expect(dashboard.timeTracking.totalMinutes).toBe(0);
    expect(dashboard.completionCredits.totalMinutes).toBe(120);
    expect(dashboard.goalProgress.totalMinutes).toBe(120);
    expect(await prisma.timeEntry.count({ where: { userId } })).toBe(0);
  });

  it("credits only remaining planned time with partial actual time, and reverses only the credit on reopen", async () => {
    const goal = await goalsService.create(userId, {
      title: "IELTS",
      targetMinutes: 600,
    });
    const task = await tasksService.create(userId, {
      title: "Practice",
      goalId: goal.id,
      estimatedMinutes: 120,
    });
    await timeEntriesService.create(userId, {
      goalId: goal.id,
      taskId: task.id,
      durationMinutes: 30,
      activityDate: "2027-01-10",
      source: TimeEntrySource.MANUAL,
    });

    await tasksService.update(userId, task.id, { status: TaskStatus.DONE });
    let detail = await goalsService.findOne(userId, goal.id);
    expect(detail.actualMinutes).toBe(30);
    expect(detail.manualMinutes).toBe(30);
    expect(detail.completionCreditMinutes).toBe(90);
    expect(detail.loggedMinutes).toBe(120);

    // Reopen removes only the completion credit; manual entry remains intact.
    await tasksService.update(userId, task.id, { status: TaskStatus.TODO });
    detail = await goalsService.findOne(userId, goal.id);
    expect(detail.actualMinutes).toBe(30);
    expect(detail.completionCreditMinutes).toBe(0);
    expect(detail.loggedMinutes).toBe(30);
    expect(await prisma.timeEntry.count({ where: { userId } })).toBe(1);

    // Re-completing restores exact remaining credit.
    await tasksService.update(userId, task.id, { status: TaskStatus.DONE });
    detail = await goalsService.findOne(userId, goal.id);
    expect(detail.completionCreditMinutes).toBe(90);
    expect(detail.loggedMinutes).toBe(120);
  });

  it("creates zero credit when actual time equals or exceeds planned duration", async () => {
    const goal = await goalsService.create(userId, {
      title: "Reading",
      targetMinutes: 240,
    });
    const taskEqual = await tasksService.create(userId, {
      title: "Equal task",
      goalId: goal.id,
      estimatedMinutes: 120,
    });
    await timeEntriesService.create(userId, {
      startAt: "2027-01-10T08:00:00.000Z",
      endAt: "2027-01-10T10:00:00.000Z",
      taskId: taskEqual.id,
      source: TimeEntrySource.TIMER,
    });
    await tasksService.update(userId, taskEqual.id, { status: TaskStatus.DONE });

    const taskOver = await tasksService.create(userId, {
      title: "Over task",
      goalId: goal.id,
      estimatedMinutes: 120,
    });
    await timeEntriesService.create(userId, {
      startAt: "2027-01-11T08:00:00.000Z",
      endAt: "2027-01-11T11:00:00.000Z",
      taskId: taskOver.id,
      source: TimeEntrySource.TIMER,
    });
    await tasksService.update(userId, taskOver.id, { status: TaskStatus.DONE });

    const detail = await goalsService.findOne(userId, goal.id);
    expect(detail.actualMinutes).toBe(300);
    expect(detail.timerMinutes).toBe(300);
    expect(detail.completionCreditMinutes).toBe(0);
    expect(detail.loggedMinutes).toBe(300);
    expect(detail.progressPercent).toBeCloseTo(125, 6);
    expect(await prisma.taskCompletionCredit.count({ where: { userId } })).toBe(0);
  });

  it("handles repeated and concurrent completion requests without duplicates", async () => {
    const goal = await goalsService.create(userId, {
      title: "Writing",
      targetMinutes: 600,
    });
    const task = await tasksService.create(userId, {
      title: "Essay",
      goalId: goal.id,
      estimatedMinutes: 90,
    });

    await Promise.all([
      tasksService.update(userId, task.id, { status: TaskStatus.DONE }),
      tasksService.update(userId, task.id, { status: TaskStatus.DONE }),
      tasksService.update(userId, task.id, { status: TaskStatus.DONE }),
    ]);

    expect(await prisma.taskCompletionCredit.count({ where: { userId } })).toBe(1);
    const detail = await goalsService.findOne(userId, goal.id);
    expect(detail.completionCreditMinutes).toBe(90);
    expect(detail.loggedMinutes).toBe(90);
  });

  it("updates credit on planned duration change, goal reassignment, goal removal, and task deletion", async () => {
    const goalA = await goalsService.create(userId, { title: "Goal A", targetMinutes: 600 });
    const goalB = await goalsService.create(userId, { title: "Goal B", targetMinutes: 600 });
    const task = await tasksService.create(userId, {
      title: "Movable task",
      goalId: goalA.id,
      estimatedMinutes: 120,
      status: TaskStatus.DONE,
    });

    expect((await goalsService.findOne(userId, goalA.id)).loggedMinutes).toBe(120);

    // Changing planned duration recalculates credit.
    await tasksService.update(userId, task.id, { estimatedMinutes: 180 });
    expect((await goalsService.findOne(userId, goalA.id)).loggedMinutes).toBe(180);

    // Moving goal reverses Goal A credit and credits Goal B.
    await tasksService.update(userId, task.id, { goalId: goalB.id });
    expect((await goalsService.findOne(userId, goalA.id)).loggedMinutes).toBe(0);
    expect((await goalsService.findOne(userId, goalB.id)).loggedMinutes).toBe(180);

    // Removing goal reverses credit.
    await tasksService.update(userId, task.id, { goalId: null });
    expect((await goalsService.findOne(userId, goalB.id)).loggedMinutes).toBe(0);
    expect(await prisma.taskCompletionCredit.count({ where: { userId } })).toBe(0);

    // Reassign and delete task reverses credit.
    await tasksService.update(userId, task.id, { goalId: goalA.id, estimatedMinutes: 60 });
    expect((await goalsService.findOne(userId, goalA.id)).loggedMinutes).toBe(60);

    await tasksService.remove(userId, task.id);
    expect((await goalsService.findOne(userId, goalA.id)).loggedMinutes).toBe(0);
    expect(await prisma.taskCompletionCredit.count({ where: { userId } })).toBe(0);
  });

  it("ignores tasks without goals and never double-counts tasks linked to both a goal and a milestone", async () => {
    const standalone = await tasksService.create(userId, {
      title: "No goal task",
      estimatedMinutes: 120,
      status: TaskStatus.DONE,
    });
    expect(standalone.status).toBe(TaskStatus.DONE);
    expect(await prisma.taskCompletionCredit.count({ where: { userId } })).toBe(0);

    const goal = await goalsService.create(userId, {
      title: "Milestone Goal",
      targetMinutes: 120,
    });
    const milestone = await milestonesService.create(userId, goal.id, {
      title: "M1",
    });
    await tasksService.create(userId, {
      title: "Linked to goal and milestone",
      goalId: goal.id,
      milestoneId: milestone.id,
      estimatedMinutes: 120,
      status: TaskStatus.DONE,
    });

    const detail = await goalsService.findOne(userId, goal.id);
    expect(detail.loggedMinutes).toBe(120);
    expect(detail.completionCreditMinutes).toBe(120);
    expect(await prisma.taskCompletionCredit.count({ where: { userId } })).toBe(1);
  });

  it("reconciles completion credit when actual time is later logged or deleted on a completed task", async () => {
    const goal = await goalsService.create(userId, {
      title: "Consistent Goal",
      targetMinutes: 100 * 60,
    });
    const task = await tasksService.create(userId, {
      title: "Study",
      goalId: goal.id,
      estimatedMinutes: 120,
      status: TaskStatus.DONE,
    });

    // Log 45m manual after completion -> credit drops from 120 to 75, total stays 120.
    const manual = await timeEntriesService.create(userId, {
      goalId: goal.id,
      taskId: task.id,
      durationMinutes: 45,
      activityDate: "2027-01-12",
      source: TimeEntrySource.MANUAL,
    });
    let detail = await goalsService.findOne(userId, goal.id);
    expect(detail.actualMinutes).toBe(45);
    expect(detail.completionCreditMinutes).toBe(75);
    expect(detail.loggedMinutes).toBe(120);

    // Delete manual entry -> credit rises back to 120, total stays 120.
    await timeEntriesService.remove(userId, manual.id);
    detail = await goalsService.findOne(userId, goal.id);
    expect(detail.actualMinutes).toBe(0);
    expect(detail.completionCreditMinutes).toBe(120);
    expect(detail.loggedMinutes).toBe(120);
  });

  it("preserves timer entries when reopening a completed task and allows exceeding 100% goal progress", async () => {
    const goal = await goalsService.create(userId, {
      title: "100h Goal",
      targetMinutes: 100 * 60,
    });
    const task = await tasksService.create(userId, {
      title: "Long sprint",
      goalId: goal.id,
      estimatedMinutes: 60,
    });
    // Record 105h via timer on a 100h goal.
    await timeEntriesService.create(userId, {
      startAt: "2027-01-01T00:00:00.000Z",
      endAt: "2027-01-05T09:00:00.000Z",
      taskId: task.id,
      source: TimeEntrySource.TIMER,
    });
    await tasksService.update(userId, task.id, { status: TaskStatus.DONE });

    let detail = await goalsService.findOne(userId, goal.id);
    expect(detail.loggedHours).toBe(105);
    expect(detail.progressPercent).toBeCloseTo(105, 6);
    expect(detail.remainingHours).toBe(0);
    expect(detail.completionCreditMinutes).toBe(0);

    // Reopening leaves the timer entry untouched.
    await tasksService.update(userId, task.id, { status: TaskStatus.TODO });
    detail = await goalsService.findOne(userId, goal.id);
    expect(detail.loggedHours).toBe(105);
    expect(detail.timerMinutes).toBe(105 * 60);
  });
});
