import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ScheduleStatus } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { CreateScheduleDto } from "./dto/create-schedule.dto";
import { UpdateScheduleDto } from "./dto/update-schedule.dto";

@Injectable()
export class SchedulesService {
  constructor(private readonly prisma: PrismaService) {}

  private validateDates(startAt: Date, endAt: Date) {
    if (
      Number.isNaN(startAt.getTime()) ||
      Number.isNaN(endAt.getTime()) ||
      endAt <= startAt
    ) {
      throw new BadRequestException("endAt must be a valid date after startAt");
    }
  }

  private async validateTask(userId: string, taskId?: string | null) {
    if (!taskId) return;

    const task = await this.prisma.task.findFirst({
      where: { id: taskId, userId },
      select: { id: true },
    });

    if (!task) {
      throw new NotFoundException("Task not found");
    }
  }

  async create(userId: string, dto: CreateScheduleDto) {
    const startAt = new Date(dto.startAt);
    const endAt = new Date(dto.endAt);

    this.validateDates(startAt, endAt);
    await this.validateTask(userId, dto.taskId);

    return this.prisma.schedule.create({
      data: {
        userId,
        title: dto.title,
        description: dto.description,
        startAt,
        endAt,
        status: dto.status ?? ScheduleStatus.PLANNED,
        taskId: dto.taskId || null,
      },
      include: {
        task: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });
  }

  async findAll(
    userId: string,
    filters: { from?: string; to?: string; taskId?: string },
  ) {
    const where: {
      userId: string;
      taskId?: string;
      startAt?: { gte?: Date; lte?: Date };
      endAt?: { gte?: Date };
    } = { userId };

    if (filters.taskId) {
      await this.validateTask(userId, filters.taskId);
      where.taskId = filters.taskId;
    }

    if (filters.from) {
      const from = new Date(filters.from);

      if (Number.isNaN(from.getTime())) {
        throw new BadRequestException("Invalid from date");
      }

      where.endAt = { gte: from };
    }

    if (filters.to) {
      const to = new Date(filters.to);

      if (Number.isNaN(to.getTime())) {
        throw new BadRequestException("Invalid to date");
      }

      where.startAt = { lte: to };
    }

    if (filters.from && filters.to) {
      if (new Date(filters.from) > new Date(filters.to)) {
        throw new BadRequestException("from must be before to");
      }
    }

    return this.prisma.schedule.findMany({
      where,
      orderBy: { startAt: "asc" },
      include: {
        task: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });
  }

  async findOne(userId: string, id: string) {
    const schedule = await this.prisma.schedule.findFirst({
      where: { id, userId },
      include: { task: true },
    });

    if (!schedule) {
      throw new NotFoundException("Schedule not found");
    }

    return schedule;
  }

  async update(userId: string, id: string, dto: UpdateScheduleDto) {
    const existing = await this.prisma.schedule.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException("Schedule not found");
    }

    const startAt =
      dto.startAt !== undefined ? new Date(dto.startAt) : existing.startAt;

    const endAt =
      dto.endAt !== undefined ? new Date(dto.endAt) : existing.endAt;

    this.validateDates(startAt, endAt);

    const taskId = dto.taskId !== undefined ? dto.taskId : existing.taskId;

    await this.validateTask(userId, taskId);

    return this.prisma.schedule.update({
      where: { id, userId },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.description !== undefined && {
          description: dto.description,
        }),
        ...(dto.startAt !== undefined && { startAt }),
        ...(dto.endAt !== undefined && { endAt }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.taskId !== undefined && { taskId }),
      },
      include: {
        task: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });
  }

  async remove(userId: string, id: string) {
    const schedule = await this.prisma.schedule.findFirst({
      where: { id, userId },
      select: { id: true },
    });

    if (!schedule) {
      throw new NotFoundException("Schedule not found");
    }

    await this.prisma.schedule.delete({ where: { id, userId } });

    return {
      message: "Schedule deleted successfully",
      id,
    };
  }
}
