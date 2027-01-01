import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { GoalPeriod, TaskStatus, TimeEntrySource } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { sumLiveCompletionCreditMinutes } from "../tasks/task-completion-credit";
import { getEntryEffectiveMinutes } from "../time-entries/time-accounting";
import { CreateGoalDto } from "./dto/create-goal.dto";
import { UpdateGoalDto } from "./dto/update-goal.dto";

const GOAL_COUNT_INCLUDE = {
  _count: {
    select: {
      tasks: true,
      milestones: true,
    },
  },
} as const;

function roundHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100;
}

@Injectable()
export class GoalsService {
  constructor(private readonly prisma: PrismaService) {}

  private async getTimeSummary(
    userId: string,
    goalId: string,
    targetMinutes: number | null,
  ) {
    const now = new Date();
    const goalMatch = {
      OR: [
        { goalId },
        {
          goalId: null,
          task: {
            OR: [
              { goalId },
              {
                goalId: null,
                milestone: {
                  goalId,
                },
              },
            ],
          },
        },
      ],
    };

    const [completedBySource, activeEntries, completionCredits] =
      await Promise.all([
        this.prisma.timeEntry.groupBy({
          by: ["source"],
          where: {
            userId,
            durationMinutes: { not: null },
            ...goalMatch,
          },
          _sum: { durationMinutes: true },
        }),
        this.prisma.timeEntry.findMany({
          where: {
            userId,
            endAt: null,
            ...goalMatch,
          },
          select: {
            taskId: true,
            startAt: true,
            endAt: true,
            durationMinutes: true,
            accumulatedSeconds: true,
            runningSince: true,
            pausedAt: true,
            plannedSeconds: true,
            source: true,
          },
        }),
        this.prisma.taskCompletionCredit.findMany({
          where: {
            userId,
            goalId,
          },
          select: {
            taskId: true,
            creditedMinutes: true,
          },
        }),
      ]);

    const sourceTotals: Record<TimeEntrySource, number> = {
      [TimeEntrySource.MANUAL]: 0,
      [TimeEntrySource.TIMER]: 0,
      [TimeEntrySource.POMODORO]: 0,
    };

    for (const row of completedBySource) {
      sourceTotals[row.source] += row._sum.durationMinutes ?? 0;
    }

    const nowMs = now.getTime();
    const activeMinutesByTaskId = new Map<string, number>();
    for (const entry of activeEntries) {
      const effective = getEntryEffectiveMinutes(entry, nowMs);
      sourceTotals[entry.source] += effective;
      if (entry.taskId) {
        activeMinutesByTaskId.set(
          entry.taskId,
          (activeMinutesByTaskId.get(entry.taskId) ?? 0) + effective,
        );
      }
    }

    const manualMinutes = sourceTotals[TimeEntrySource.MANUAL];
    const timerMinutes = sourceTotals[TimeEntrySource.TIMER];
    const pomodoroMinutes = sourceTotals[TimeEntrySource.POMODORO];
    const actualMinutes = manualMinutes + timerMinutes + pomodoroMinutes;
    const completionCreditMinutes = sumLiveCompletionCreditMinutes(
      completionCredits,
      activeMinutesByTaskId,
    );
    const loggedMinutes = actualMinutes + completionCreditMinutes;
    const remainingMinutes =
      targetMinutes === null
        ? null
        : Math.max(targetMinutes - loggedMinutes, 0);
    const progressPercent =
      targetMinutes === null || targetMinutes <= 0
        ? null
        : (loggedMinutes / targetMinutes) * 100;

    return {
      loggedMinutes,
      actualMinutes,
      completionCreditMinutes,
      manualMinutes,
      timerMinutes,
      pomodoroMinutes,
      remainingMinutes,
      progressPercent,
      targetHours: targetMinutes === null ? null : roundHours(targetMinutes),
      loggedHours: roundHours(loggedMinutes),
      actualHours: roundHours(actualMinutes),
      completionCreditHours: roundHours(completionCreditMinutes),
      remainingHours:
        remainingMinutes === null ? null : roundHours(remainingMinutes),
    };
  }

  private async withTimeSummary<
    T extends { id: string; targetMinutes: number | null },
  >(userId: string, goal: T) {
    const summary = await this.getTimeSummary(
      userId,
      goal.id,
      goal.targetMinutes,
    );

    return {
      ...goal,
      ...summary,
    };
  }

  async create(userId: string, dto: CreateGoalDto) {
    if (
      dto.startDate &&
      dto.targetDate &&
      new Date(dto.targetDate) < new Date(dto.startDate)
    ) {
      throw new BadRequestException(
        "Target date cannot be earlier than start date",
      );
    }

    const goal = await this.prisma.goal.create({
      data: {
        userId,
        title: dto.title,
        description: dto.description,
        status: dto.status,
        period: dto.period ?? GoalPeriod.CUSTOM,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        targetDate: dto.targetDate ? new Date(dto.targetDate) : null,
        targetMinutes: dto.targetMinutes ?? null,
      },
      include: GOAL_COUNT_INCLUDE,
    });

    return this.withTimeSummary(userId, goal);
  }

  async findAll(userId: string) {
    const goals = await this.prisma.goal.findMany({
      where: { userId },
      orderBy: {
        createdAt: "desc",
      },
      include: GOAL_COUNT_INCLUDE,
    });

    return Promise.all(
      goals.map((goal) => this.withTimeSummary(userId, goal)),
    );
  }

  async getRoadmap(userId: string) {
    const now = new Date();
    const todayStartUtc = Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate(),
    );

