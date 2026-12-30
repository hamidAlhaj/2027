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

      if (dto.sortOrder !== undefined) {
        await this.normalizeOrder(tx, userId, status, dto.parentId ?? null);
        return tx.task.findFirstOrThrow({
          where: { id: created.id, userId },
          include: { ...TASK_SUMMARY_INCLUDE, subtasks: true },
        });
      }

      return created;
    });
  }

  async findAll(
    userId: string,
    filters: {
      status?: TaskStatus;
      goalId?: string;
      milestoneId?: string;
    },
  ) {
    return this.prisma.task.findMany({
      where: {
        userId,
        ...(filters.status && { status: filters.status }),
        ...(filters.goalId && { goalId: filters.goalId }),
        ...(filters.milestoneId && {
          milestoneId: filters.milestoneId,
        }),
        parentId: null,
      },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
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
    });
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

      await tx.task.delete({ where: { id, userId } });
      await this.normalizeOrder(tx, userId, task.status, task.parentId);

      return {
        message: "Task deleted successfully",
        id,
      };
    });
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
    });
  }
}
