import { Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getSummary(userId: string) {
    const now = new Date();

    const [
      totalGoals,
      totalMilestones,
      totalTasks,
      tasksByStatus,
      trackedTime,
      activeEntry,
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
          task: {
            select: {
              id: true,
              title: true,
            },
          },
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
        activeEntry,
      },
      upcomingTasks,
      upcomingMilestones,
    };
  }
}
