import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";
import { CreateMilestoneDto } from "./dto/create-milestone.dto";
import { UpdateMilestoneDto } from "./dto/update-milestone.dto";
import { ReorderMilestonesDto } from "./dto/reorder-milestones.dto";

@Injectable()
export class MilestonesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, goalId: string, dto: CreateMilestoneDto) {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, userId },
      select: { id: true },
    });

    if (!goal) {
      throw new NotFoundException(`Goal with ID ${goalId} not found`);
    }

    let sortOrder = dto.sortOrder;

    if (sortOrder === undefined) {
      const result = await this.prisma.milestone.aggregate({
        where: { userId, goalId },
        _max: { sortOrder: true },
      });

      sortOrder = (result._max.sortOrder ?? -1) + 1;
    }

    return this.prisma.milestone.create({
      data: {
        userId,
        title: dto.title,
        description: dto.description,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        isCompleted: dto.isCompleted ?? false,
        sortOrder,
        goalId,
      },
    });
  }

  async findAllByGoal(userId: string, goalId: string) {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, userId },
      select: { id: true },
    });

    if (!goal) {
      throw new NotFoundException(`Goal with ID ${goalId} not found`);
    }

    return this.prisma.milestone.findMany({
      where: { userId, goalId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
  }

  async findOne(userId: string, id: string) {
    const milestone = await this.prisma.milestone.findFirst({
      where: { id, userId },
      include: {
        goal: {
          select: {
            id: true,
            title: true,
          },
        },
        tasks: {
          where: { userId },
          orderBy: { sortOrder: "asc" },
        },
      },
    });

    if (!milestone) {
      throw new NotFoundException(`Milestone with ID ${id} not found`);
    }

    return milestone;
  }

  async update(userId: string, id: string, dto: UpdateMilestoneDto) {
    const existing = await this.prisma.milestone.findFirst({
      where: { id, userId },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException(`Milestone with ID ${id} not found`);
    }

    return this.prisma.milestone.update({
      where: { id, userId },
      data: {
        ...(dto.title !== undefined && {
          title: dto.title,
        }),
        ...(dto.description !== undefined && {
          description: dto.description,
        }),
        ...(dto.dueDate !== undefined && {
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        }),
        ...(dto.isCompleted !== undefined && {
          isCompleted: dto.isCompleted,
        }),
        ...(dto.sortOrder !== undefined && {
          sortOrder: dto.sortOrder,
        }),
      },
    });
  }

  async remove(userId: string, id: string) {
    const milestone = await this.prisma.milestone.findFirst({
      where: { id, userId },
      select: { id: true },
    });

    if (!milestone) {
      throw new NotFoundException(`Milestone with ID ${id} not found`);
    }

    await this.prisma.milestone.delete({
      where: { id, userId },
    });

    return {
      message: "Milestone deleted successfully",
      id,
    };
  }

  async reorder(userId: string, goalId: string, dto: ReorderMilestonesDto) {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, userId },
      select: { id: true },
    });

    if (!goal) {
      throw new NotFoundException(`Goal with ID ${goalId} not found`);
    }

    const [milestones, totalCount] = await Promise.all([
      this.prisma.milestone.findMany({
        where: {
          userId,
          goalId,
          id: { in: dto.milestoneIds },
        },
        select: { id: true },
      }),
      this.prisma.milestone.count({
        where: { userId, goalId },
      }),
    ]);

    if (
      milestones.length !== dto.milestoneIds.length ||
      milestones.length !== totalCount
    ) {
      throw new BadRequestException(
        "milestoneIds must contain every milestone belonging to this goal exactly once",
      );
    }

    await this.prisma.$transaction(
      dto.milestoneIds.map((id, index) =>
        this.prisma.milestone.update({
          where: { id, userId },
          data: { sortOrder: index },
        }),
      ),
    );

    return this.prisma.milestone.findMany({
      where: { userId, goalId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
  }
}
