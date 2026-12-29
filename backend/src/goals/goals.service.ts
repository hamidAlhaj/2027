import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";

import { PrismaService } from "../prisma/prisma.service";
import { CreateGoalDto } from "./dto/create-goal.dto";
import { UpdateGoalDto } from "./dto/update-goal.dto";

@Injectable()
export class GoalsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateGoalDto) {
    if (
      dto.startDate &&
      dto.targetDate &&
      new Date(dto.targetDate) < new Date(dto.startDate)
    ) {
      throw new BadRequestException(
        "Target date cannot be earlier than start date",
      );
    }

    return this.prisma.goal.create({
      data: {
        title: dto.title,
        description: dto.description,
        status: dto.status,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        targetDate: dto.targetDate ? new Date(dto.targetDate) : null,
      },
      include: {
        _count: {
          select: {
            tasks: true,
            milestones: true,
          },
        },
      },
    });
  }

  async findAll() {
    return this.prisma.goal.findMany({
      orderBy: {
        createdAt: "desc",
      },
      include: {
        _count: {
          select: {
            tasks: true,
            milestones: true,
          },
        },
      },
    });
  }

  async findOne(id: string) {
    const goal = await this.prisma.goal.findUnique({
      where: { id },
      include: {
        milestones: {
          orderBy: {
            sortOrder: "asc",
          },
        },
        tasks: {
          orderBy: {
            sortOrder: "asc",
          },
        },
        _count: {
          select: {
            tasks: true,
            milestones: true,
          },
        },
      },
    });

    if (!goal) {
      throw new NotFoundException(`Goal with ID ${id} not found`);
    }

    return goal;
  }

  async update(id: string, dto: UpdateGoalDto) {
    const existingGoal = await this.prisma.goal.findUnique({
      where: { id },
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

    return this.prisma.goal.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.description !== undefined && {
          description: dto.description,
        }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.startDate !== undefined && { startDate }),
        ...(dto.targetDate !== undefined && { targetDate }),
      },
      include: {
        _count: {
          select: {
            tasks: true,
            milestones: true,
          },
        },
      },
    });
  }

  async remove(id: string) {
    const goal = await this.prisma.goal.findUnique({
      where: { id },
    });

    if (!goal) {
      throw new NotFoundException(`Goal with ID ${id} not found`);
    }

    await this.prisma.goal.delete({
      where: { id },
    });

    return {
      message: "Goal deleted successfully",
      id,
    };
  }
}
