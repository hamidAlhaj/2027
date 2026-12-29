import { BadRequestException, ConflictException } from "@nestjs/common";
import {
  GoalStatus,
  RecurrenceFrequency,
  ScheduleStatus,
  TaskPriority,
  TaskStatus,
} from "@prisma/client";

import { BackupService } from "../src/backup/backup.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { createTestPrisma, resetTestDatabase } from "./test-utils";

describe("BackupService (integration)", () => {
  let prisma: PrismaService;
  let backupService: BackupService;

  beforeAll(() => {
    prisma = createTestPrisma();
    backupService = new BackupService(prisma);
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function seedPlannerData() {
    const goal = await prisma.goal.create({
      data: {
        title: "Ship planner",
        description: "Goal description",
        status: GoalStatus.IN_PROGRESS,
        startDate: new Date("2027-01-01T00:00:00.000Z"),
        targetDate: new Date("2027-06-30T00:00:00.000Z"),
        targetMinutes: 600,
      },
    });
    const milestone = await prisma.milestone.create({
      data: {
        title: "Milestone 1",
        goalId: goal.id,
        sortOrder: 0,
      },
    });
    const recurringTask = await prisma.recurringTask.create({
      data: {
        title: "Weekly review",
        frequency: RecurrenceFrequency.WEEKLY,
        interval: 1,
        weekdays: [1, 3],
        startDate: new Date("2027-01-04T00:00:00.000Z"),
        priority: TaskPriority.HIGH,
      },
    });
    const task = await prisma.task.create({
      data: {
        title: "Parent task",
        goalId: goal.id,
        milestoneId: milestone.id,
        dueDate: new Date("2027-02-01T00:00:00.000Z"),
        estimatedMinutes: 90,
        sortOrder: 0,
      },
    });
    const subtask = await prisma.task.create({
      data: {
        title: "Subtask",
        parentId: task.id,
        status: TaskStatus.DONE,
        completedAt: new Date("2027-01-06T12:00:00.000Z"),
        sortOrder: 0,
      },
    });
    const occurrence = await prisma.task.create({
      data: {
        title: "Weekly review occurrence",
        recurringTaskId: recurringTask.id,
        occurrenceDate: new Date("2027-01-04T00:00:00.000Z"),
        sortOrder: 1,
      },
    });
    const timeEntry = await prisma.timeEntry.create({
      data: {
        taskId: task.id,
        startAt: new Date("2027-01-05T09:00:00.000Z"),
        endAt: new Date("2027-01-05T10:30:00.000Z"),
        durationMinutes: 90,
        note: "Deep work",
      },
    });
    const schedule = await prisma.schedule.create({
      data: {
        title: "Deep work block",
        taskId: task.id,
        startAt: new Date("2027-01-07T09:00:00.000Z"),
        endAt: new Date("2027-01-07T11:00:00.000Z"),
        status: ScheduleStatus.PLANNED,
      },
    });
    await prisma.setting.upsert({
      where: { id: "default" },
      create: { id: "default", theme: "dark", year: 2027 },
      update: { theme: "dark", year: 2027 },
    });

    return {
      goal,
      milestone,
      recurringTask,
      task,
      subtask,
      occurrence,
      timeEntry,
      schedule,
    };
  }

  it("exports all data and restores a backup while keeping records added later", async () => {
    const seeded = await seedPlannerData();
    const exported = await backupService.exportBackup();

    expect(exported.metadata).toMatchObject({
      app: "2027 Productivity Planner",
      schemaVersion: 1,
      plannerYear: 2027,
    });
    expect(exported.data.goals).toHaveLength(1);
    expect(exported.data.milestones).toHaveLength(1);
    expect(exported.data.recurringTasks).toHaveLength(1);
    expect(exported.data.tasks).toHaveLength(3);
    expect(exported.data.timeEntries).toHaveLength(1);
    expect(exported.data.schedules).toHaveLength(1);
    expect(exported.data.settings).toEqual({ theme: "dark", year: 2027 });

    const payload = JSON.parse(JSON.stringify(exported));

    await prisma.goal.update({
      where: { id: seeded.goal.id },
      data: { title: "Changed locally" },
    });
    await prisma.schedule.delete({ where: { id: seeded.schedule.id } });
    const extraGoal = await prisma.goal.create({
      data: { title: "Existing record not in backup" },
    });
    await prisma.setting.update({
      where: { id: "default" },
      data: { theme: "light" },
    });

    const result = await backupService.restoreBackup(payload);

    expect(result.summary).toEqual({
      goals: { created: 0, updated: 1 },
      milestones: { created: 0, updated: 1 },
      recurringTasks: { created: 0, updated: 1 },
      tasks: { created: 0, updated: 3 },
      timeEntries: { created: 0, updated: 1 },
      schedules: { created: 1, updated: 0 },
      settings: { created: 0, updated: 1 },
    });
    expect(result.totals).toEqual({ created: 1, updated: 8 });

    const restoredGoal = await prisma.goal.findUniqueOrThrow({
      where: { id: seeded.goal.id },
    });
    expect(restoredGoal.title).toBe("Ship planner");
    expect(restoredGoal.targetMinutes).toBe(600);

    const keptGoal = await prisma.goal.findUnique({
      where: { id: extraGoal.id },
    });
    expect(keptGoal?.title).toBe("Existing record not in backup");

    const restoredSchedule = await prisma.schedule.findUniqueOrThrow({
      where: { id: seeded.schedule.id },
    });
    expect(restoredSchedule.taskId).toBe(seeded.task.id);

    const restoredSubtask = await prisma.task.findUniqueOrThrow({
      where: { id: seeded.subtask.id },
    });
    expect(restoredSubtask.parentId).toBe(seeded.task.id);

    const setting = await prisma.setting.findUniqueOrThrow({
      where: { id: "default" },
    });
    expect(setting.theme).toBe("dark");
  });

  it("restores a full backup into an empty database with relations intact", async () => {
    const seeded = await seedPlannerData();
    const payload = JSON.parse(
      JSON.stringify(await backupService.exportBackup()),
    );

    await resetTestDatabase(prisma);

    const result = await backupService.restoreBackup(payload);

    expect(result.summary).toEqual({
      goals: { created: 1, updated: 0 },
      milestones: { created: 1, updated: 0 },
      recurringTasks: { created: 1, updated: 0 },
      tasks: { created: 3, updated: 0 },
      timeEntries: { created: 1, updated: 0 },
      schedules: { created: 1, updated: 0 },
      settings: { created: 1, updated: 0 },
    });

    const restoredSubtask = await prisma.task.findUniqueOrThrow({
      where: { id: seeded.subtask.id },
    });
    expect(restoredSubtask.parentId).toBe(seeded.task.id);

    const restoredOccurrence = await prisma.task.findUniqueOrThrow({
      where: { id: seeded.occurrence.id },
    });
    expect(restoredOccurrence.recurringTaskId).toBe(seeded.recurringTask.id);
    expect(restoredOccurrence.occurrenceDate?.toISOString()).toBe(
      "2027-01-04T00:00:00.000Z",
    );

    const restoredMilestone = await prisma.milestone.findUniqueOrThrow({
      where: { id: seeded.milestone.id },
    });
    expect(restoredMilestone.goalId).toBe(seeded.goal.id);

    const restoredEntry = await prisma.timeEntry.findUniqueOrThrow({
      where: { id: seeded.timeEntry.id },
    });
    expect(restoredEntry.durationMinutes).toBe(90);

    const setting = await prisma.setting.findUniqueOrThrow({
      where: { id: "default" },
    });
    expect(setting.theme).toBe("dark");
  });

  it("rejects malformed backups with clear validation errors", async () => {
    await seedPlannerData();
    const exported = JSON.parse(
      JSON.stringify(await backupService.exportBackup()),
    );

    const wrongVersion = JSON.parse(JSON.stringify(exported));
    wrongVersion.metadata.schemaVersion = 99;
    await expect(
      backupService.restoreBackup(wrongVersion),
    ).rejects.toBeInstanceOf(BadRequestException);

    const badReference = JSON.parse(JSON.stringify(exported));
    badReference.data.tasks[0].goalId = "missing-goal";
    await expect(backupService.restoreBackup(badReference)).rejects.toThrow(
      /missing goal/,
    );

    const multipleActiveTimers = JSON.parse(JSON.stringify(exported));
    const entryTemplate = multipleActiveTimers.data.timeEntries[0];
    multipleActiveTimers.data.timeEntries = [
      {
        ...entryTemplate,
        id: "active-one",
        endAt: null,
        durationMinutes: null,
      },
      {
        ...entryTemplate,
        id: "active-two",
        endAt: null,
        durationMinutes: null,
      },
    ];
    await expect(
      backupService.restoreBackup(multipleActiveTimers),
    ).rejects.toThrow(/more than one running timer/);

    expect(await prisma.goal.count()).toBe(1);
    expect(await prisma.task.count()).toBe(3);
  });

  it("rejects a restore that conflicts with an existing running timer without partial writes", async () => {
    const activeEntry = await prisma.timeEntry.create({
      data: {
        startAt: new Date("2027-03-01T09:00:00.000Z"),
        endAt: null,
        durationMinutes: null,
        note: "Active in backup",
      },
    });
    const exported = JSON.parse(
      JSON.stringify(await backupService.exportBackup()),
    );

    await prisma.timeEntry.update({
      where: { id: activeEntry.id },
      data: {
        endAt: new Date("2027-03-01T10:00:00.000Z"),
        durationMinutes: 60,
      },
    });
    const currentActive = await prisma.timeEntry.create({
      data: {
        startAt: new Date("2027-03-01T11:00:00.000Z"),
        endAt: null,
        durationMinutes: null,
        note: "Active now",
      },
    });

    const now = new Date().toISOString();
    exported.data.goals.push({
      id: "goal-from-conflicting-backup",
      title: "Should not be restored",
      description: null,
      status: "NOT_STARTED",
      startDate: null,
      targetDate: null,
      targetMinutes: null,
      createdAt: now,
      updatedAt: now,
    });

    await expect(backupService.restoreBackup(exported)).rejects.toThrow(
      ConflictException,
    );
    await expect(backupService.restoreBackup(exported)).rejects.toThrow(
      /running timer/i,
    );

    const notRestoredGoal = await prisma.goal.findUnique({
      where: { id: "goal-from-conflicting-backup" },
    });
    expect(notRestoredGoal).toBeNull();

    const stillActive = await prisma.timeEntry.findUniqueOrThrow({
      where: { id: currentActive.id },
    });
    expect(stillActive.endAt).toBeNull();

    const stillStopped = await prisma.timeEntry.findUniqueOrThrow({
      where: { id: activeEntry.id },
    });
    expect(stillStopped.endAt?.toISOString()).toBe(
      "2027-03-01T10:00:00.000Z",
    );
  });

  it("restores a backup that moves the running timer to another entry", async () => {
    const entryA = await prisma.timeEntry.create({
      data: {
        startAt: new Date("2027-04-01T09:00:00.000Z"),
        endAt: null,
        durationMinutes: null,
        note: "Timer A",
      },
    });
    const entryB = await prisma.timeEntry.create({
      data: {
        startAt: new Date("2027-04-01T08:00:00.000Z"),
        endAt: new Date("2027-04-01T08:30:00.000Z"),
        durationMinutes: 30,
        note: "Timer B",
      },
    });
    const exported = JSON.parse(
      JSON.stringify(await backupService.exportBackup()),
    );

    exported.data.timeEntries = exported.data.timeEntries.map(
      (entry: {
        id: string;
        endAt: string | null;
        durationMinutes: number | null;
      }) => {
        if (entry.id === entryA.id) {
          return {
            ...entry,
            endAt: "2027-04-01T09:30:00.000Z",
            durationMinutes: 30,
          };
        }
        if (entry.id === entryB.id) {
          return {
            ...entry,
            endAt: null,
            durationMinutes: null,
          };
        }
        return entry;
      },
    );

    await backupService.restoreBackup(exported);

    const restoredA = await prisma.timeEntry.findUniqueOrThrow({
      where: { id: entryA.id },
    });
    const restoredB = await prisma.timeEntry.findUniqueOrThrow({
      where: { id: entryB.id },
    });

    expect(restoredA.endAt?.toISOString()).toBe("2027-04-01T09:30:00.000Z");
    expect(restoredB.endAt).toBeNull();
  });
});
