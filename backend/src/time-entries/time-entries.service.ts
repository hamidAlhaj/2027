import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { CreateTimeEntryDto } from "./dto/create-time-entry.dto";
import { UpdateTimeEntryDto } from "./dto/update-time-entry.dto";

@Injectable()
export class TimeEntriesService {
  constructor(private readonly prisma: PrismaService) {}

  private calculateDuration(startAt: Date, endAt: Date): number {
    const difference = endAt.getTime() - startAt.getTime();

    if (
      Number.isNaN(startAt.getTime()) ||
      Number.isNaN(endAt.getTime()) ||
      difference <= 0
    ) {
      throw new BadRequestException("endAt must be after startAt");
    }

    // Completed entries must have a positive duration; round partial minutes up.
    return Math.max(1, Math.ceil(difference / 60000));
  }

  private isActiveTimerConflict(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    );
  }

  private activeTimerConflictError() {
    return new BadRequestException(
      "Another time entry is already running. Stop it first.",
    );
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

  async create(userId: string, dto: CreateTimeEntryDto) {
    const startAt = new Date(dto.startAt);
    const endAt = dto.endAt ? new Date(dto.endAt) : null;

    if (endAt && endAt <= startAt) {
      throw new BadRequestException("endAt must be after startAt");
    }

    await this.validateTask(userId, dto.taskId);

    if (!endAt) {
      const activeEntry = await this.prisma.timeEntry.findFirst({
        where: { userId, endAt: null },
        select: { id: true },
      });

      if (activeEntry) {
        throw this.activeTimerConflictError();
      }
    }

    try {
      return await this.prisma.timeEntry.create({
        data: {
          userId,
          startAt,
          endAt,
          durationMinutes: endAt
            ? this.calculateDuration(startAt, endAt)
            : null,
          taskId: dto.taskId || null,
          note: dto.note,
        },
        include: {
          task: {
            select: {
              id: true,
              title: true,
              status: true,
            },
          },
        },
      });
    } catch (error) {
      if (!endAt && this.isActiveTimerConflict(error)) {
        throw this.activeTimerConflictError();
      }

      throw error;
    }
  }

  async findAll(
    userId: string,
    filters: {
      taskId?: string;
      from?: string;
      to?: string;
      active?: string;
    },
  ) {
    const where: {
      userId: string;
      taskId?: string;
      startAt?: { gte?: Date; lte?: Date };
      endAt?: null;
    } = { userId };

    if (filters.taskId) {
      await this.validateTask(userId, filters.taskId);
      where.taskId = filters.taskId;
    }

    if (filters.from || filters.to) {
      where.startAt = {};

      if (filters.from) {
        const from = new Date(filters.from);

        if (Number.isNaN(from.getTime())) {
          throw new BadRequestException("Invalid from date");
        }

        where.startAt.gte = from;
      }

      if (filters.to) {
        const to = new Date(filters.to);

        if (Number.isNaN(to.getTime())) {
          throw new BadRequestException("Invalid to date");
        }

        where.startAt.lte = to;
      }

      if (
        where.startAt.gte &&
        where.startAt.lte &&
        where.startAt.gte > where.startAt.lte
      ) {
        throw new BadRequestException("from must be before to");
      }
    }

    if (filters.active === "true") {
      where.endAt = null;
    }

    return this.prisma.timeEntry.findMany({
      where,
      orderBy: { startAt: "desc" },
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
    const entry = await this.prisma.timeEntry.findFirst({
      where: { id, userId },
      include: { task: true },
    });

    if (!entry) {
      throw new NotFoundException("Time entry not found");
    }

    return entry;
  }

  async update(userId: string, id: string, dto: UpdateTimeEntryDto) {
    const existing = await this.prisma.timeEntry.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException("Time entry not found");
    }

    const startAt =
      dto.startAt !== undefined ? new Date(dto.startAt) : existing.startAt;

    const endAt =
      dto.endAt !== undefined
        ? dto.endAt
          ? new Date(dto.endAt)
          : null
        : existing.endAt;

    if (endAt && endAt <= startAt) {
      throw new BadRequestException("endAt must be after startAt");
    }

    const taskId = dto.taskId !== undefined ? dto.taskId : existing.taskId;

    await this.validateTask(userId, taskId);

    if (endAt === null && existing.endAt !== null) {
      const activeEntry = await this.prisma.timeEntry.findFirst({
        where: {
          userId,
          endAt: null,
          id: { not: id },
        },
        select: { id: true },
      });

      if (activeEntry) {
        throw this.activeTimerConflictError();
      }
    }

    try {
      return await this.prisma.timeEntry.update({
        where: { id, userId },
        data: {
          ...(dto.startAt !== undefined && { startAt }),
          ...(dto.endAt !== undefined && { endAt }),
          ...(dto.taskId !== undefined && { taskId }),
          ...(dto.note !== undefined && { note: dto.note }),
          durationMinutes: endAt
            ? this.calculateDuration(startAt, endAt)
            : null,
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
    } catch (error) {
      if (endAt === null && this.isActiveTimerConflict(error)) {
        throw this.activeTimerConflictError();
      }

      throw error;
    }
  }

  async remove(userId: string, id: string) {
    const entry = await this.prisma.timeEntry.findFirst({
      where: { id, userId },
      select: { id: true },
    });

    if (!entry) {
      throw new NotFoundException("Time entry not found");
    }

    await this.prisma.timeEntry.delete({ where: { id, userId } });

    return {
      message: "Time entry deleted successfully",
      id,
    };
  }
}
