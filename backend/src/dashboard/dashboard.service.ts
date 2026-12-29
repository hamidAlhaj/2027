import { BadRequestException, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(userId: string, tzOffsetMinutesValue?: string) {
    const now = new Date();
    let tzOffsetMinutes = 0;

    if (tzOffsetMinutesValue !== undefined && tzOffsetMinutesValue !== "") {
      tzOffsetMinutes = Number(tzOffsetMinutesValue);
      if (
        !Number.isInteger(tzOffsetMinutes) ||
        Math.abs(tzOffsetMinutes) > 14 * 60
      ) {
        throw new BadRequestException("Invalid tzOffsetMinutes");
      }
    }

    // Date-only activity is stored as UTC midnight for the user's local date.
    const localNow = new Date(now.getTime() - tzOffsetMinutes * 60_000);
    const todayUtcStart = new Date(
      Date.UTC(
        localNow.getUTCFullYear(),
        localNow.getUTCMonth(),
        localNow.getUTCDate(),
      ),
    );
    const todayUtcEnd = new Date(todayUtcStart.getTime() + 24 * 60 * 60 * 1000);
    const localDayStart = new Date(
      todayUtcStart.getTime() + tzOffsetMinutes * 60_000,
    );
    const localDayEnd = new Date(localDayStart.getTime() + 24 * 60 * 60 * 1000);

    const [
      totalGoals,
      totalMilestones,
      totalTasks,
      tasksByStatus,
      trackedTime,
      activeEntry,
      todayEntries,
      upcomingTasks,
      upcomingMilestones,
    ] = await Promise.all([
      this.prisma.goal.count({ where: { userId } }),

      this.prisma.milestone.count({ where: { userId } }),

      this.prisma.task.count({ where: { userId } }),

      this.prisma.task.groupBy({
        by: ["status"],
        where: { userId },
        _count: { _all: true },
      }),

      this.prisma.timeEntry.aggregate({
        where: { userId, durationMinutes: { not: null } },
        _sum: { durationMinutes: true },
      }),

      this.prisma.timeEntry.findFirst({
        where: { userId, endAt: null },
        orderBy: { startAt: "desc" },
        select: {
          id: true,
          startAt: true,
          goal: {
            select: {
              id: true,
              title: true,
            },
          },
          task: {
            select: {
              id: true,
              title: true,
            },
          },
        },
      }),

      this.prisma.timeEntry.findMany({
        where: {
          userId,
          OR: [
            { activityDate: { gte: todayUtcStart, lt: todayUtcEnd } },
            {
              activityDate: null,
              startAt: { gte: localDayStart, lt: localDayEnd },
            },
          ],
        },
        select: {
          startAt: true,
          endAt: true,
          durationMinutes: true,
        },
      }),

      this.prisma.task.findMany({
        where: {
          userId,
          dueDate: { gte: now },
          status: { notIn: ["DONE", "CANCELLED"] },
          parentId: null,
        },
        orderBy: { dueDate: "asc" },
        take: 5,
        select: {
          id: true,
          title: true,
          dueDate: true,
          priority: true,
          status: true,
        },
      }),

      this.prisma.milestone.findMany({
        where: {
          userId,
          dueDate: { gte: now },
          isCompleted: false,
        },
        orderBy: { dueDate: "asc" },
        take: 5,
        select: {
          id: true,
          title: true,
          dueDate: true,
          goal: {
            select: {
              id: true,
              title: true,
            },
          },
        },
      }),
    ]);

    const completedTasks =
      tasksByStatus.find((item) => item.status === "DONE")?._count._all ?? 0;

    const loggedMinutes = trackedTime._sum.durationMinutes ?? 0;

    const activeMinutes = activeEntry
      ? Math.max(
          0,
          Math.floor((now.getTime() - activeEntry.startAt.getTime()) / 60000),
        )
      : 0;

    const todayMinutes = todayEntries.reduce((total, entry) => {
      if (entry.endAt === null) {
        return (
          total +
          Math.max(
            0,
            Math.floor((now.getTime() - entry.startAt.getTime()) / 60000),
          )
        );
      }

      return total + (entry.durationMinutes ?? 0);
    }, 0);

    return {
      year: 2027,
      overview: {
        totalGoals,
        totalMilestones,
        totalTasks,
        completedTasks,
        completionRate:
          totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
      },
      tasksByStatus: tasksByStatus.map((item) => ({
        status: item.status,
        count: item._count._all,
      })),
      timeTracking: {
        loggedMinutes,
        activeMinutes,
        totalMinutes: loggedMinutes + activeMinutes,
        todayMinutes,
        activeEntry,
      },
      upcomingTasks,
      upcomingMilestones,
    };
  }
}
