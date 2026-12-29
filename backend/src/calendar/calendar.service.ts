import { BadRequestException, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class CalendarService {
  constructor(private readonly prisma: PrismaService) {}

  async getEvents(from?: string, to?: string) {
    const start = from ? new Date(from) : new Date("2027-01-01T00:00:00.000Z");

    const end = to ? new Date(to) : new Date("2027-12-31T23:59:59.999Z");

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
        start: item.startAt,
        end: item.endAt,
        allDay: false,
        type: "schedule",
        status: item.status,
        taskId: item.taskId,
      })),

      ...tasks.map((item) => ({
        id: `task-${item.id}`,
        title: item.title,
        start: item.dueDate,
        allDay: true,
        type: "task",
        status: item.status,
        priority: item.priority,
      })),

      ...milestones.map((item) => ({
        id: `milestone-${item.id}`,
        title: item.title,
        start: item.dueDate,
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
