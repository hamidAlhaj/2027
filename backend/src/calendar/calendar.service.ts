import { BadRequestException, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

@Injectable()
export class CalendarService {
  constructor(private readonly prisma: PrismaService) {}

  private parseRangeBoundary(value: string, endOfDay: boolean): Date {
    if (!DATE_ONLY_PATTERN.test(value)) {
      return new Date(value);
    }

    const [year, month, day] = value.split("-").map(Number);

    return endOfDay
      ? new Date(Date.UTC(year, month - 1, day, 23, 59, 59, 999))
      : new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  }

  async getEvents(userId: string, from?: string, to?: string) {
    const start = from
      ? this.parseRangeBoundary(from, false)
      : new Date("2027-01-01T00:00:00.000Z");

    const end = to
      ? this.parseRangeBoundary(to, true)
      : new Date("2027-12-31T23:59:59.999Z");

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      start > end
    ) {
      throw new BadRequestException("Invalid calendar date range");
    }

    const [schedules, tasks, milestones] = await Promise.all([
      this.prisma.schedule.findMany({
        where: {
          userId,
          startAt: { lte: end },
          endAt: { gte: start },
        },
        select: {
          id: true,
          title: true,
          startAt: true,
          endAt: true,
          status: true,
          taskId: true,
        },
      }),

      this.prisma.task.findMany({
        where: {
          userId,
          dueDate: { gte: start, lte: end },
        },
        select: {
          id: true,
          title: true,
          dueDate: true,
          status: true,
          priority: true,
        },
      }),

      this.prisma.milestone.findMany({
        where: {
          userId,
          dueDate: { gte: start, lte: end },
        },
        select: {
          id: true,
          title: true,
          dueDate: true,
          isCompleted: true,
          goalId: true,
        },
      }),
    ]);

    const events = [
      ...schedules.map((item) => ({
        id: `schedule-${item.id}`,
        title: item.title,
        start: item.startAt.toISOString(),
        end: item.endAt.toISOString(),
        allDay: false,
        type: "schedule",
        status: item.status,
        taskId: item.taskId,
      })),

      ...tasks
        .filter((item) => item.dueDate !== null)
        .map((item) => ({
          id: `task-${item.id}`,
          title: item.title,
          // Date-only serialization prevents timezone shifts for all-day events.
          start: item.dueDate!.toISOString().slice(0, 10),
          allDay: true,
          type: "task",
          status: item.status,
          priority: item.priority,
        })),

      ...milestones
        .filter((item) => item.dueDate !== null)
        .map((item) => ({
          id: `milestone-${item.id}`,
          title: item.title,
          start: item.dueDate!.toISOString().slice(0, 10),
          allDay: true,
          type: "milestone",
          isCompleted: item.isCompleted,
          goalId: item.goalId,
        })),
    ];

    return events.sort((a, b) => {
      const dateA = a.start ? new Date(a.start).getTime() : 0;
      const dateB = b.start ? new Date(b.start).getTime() : 0;

      return dateA - dateB;
    });
  }
}
