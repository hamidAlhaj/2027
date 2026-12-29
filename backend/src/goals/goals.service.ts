import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";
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

    const [completed, activeEntries] = await Promise.all([
      this.prisma.timeEntry.aggregate({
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
        select: { startAt: true },
      }),
    ]);

    const completedMinutes = completed._sum.durationMinutes ?? 0;
    const activeMinutes = activeEntries.reduce(
      (total, entry) =>
        total +
        Math.max(
          0,
          Math.floor((now.getTime() - entry.startAt.getTime()) / 60000),
        ),
      0,
    );

    const loggedMinutes = completedMinutes + activeMinutes;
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
      remainingMinutes,
      progressPercent,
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
