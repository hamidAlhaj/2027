import { BadRequestException, Injectable } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { sumLiveCompletionCreditMinutes } from "../tasks/task-completion-credit";
import { getEntryEffectiveMinutes } from "../time-entries/time-accounting";

function roundHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100;
}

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
      completionCredits,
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
          endAt: true,
          durationMinutes: true,
          accumulatedSeconds: true,
          runningSince: true,
          pausedAt: true,
          plannedSeconds: true,
          source: true,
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
          accumulatedSeconds: true,
          runningSince: true,
          pausedAt: true,
          plannedSeconds: true,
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

      this.prisma.taskCompletionCredit.findMany({
        where: { userId },
        select: {
          taskId: true,
          creditedMinutes: true,
        },
      }),
    ]);

    const completedTasks =
      tasksByStatus.find((item) => item.status === "DONE")?._count._all ?? 0;

    const loggedMinutes = trackedTime._sum.durationMinutes ?? 0;

    const nowMs = now.getTime();
    const activeMinutes = activeEntry
      ? getEntryEffectiveMinutes(activeEntry, nowMs)
      : 0;

    const todayMinutes = todayEntries.reduce(
      (total, entry) => total + getEntryEffectiveMinutes(entry, nowMs),
      0,
    );

    const activeMinutesByTaskId = new Map<string, number>();
    if (activeEntry?.task?.id && activeMinutes > 0) {
      activeMinutesByTaskId.set(activeEntry.task.id, activeMinutes);
    }

    const actualTrackedMinutes = loggedMinutes + activeMinutes;
    const completionCreditMinutes = sumLiveCompletionCreditMinutes(
      completionCredits,
      activeMinutesByTaskId,
    );
    const totalGoalProgressMinutes =
      actualTrackedMinutes + completionCreditMinutes;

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
        totalMinutes: actualTrackedMinutes,
        todayMinutes,
        activeEntry,
      },
      completionCredits: {
        totalMinutes: completionCreditMinutes,
        totalHours: roundHours(completionCreditMinutes),
      },
      goalProgress: {
        actualTrackedMinutes,
        completionCreditMinutes,
        totalMinutes: totalGoalProgressMinutes,
        totalHours: roundHours(totalGoalProgressMinutes),
      },
      upcomingTasks,
      upcomingMilestones,
    };
  }
}
