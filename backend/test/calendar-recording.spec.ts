import { BadRequestException } from "@nestjs/common";
import { RecurrenceFrequency } from "@prisma/client";

import { CalendarService } from "../src/calendar/calendar.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { RecurringTasksService } from "../src/recurring-tasks/recurring-tasks.service";
import {
  createTestPrisma,
  createTestUser,
  resetTestDatabase,
} from "./test-utils";

describe("CalendarService and RecurringTasksService (integration)", () => {
  let prisma: PrismaService;
  let calendarService: CalendarService;
  let recurringService: RecurringTasksService;
  let userId: string;

  beforeAll(() => {
    prisma = createTestPrisma();
    calendarService = new CalendarService(prisma);
    recurringService = new RecurringTasksService(prisma);
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
    const user = await createTestUser(prisma);
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("serializes all-day events as date-only and includes the full end date", async () => {
    const goal = await prisma.goal.create({
      data: { userId, title: "Goal" },
    });
    await prisma.milestone.create({
      data: {
        userId,
        title: "Milestone",
        goalId: goal.id,
        dueDate: new Date("2027-03-15T00:00:00.000Z"),
      },
    });
    await prisma.task.create({
      data: {
        userId,
        title: "Task",
        dueDate: new Date("2027-03-15T00:00:00.000Z"),
      },
    });
    const schedule = await prisma.schedule.create({
      data: {
        userId,
        title: "Schedule",
        startAt: new Date("2027-03-15T15:00:00.000Z"),
        endAt: new Date("2027-03-15T16:00:00.000Z"),
      },
    });

    const march = await calendarService.getEvents(
      userId,
      "2027-03-01",
      "2027-03-31",
    );
    expect(march.map((event) => event.type).sort()).toEqual([
      "milestone",
      "schedule",
      "task",
    ]);

    const taskEvent = march.find((event) => event.type === "task");
    const milestoneEvent = march.find((event) => event.type === "milestone");
    const scheduleEvent = march.find((event) => event.type === "schedule");

    expect(taskEvent?.start).toBe("2027-03-15");
    expect(taskEvent?.allDay).toBe(true);
    expect(milestoneEvent?.start).toBe("2027-03-15");
    expect(milestoneEvent?.allDay).toBe(true);
    expect(scheduleEvent?.start).toBe(schedule.startAt.toISOString());
    expect(scheduleEvent?.allDay).toBe(false);

    const endOfDay = await calendarService.getEvents(
      userId,
      "2027-03-15",
      "2027-03-15",
    );
    expect(endOfDay).toHaveLength(3);

    await expect(
      calendarService.getEvents(userId, "2027-03-31", "2027-03-01"),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("generates independent, nonduplicate occurrences", async () => {
    const template = await recurringService.create(userId, {
      title: "Daily review",
      frequency: RecurrenceFrequency.DAILY,
      startDate: "2027-01-01T00:00:00.000Z",
      endDate: "2027-01-05T00:00:00.000Z",
    });

    const first = await recurringService.generate(
      userId,
      template.id,
      "2027-01-01",
      "2027-01-05",
    );
    expect(first).toMatchObject({ created: 5, requested: 5, skipped: 0 });

    const second = await recurringService.generate(
      userId,
      template.id,
      "2027-01-01",
      "2027-01-05",
    );
    expect(second).toMatchObject({ created: 0, requested: 5, skipped: 5 });

    const tasks = await prisma.task.findMany({
      where: { recurringTaskId: template.id },
      orderBy: { occurrenceDate: "asc" },
    });
    expect(tasks).toHaveLength(5);
    expect(tasks[0].title).toBe("Daily review");

    // Editing one occurrence does not touch siblings or the template.
    await prisma.task.update({
      where: { id: tasks[0].id },
      data: { status: "DONE", title: "Completed occurrence" },
    });

    const siblings = await prisma.task.findMany({
      where: { recurringTaskId: template.id, id: { not: tasks[0].id } },
    });
    expect(siblings.every((task) => task.status === "TODO")).toBe(true);
    expect(siblings.every((task) => task.title === "Daily review")).toBe(true);

    // Editing or deleting the template never rewrites or deletes occurrences.
    await recurringService.update(userId, template.id, {
      title: "Updated template",
    });
    const afterTemplateEdit = await prisma.task.findUniqueOrThrow({
      where: { id: tasks[1].id },
    });
    expect(afterTemplateEdit.title).toBe("Daily review");

    await recurringService.remove(userId, template.id);
    const afterTemplateDelete = await prisma.task.findMany();
    expect(afterTemplateDelete).toHaveLength(5);
    expect(
      afterTemplateDelete.every((task) => task.recurringTaskId === null),
    ).toBe(true);
  });
});