    const goals = await this.prisma.goal.findMany({
      where: { userId },
      orderBy: [{ startDate: "asc" }, { targetDate: "asc" }, { createdAt: "desc" }],
      include: {
        milestones: {
          where: { userId },
          orderBy: [{ sortOrder: "asc" }, { dueDate: "asc" }],
          include: {
            tasks: {
              where: { userId, parentId: null },
              orderBy: [{ sortOrder: "asc" }, { dueDate: "asc" }],
              select: {
                id: true,
                title: true,
                status: true,
                priority: true,
                dueDate: true,
                estimatedMinutes: true,
                milestoneId: true,
                goalId: true,
              },
            },
          },
        },
        tasks: {
          where: { userId, parentId: null },
          orderBy: [{ sortOrder: "asc" }, { dueDate: "asc" }],
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            dueDate: true,
            estimatedMinutes: true,
            milestoneId: true,
            goalId: true,
          },
        },
        ...GOAL_COUNT_INCLUDE,
      },
    });

    let totalMilestones = 0;
    let completedMilestones = 0;
    let upcomingMilestones = 0;
    let overdueMilestones = 0;

    const enrichedGoals = await Promise.all(
      goals.map(async (goal) => {
        const timeSummary = await this.getTimeSummary(
          userId,
          goal.id,
          goal.targetMinutes,
        );

        const milestones = goal.milestones.map((milestone) => {
          const dueMs = milestone.dueDate
            ? Date.UTC(
                milestone.dueDate.getUTCFullYear(),
                milestone.dueDate.getUTCMonth(),
                milestone.dueDate.getUTCDate(),
              )
            : null;
          const isOverdue =
            !milestone.isCompleted && dueMs !== null && dueMs < todayStartUtc;
          const isUpcoming =
            !milestone.isCompleted && dueMs !== null && dueMs >= todayStartUtc;

          totalMilestones += 1;
          if (milestone.isCompleted) {
            completedMilestones += 1;
          } else if (isOverdue) {
            overdueMilestones += 1;
          } else if (isUpcoming) {
            upcomingMilestones += 1;
          }

          const taskTotal = milestone.tasks.length;
          const taskCompleted = milestone.tasks.filter(
            (t) => t.status === TaskStatus.DONE,
          ).length;

          return {
            ...milestone,
            isOverdue,
            isUpcoming,
            taskSummary: {
              total: taskTotal,
              completed: taskCompleted,
              active: taskTotal - taskCompleted,
            },
          };
        });

        const unlinkedTasks = goal.tasks.filter((task) => !task.milestoneId);
        const taskTotal = goal.tasks.length;
        const taskCompleted = goal.tasks.filter(
          (task) => task.status === TaskStatus.DONE,
        ).length;

        const milestoneCompletedCount = milestones.filter(
          (m) => m.isCompleted,
        ).length;

        return {
          ...goal,
          ...timeSummary,
          milestones,
          unlinkedTasks,
          milestoneSummary: {
            total: milestones.length,
            completed: milestoneCompletedCount,
            upcoming: milestones.filter((m) => m.isUpcoming).length,
            overdue: milestones.filter((m) => m.isOverdue).length,
          },
          taskSummary: {
            total: taskTotal,
            completed: taskCompleted,
            active: taskTotal - taskCompleted,
          },
        };
      }),
    );

    return {
      generatedAt: now.toISOString(),
      summary: {
        totalGoals: enrichedGoals.length,
        totalMilestones,
        completedMilestones,
        upcomingMilestones,
        overdueMilestones,
      },
      goals: enrichedGoals,
    };
  }

  async findOne(userId: string, id: string) {
    const goal = await this.prisma.goal.findFirst({
      where: { id, userId },
      include: {
        milestones: {
          where: { userId },
          orderBy: {
            sortOrder: "asc",
          },
        },
        tasks: {
          where: { userId },
          orderBy: {
            sortOrder: "asc",
          },
        },
        ...GOAL_COUNT_INCLUDE,
      },
    });

    if (!goal) {
      throw new NotFoundException(`Goal with ID ${id} not found`);
    }

    return this.withTimeSummary(userId, goal);
  }

  async update(userId: string, id: string, dto: UpdateGoalDto) {
    const existingGoal = await this.prisma.goal.findFirst({
      where: { id, userId },
    });

    if (!existingGoal) {
      throw new NotFoundException(`Goal with ID ${id} not found`);
    }

    const startDate =
      dto.startDate !== undefined
        ? dto.startDate
          ? new Date(dto.startDate)
          : null
        : existingGoal.startDate;

    const targetDate =
      dto.targetDate !== undefined
        ? dto.targetDate
          ? new Date(dto.targetDate)
          : null
        : existingGoal.targetDate;

    if (startDate && targetDate && targetDate < startDate) {
      throw new BadRequestException(
        "Target date cannot be earlier than start date",
      );
    }

    const goal = await this.prisma.goal.update({
      where: { id, userId },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.description !== undefined && {
          description: dto.description,
        }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.period !== undefined && { period: dto.period }),
        ...(dto.startDate !== undefined && { startDate }),
        ...(dto.targetDate !== undefined && { targetDate }),
        ...(dto.targetMinutes !== undefined && {
          targetMinutes: dto.targetMinutes,
        }),
      },
      include: GOAL_COUNT_INCLUDE,
    });

    return this.withTimeSummary(userId, goal);
  }

  async remove(userId: string, id: string) {
    const goal = await this.prisma.goal.findFirst({
      where: { id, userId },
      select: { id: true },
    });

    if (!goal) {
      throw new NotFoundException(`Goal with ID ${id} not found`);
    }

    await this.prisma.goal.delete({
      where: { id, userId },
    });

    return {
      message: "Goal deleted successfully",
      id,
    };
  }
}

