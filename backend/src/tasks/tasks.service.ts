import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, TaskStatus } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { CreateTaskDto } from "./dto/create-task.dto";
import { UpdateTaskDto } from "./dto/update-task.dto";
import { ReorderTasksDto } from "./dto/reorder-tasks.dto";
import {
  acquireCompletionCreditLock,
  deleteTaskCompletionCredit,
  reconcileTaskCompletionCredit,
} from "./task-completion-credit";

// Advisory-lock serialization can queue several interactive transactions for
// the same user; give them enough budget so queued requests never expire.
const ORDER_TRANSACTION_OPTIONS = {
  maxWait: 15_000,
  timeout: 30_000,
} as const;

// Advisory-lock serialization can queue several interactive transactions for
// the same user; give them enough budget so queued requests never expire.
const ORDER_TRANSACTION_OPTIONS = {
  maxWait: 15_000,
  timeout: 30_000,
} as const;

const TASK_SUMMARY_INCLUDE = {
  goal: { select: { id: true, title: true } },
  milestone: { select: { id: true, title: true } },
  _count: { select: { subtasks: true, timeEntries: true } },
} as const;

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  private async acquireOrderLock(
    tx: Prisma.TransactionClient,
    userId: string,
  ) {
    // Serialize task-order writes per user without blocking unrelated accounts.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(20270001, hashtext(${userId}))`;
  }


  private async validateRelations(
    userId: string,
    goalId?: string | null,
    milestoneId?: string | null,
    parentId?: string | null,
    currentTaskId?: string,
  ): Promise<string | null> {
    let effectiveGoalId = goalId ?? null;

    if (goalId) {
      const goal = await this.prisma.goal.findFirst({
        where: { id: goalId, userId },
        select: { id: true },
      });

      if (!goal) {
        throw new NotFoundException("Goal not found");
      }
    }

    if (milestoneId) {
      const milestone = await this.prisma.milestone.findFirst({
        where: { id: milestoneId, userId },
        select: { id: true, goalId: true },
      });

      if (!milestone) {
        throw new NotFoundException("Milestone not found");
      }

      if (effectiveGoalId && milestone.goalId !== effectiveGoalId) {
        throw new BadRequestException(
          "Milestone does not belong to the specified goal",
        );
      }

      if (!effectiveGoalId) {
        effectiveGoalId = milestone.goalId;
      }
    }

    if (parentId) {
      if (parentId === currentTaskId) {
        throw new BadRequestException("A task cannot be its own parent");
      }

      let parent: { id: string; parentId: string | null } | null =
        await this.prisma.task.findFirst({
          where: { id: parentId, userId },
          select: { id: true, parentId: true },
        });

      if (!parent) {
        throw new NotFoundException("Parent task not found");
      }

      if (currentTaskId) {
        const visited = new Set<string>();

        while (parent) {
          if (parent.id === currentTaskId) {
            throw new BadRequestException(
              "A task cannot be moved under its own descendant",
            );
          }

          if (visited.has(parent.id)) {
            throw new BadRequestException("Parent hierarchy contains a cycle");
          }

          visited.add(parent.id);

          if (!parent.parentId) {
            break;
          }

          parent = await this.prisma.task.findFirst({
            where: { id: parent.parentId, userId },
            select: { id: true, parentId: true },
          });
        }
      }
    }

    return effectiveGoalId;
  }

  private async normalizeOrder(
    tx: Prisma.TransactionClient,
    userId: string,
    status: TaskStatus,
    parentId: string | null,
  ) {
    const tasks = await tx.task.findMany({
      where: { userId, status, parentId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
      select: { id: true },
    });

    await Promise.all(
      tasks.map((task, index) =>
        tx.task.update({
          where: { id: task.id, userId },
          data: { sortOrder: index },
        }),
      ),
    );
  }

  async create(userId: string, dto: CreateTaskDto) {
    const effectiveGoalId = await this.validateRelations(
      userId,
      dto.goalId,
      dto.milestoneId,
      dto.parentId,
    );
    const status = dto.status ?? TaskStatus.TODO;

    return this.prisma.$transaction(async (tx) => {
      await this.acquireOrderLock(tx, userId);

      let sortOrder = dto.sortOrder;
      if (sortOrder === undefined) {
        const result = await tx.task.aggregate({
          where: {
            userId,
            ...(dto.parentId
              ? { parentId: dto.parentId }
              : { status, parentId: null }),
          },
          _max: { sortOrder: true },
        });
        sortOrder = (result._max.sortOrder ?? -1) + 1;
      }

      const created = await tx.task.create({
        data: {
          userId,
          title: dto.title,
          description: dto.description,
          status,
          priority: dto.priority,
          dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          estimatedMinutes: dto.estimatedMinutes,
          goalId: effectiveGoalId,
          milestoneId: dto.milestoneId,
          parentId: dto.parentId,
          sortOrder,
          ...(status === TaskStatus.DONE && { completedAt: new Date() }),
        },
        include: {
          ...TASK_SUMMARY_INCLUDE,
          subtasks: true,
        },
      });

      if (status === TaskStatus.DONE && effectiveGoalId) {
        await acquireCompletionCreditLock(tx, userId);
        await reconcileTaskCompletionCredit(tx, userId, created.id);
      }

      if (dto.sortOrder !== undefined) {
        await this.normalizeOrder(tx, userId, status, dto.parentId ?? null);
        return tx.task.findFirstOrThrow({
          where: { id: created.id, userId },
          include: { ...TASK_SUMMARY_INCLUDE, subtasks: true },
        });
      }

      return created;
    }, ORDER_TRANSACTION_OPTIONS);
  }

  private parseAnchorDate(dateValue?: string, tzOffsetMinutes = 0): Date {
    if (dateValue && dateValue.trim() !== "") {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue.trim());
      if (!match) {
        throw new BadRequestException("date must use the YYYY-MM-DD format");
      }
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const date = new Date(Date.UTC(year, month - 1, day));
      if (
        date.getUTCFullYear() !== year ||
        date.getUTCMonth() !== month - 1 ||
        date.getUTCDate() !== day
      ) {
        throw new BadRequestException("Invalid date");
      }
      return date;
    }

    const now = new Date();
    const localNow = new Date(now.getTime() - tzOffsetMinutes * 60_000);
    return new Date(
      Date.UTC(
        localNow.getUTCFullYear(),
        localNow.getUTCMonth(),
        localNow.getUTCDate(),
      ),
    );
  }

  private resolvePeriodRange(
    period: "daily" | "weekly" | "monthly",
    dateValue?: string,
    tzOffsetMinutesValue?: string,
  ): { start: Date; end: Date } {
    if (period !== "daily" && period !== "weekly" && period !== "monthly") {
      throw new BadRequestException(
        "period must be daily, weekly, or monthly",
      );
    }

    let tzOffsetMinutes = 0;
    if (tzOffsetMinutesValue !== undefined && tzOffsetMinutesValue !== "") {
      tzOffsetMinutes = Number(tzOffsetMinutesValue);
      if (
        !Number.isFinite(tzOffsetMinutes) ||
        Math.abs(tzOffsetMinutes) > 14 * 60
      ) {
        throw new BadRequestException("Invalid tzOffsetMinutes");
      }
    }

    const anchorUtc = this.parseAnchorDate(dateValue, tzOffsetMinutes);
    const dayMs = 24 * 60 * 60 * 1000;

    if (period === "daily") {
      return {
        start: anchorUtc,
        end: new Date(anchorUtc.getTime() + dayMs),
      };
    }

    if (period === "weekly") {
      // ISO week: Monday (1) through Sunday (0 -> 6 offset).
      const dow = anchorUtc.getUTCDay();
      const offsetFromMonday = dow === 0 ? 6 : dow - 1;
      const start = new Date(anchorUtc.getTime() - offsetFromMonday * dayMs);
      const end = new Date(start.getTime() + 7 * dayMs);
      return { start, end };
    }

    const start = new Date(
      Date.UTC(anchorUtc.getUTCFullYear(), anchorUtc.getUTCMonth(), 1),
    );
    const end = new Date(
      Date.UTC(anchorUtc.getUTCFullYear(), anchorUtc.getUTCMonth() + 1, 1),
    );
    return { start, end };
  }

  async findAll(
    userId: string,
    filters: {
      status?: TaskStatus;
      completed?: string;
      goalId?: string;
      milestoneId?: string;
      period?: "daily" | "weekly" | "monthly";
      date?: string;
      from?: string;
      to?: string;
      tzOffsetMinutes?: string;
    },
  ) {
    const where: Prisma.TaskWhereInput = {
      userId,
      parentId: null,
    };

    if (filters.status) {
      where.status = filters.status;
    } else if (filters.completed === "true") {
      where.status = TaskStatus.DONE;
    } else if (filters.completed === "false") {
      where.status = { in: [TaskStatus.TODO, TaskStatus.IN_PROGRESS] };
    }

    if (filters.goalId) {
      where.goalId = filters.goalId;
    }

    if (filters.milestoneId) {
      where.milestoneId = filters.milestoneId;
    }

    let rangeStart: Date | null = null;
    let rangeEnd: Date | null = null;

    if (filters.period) {
      const range = this.resolvePeriodRange(
        filters.period,
        filters.date,
        filters.tzOffsetMinutes,
      );
      rangeStart = range.start;
      rangeEnd = range.end;
    } else if (filters.from || filters.to) {
      if (filters.from) {
        const parsed = new Date(filters.from);
        if (Number.isNaN(parsed.getTime())) {
          throw new BadRequestException("Invalid from date");
        }
        rangeStart = parsed;
      }
      if (filters.to) {
        const parsed = new Date(filters.to);
        if (Number.isNaN(parsed.getTime())) {
          throw new BadRequestException("Invalid to date");
        }
        rangeEnd = parsed;
      }
      if (rangeStart && rangeEnd && rangeStart > rangeEnd) {
        throw new BadRequestException("from must be before to");
      }
    }

    if (rangeStart || rangeEnd) {
      const dateFilter: Prisma.DateTimeNullableFilter = {};
      if (rangeStart) dateFilter.gte = rangeStart;
      if (rangeEnd) {
        if (filters.period) {
          dateFilter.lt = rangeEnd;
        } else {
          dateFilter.lte = rangeEnd;
        }
      }

      where.OR = [
        { dueDate: dateFilter },
        { dueDate: null, occurrenceDate: dateFilter },
      ];
    }

    return this.prisma.task.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { dueDate: "asc" }, { createdAt: "desc" }],
      include: {
        ...TASK_SUMMARY_INCLUDE,
        subtasks: {
          where: { userId },
          orderBy: { sortOrder: "asc" },
          include: TASK_SUMMARY_INCLUDE,
        },
      },
    });
  }

  async findOne(userId: string, id: string) {
    const task = await this.prisma.task.findFirst({
      where: { id, userId },
      include: {
        goal: true,
        milestone: true,
        parent: true,
        subtasks: {
          where: { userId },
          orderBy: { sortOrder: "asc" },
        },
        timeEntries: {
          where: { userId },
          orderBy: { startAt: "desc" },
        },
        schedules: {
          where: { userId },
        },
      },
    });

    if (!task) {
      throw new NotFoundException("Task not found");
    }

    return task;
  }

  async update(userId: string, id: string, dto: UpdateTaskDto) {
    return this.prisma.$transaction(async (tx) => {
      await this.acquireOrderLock(tx, userId);

      const existing = await tx.task.findFirst({ where: { id, userId } });
      if (!existing) {
        throw new NotFoundException("Task not found");
      }

      const goalIdInput =
        dto.goalId !== undefined ? dto.goalId : existing.goalId;
      const milestoneIdInput =
        dto.milestoneId !== undefined ? dto.milestoneId : existing.milestoneId;
      const parentIdInput =
        dto.parentId !== undefined ? dto.parentId : existing.parentId;

      const effectiveGoalId = await this.validateRelations(
        userId,
        goalIdInput,
        milestoneIdInput,
        parentIdInput,
        id,
      );

      const statusChanged =
        dto.status !== undefined && dto.status !== existing.status;
      const targetStatus = dto.status ?? existing.status;
      const oldParentId = existing.parentId;
      const targetParentId = parentIdInput ?? null;
      const scopeChanged =
        oldParentId !== targetParentId ||
        (targetParentId === null && existing.status !== targetStatus);

      let nextSortOrder = dto.sortOrder;
      if (nextSortOrder === undefined && scopeChanged) {
        const result = await tx.task.aggregate({
          where: {
            userId,
            ...(targetParentId
              ? { parentId: targetParentId }
              : { status: targetStatus, parentId: null }),
          },
          _max: { sortOrder: true },
        });
        nextSortOrder = (result._max.sortOrder ?? -1) + 1;
      }

      await tx.task.update({
        where: { id, userId },
        data: {
          ...(dto.title !== undefined && { title: dto.title }),
          ...(dto.description !== undefined && { description: dto.description }),
          ...(dto.priority !== undefined && { priority: dto.priority }),
          ...(dto.dueDate !== undefined && {
            dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          }),
          ...(dto.estimatedMinutes !== undefined && {
            estimatedMinutes: dto.estimatedMinutes,
          }),
          goalId: effectiveGoalId,
          ...(dto.milestoneId !== undefined && { milestoneId: dto.milestoneId }),
          ...(dto.parentId !== undefined && { parentId: dto.parentId }),
          ...(nextSortOrder !== undefined && { sortOrder: nextSortOrder }),
          ...(dto.status !== undefined && { status: dto.status }),
          ...(statusChanged && {
            completedAt: dto.status === TaskStatus.DONE ? new Date() : null,
          }),
        },
      });

      await acquireCompletionCreditLock(tx, userId);
      await reconcileTaskCompletionCredit(tx, userId, id);

      if (scopeChanged) {
        await this.normalizeOrder(tx, userId, existing.status, oldParentId);
        await this.normalizeOrder(tx, userId, targetStatus, targetParentId);
      } else if (dto.sortOrder !== undefined) {
        await this.normalizeOrder(tx, userId, targetStatus, targetParentId);
      }

      return tx.task.findFirstOrThrow({
        where: { id, userId },
        include: {
          ...TASK_SUMMARY_INCLUDE,
          subtasks: {
            where: { userId },
            orderBy: { sortOrder: "asc" },
            include: TASK_SUMMARY_INCLUDE,
          },
        },
      });
    }, ORDER_TRANSACTION_OPTIONS);
  }

  async remove(userId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.acquireOrderLock(tx, userId);

      const task = await tx.task.findFirst({
        where: { id, userId },
        select: { id: true, status: true, parentId: true },
      });
      if (!task) {
        throw new NotFoundException("Task not found");
      }

      await acquireCompletionCreditLock(tx, userId);
      await deleteTaskCompletionCredit(tx, userId, id);
      await tx.task.delete({ where: { id, userId } });
      await this.normalizeOrder(tx, userId, task.status, task.parentId);

      return {
        message: "Task deleted successfully",
        id,
      };
    }, ORDER_TRANSACTION_OPTIONS);
  }

  async reorder(userId: string, dto: ReorderTasksDto) {
    return this.prisma.$transaction(async (tx) => {
      await this.acquireOrderLock(tx, userId);
      const [tasks, totalCount] = await Promise.all([
        tx.task.findMany({
          where: {
            userId,
            id: { in: dto.taskIds },
            status: dto.status,
            parentId: null,
          },
          select: { id: true },
        }),
        tx.task.count({
          where: {
            userId,
            status: dto.status,
            parentId: null,
          },
        }),
      ]);

      if (
        tasks.length !== dto.taskIds.length ||
        tasks.length !== totalCount ||
        new Set(dto.taskIds).size !== dto.taskIds.length
      ) {
        throw new BadRequestException(
          "taskIds must contain every top-level task in this status exactly once",
        );
      }

      await Promise.all(
        dto.taskIds.map((id, index) =>
          tx.task.update({
            where: { id, userId },
            data: { sortOrder: index },
          }),
        ),
      );

      return tx.task.findMany({
        where: {
          userId,
          status: dto.status,
          parentId: null,
        },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          ...TASK_SUMMARY_INCLUDE,
          subtasks: {
            where: { userId },
            orderBy: { sortOrder: "asc" },
            include: TASK_SUMMARY_INCLUDE,
          },
        },
      });
    }, ORDER_TRANSACTION_OPTIONS);
  }
}
