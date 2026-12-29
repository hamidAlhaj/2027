import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import { RecurrenceFrequency, TaskPriority } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { CreateRecurringTaskDto } from "./dto/create-recurring-task.dto";
import { UpdateRecurringTaskDto } from "./dto/update-recurring-task.dto";

@Injectable()
export class RecurringTasksService {
  constructor(private readonly prisma: PrismaService) {}

  private validateDates(startDate: Date, endDate?: Date | null) {
    if (Number.isNaN(startDate.getTime())) {
      throw new BadRequestException("Invalid start date");
    }

    if (endDate) {
      if (Number.isNaN(endDate.getTime()) || endDate < startDate) {
        throw new BadRequestException(
          "endDate must be a valid date on or after startDate",
        );
      }
    }
  }

  async create(dto: CreateRecurringTaskDto) {
    const startDate = new Date(dto.startDate);
    const endDate = dto.endDate ? new Date(dto.endDate) : null;

    this.validateDates(startDate, endDate);

    return this.prisma.recurringTask.create({
      data: {
        title: dto.title,
        description: dto.description,
        priority: dto.priority ?? TaskPriority.MEDIUM,
        frequency: dto.frequency,
        interval: dto.interval ?? 1,
        weekdays: dto.weekdays ?? [],
        startDate,
        endDate,
      },
    });
  }

  findAll() {
    return this.prisma.recurringTask.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        _count: {
          select: { tasks: true },
        },
      },
    });
  }

  async findOne(id: string) {
    const recurringTask = await this.prisma.recurringTask.findUnique({
      where: { id },
      include: {
        tasks: {
          orderBy: { occurrenceDate: "asc" },
        },
      },
    });

    if (!recurringTask) {
      throw new NotFoundException("Recurring task not found");
    }

    return recurringTask;
  }

  async update(id: string, dto: UpdateRecurringTaskDto) {
    const existing = await this.prisma.recurringTask.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException("Recurring task not found");
    }

    const startDate =
      dto.startDate !== undefined
        ? new Date(dto.startDate)
        : existing.startDate;

    const endDate =
      dto.endDate !== undefined
        ? dto.endDate
          ? new Date(dto.endDate)
          : null
        : existing.endDate;

    this.validateDates(startDate, endDate);

    return this.prisma.recurringTask.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.description !== undefined && {
          description: dto.description,
        }),
        ...(dto.priority !== undefined && {
          priority: dto.priority,
        }),
        ...(dto.frequency !== undefined && {
          frequency: dto.frequency,
        }),
        ...(dto.interval !== undefined && {
          interval: dto.interval,
        }),
        ...(dto.weekdays !== undefined && {
          weekdays: dto.weekdays,
        }),
        ...(dto.startDate !== undefined && { startDate }),
        ...(dto.endDate !== undefined && { endDate }),
        ...(dto.isActive !== undefined && {
          isActive: dto.isActive,
        }),
      },
    });
  }

  async remove(id: string) {
    const existing = await this.prisma.recurringTask.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException("Recurring task not found");
    }

    await this.prisma.recurringTask.delete({
      where: { id },
    });

    return {
      message: "Recurring task deleted successfully",
      id,
    };
  }

  async generate(id: string, from: string, to: string) {
    const template = await this.prisma.recurringTask.findUnique({
      where: { id },
    });

    if (!template) {
      throw new NotFoundException("Recurring task not found");
    }

    if (!template.isActive) {
      throw new BadRequestException("Recurring task is inactive");
    }

    if (!from || !to) {
      throw new BadRequestException("from and to dates are required");
    }

    const rangeStart = new Date(from);
    const rangeEnd = new Date(to);

    if (
      Number.isNaN(rangeStart.getTime()) ||
      Number.isNaN(rangeEnd.getTime()) ||
      rangeStart > rangeEnd
    ) {
      throw new BadRequestException("Invalid generation date range");
    }

    const templateStart = new Date(template.startDate);
    const templateEnd = template.endDate ? new Date(template.endDate) : null;

    const start = new Date(
      Math.max(rangeStart.getTime(), templateStart.getTime()),
    );

    const end = templateEnd
      ? new Date(Math.min(rangeEnd.getTime(), templateEnd.getTime()))
      : rangeEnd;

    if (start > end) {
      return { created: 0, message: "No dates in the requested range" };
    }

    const days = Math.floor((end.getTime() - start.getTime()) / 86400000) + 1;

    if (days > 366) {
      throw new BadRequestException(
        "Generate a maximum of 366 days per request",
      );
    }

    const startUtc = Date.UTC(
      templateStart.getUTCFullYear(),
      templateStart.getUTCMonth(),
      templateStart.getUTCDate(),
    );

    const startWeek = Math.floor(startUtc / 86400000 / 7);

    const weekdays =
      template.weekdays.length > 0
        ? template.weekdays
        : [templateStart.getUTCDay()];

    const occurrences: Date[] = [];

    for (let i = 0; i < days; i++) {
      const date = new Date(start);
      date.setUTCDate(date.getUTCDate() + i);

      const dayUtc = Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate(),
      );

      const dayNumber = Math.floor(dayUtc / 86400000);
      const dayDifference = dayNumber - Math.floor(startUtc / 86400000);

      let matches = false;

      if (template.frequency === RecurrenceFrequency.DAILY) {
        matches = dayDifference % template.interval === 0;
      }

      if (template.frequency === RecurrenceFrequency.WEEKLY) {
        const weekNumber = Math.floor(dayNumber / 7);
        const weekDifference = weekNumber - startWeek;

        matches =
          weekDifference >= 0 &&
          weekDifference % template.interval === 0 &&
          weekdays.includes(date.getUTCDay());
      }

      if (template.frequency === RecurrenceFrequency.MONTHLY) {
        const monthDifference =
          (date.getUTCFullYear() - templateStart.getUTCFullYear()) * 12 +
          date.getUTCMonth() -
          templateStart.getUTCMonth();

        matches =
          monthDifference >= 0 &&
          monthDifference % template.interval === 0 &&
          date.getUTCDate() === templateStart.getUTCDate();
      }

      if (matches) {
        occurrences.push(
          new Date(
            Date.UTC(
              date.getUTCFullYear(),
              date.getUTCMonth(),
              date.getUTCDate(),
            ),
          ),
        );
      }
    }

    if (occurrences.length === 0) {
      return { created: 0, message: "No matching occurrences found" };
    }

    const result = await this.prisma.task.createMany({
      data: occurrences.map((occurrenceDate) => ({
        title: template.title,
        description: template.description,
        priority: template.priority,
        status: "TODO" as const,
        recurringTaskId: template.id,
        occurrenceDate,
        dueDate: occurrenceDate,
      })),
      skipDuplicates: true,
    });

    return {
      created: result.count,
      requested: occurrences.length,
    };
  }
}
