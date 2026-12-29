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

const TASK_ORDER_BY = [
  { sortOrder: "asc" as const },
  { createdAt: "desc" as const },
  { id: "asc" as const },
];

const TASK_DETAIL_INCLUDE = {
  ...TASK_SUMMARY_INCLUDE,
  subtasks: {
    orderBy: TASK_ORDER_BY,
    include: TASK_SUMMARY_INCLUDE,
  },
} as const;

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  private orderScopeWhere(
    parentId: string | null,
    status: TaskStatus,
  ): Prisma.TaskWhereInput {
    return parentId ? { parentId } : { status, parentId: null };
  }

  private async acquireOrderLock(tx: Prisma.TransactionClient) {
    // Serialize task ordering writes so concurrent creates/moves cannot
    // compute the same sortOrder and corrupt a column's order.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(20270001)`;
  }

  private async validateRelations(
    client: Prisma.TransactionClient,
    goalId?: string | null,
    milestoneId?: string | null,
    parentId?: string | null,
    currentTaskId?: string,
  ): Promise<string | null> {
    let effectiveGoalId = goalId ?? null;

    if (goalId) {
      const goal = await client.goal.findUnique({
        where: { id: goalId },
        select: { id: true },
      });

      if (!goal) {
        throw new NotFoundException("Goal not found");
      }
    }

    if (milestoneId) {
      const milestone = await client.milestone.findUnique({
        where: { id: milestoneId },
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
        await client.task.findUnique({
          where: { id: parentId },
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

          parent = await client.task.findUnique({
            where: { id: parent.parentId },
            select: { id: true, parentId: true },
          });
        }
      }
    }

    return effectiveGoalId;
  }

  private async normalizeOrder(
    tx: Prisma.TransactionClient,
    parentId: string | null,
    status: TaskStatus,
  ) {
    const tasks = await tx.task.findMany({
      where: this.orderScopeWhere(parentId, status),
      orderBy: TASK_ORDER_BY,
      select: { id: true },
    });

    await Promise.all(
      tasks.map((task, index) =>
        tx.task.update({
          where: { id: task.id },
          data: { sortOrder: index },
        }),
      ),
    );
  }

  async create(dto: CreateTaskDto) {
    const status = dto.status ?? TaskStatus.TODO;

    return this.prisma.$transaction(async (tx) => {
      await this.acquireOrderLock(tx);

      const effectiveGoalId = await this.validateRelations(
        tx,
        dto.goalId,
        dto.milestoneId,
        dto.parentId,
      );

      let sortOrder = dto.sortOrder;

      if (sortOrder === undefined) {
        const result = await tx.task.aggregate({
          where: this.orderScopeWhere(dto.parentId ?? null, status),
          _max: { sortOrder: true },
        });

        sortOrder = (result._max.sortOrder ?? -1) + 1;
      }

      const created = await tx.task.create({
        data: {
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
        await this.normalizeOrder(tx, dto.parentId ?? null, status);
        return tx.task.findUniqueOrThrow({
          where: { id: created.id },
          include: {
            ...TASK_SUMMARY_INCLUDE,
            subtasks: true,
          },
        });
      }

      return created;
    });
  }

  async findAll(filters: {
    status?: TaskStatus;
    goalId?: string;
    milestoneId?: string;
  }) {
    return this.prisma.task.findMany({
      where: {
        ...(filters.status && { status: filters.status }),
        ...(filters.goalId && { goalId: filters.goalId }),
        ...(filters.milestoneId && {
          milestoneId: filters.milestoneId,
        }),
        parentId: null,
      },
      orderBy: TASK_ORDER_BY,
      include: TASK_DETAIL_INCLUDE,
    });
  }

  async findOne(id: string) {
    const task = await this.prisma.task.findUnique({
      where: { id },
      include: {
        goal: true,
        milestone: true,
        parent: true,
        subtasks: {
          orderBy: TASK_ORDER_BY,
        },
        timeEntries: {
          orderBy: { startAt: "desc" },
        },
        schedules: true,
      },
    });

    if (!task) {
      throw new NotFoundException("Task not found");
    }

    return task;
  }

  async update(id: string, dto: UpdateTaskDto) {
    return this.prisma.$transaction(async (tx) => {
      await this.acquireOrderLock(tx);

      const existing = await tx.task.findUnique({
        where: { id },
      });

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
        tx,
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
          where: this.orderScopeWhere(targetParentId, targetStatus),
          _max: { sortOrder: true },
        });

        nextSortOrder = (result._max.sortOrder ?? -1) + 1;
      }

      await tx.task.update({
        where: { id },
        data: {
          ...(dto.title !== undefined && { title: dto.title }),
          ...(dto.description !== undefined && {
            description: dto.description,
          }),
          ...(dto.priority !== undefined && {
            priority: dto.priority,
          }),
          ...(dto.dueDate !== undefined && {
            dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
          }),
          ...(dto.estimatedMinutes !== undefined && {
            estimatedMinutes: dto.estimatedMinutes,
          }),
          goalId: effectiveGoalId,
          ...(dto.milestoneId !== undefined && {
            milestoneId: dto.milestoneId,
          }),
          ...(dto.parentId !== undefined && {
            parentId: dto.parentId,
          }),
          ...(nextSortOrder !== undefined && {
            sortOrder: nextSortOrder,
          }),
          ...(dto.status !== undefined && {
            status: dto.status,
          }),
          ...(statusChanged && {
            completedAt: dto.status === TaskStatus.DONE ? new Date() : null,
          }),
        },
      });

      if (scopeChanged) {
        await this.normalizeOrder(tx, oldParentId, existing.status);
        await this.normalizeOrder(tx, targetParentId, targetStatus);
      } else if (dto.sortOrder !== undefined) {
        await this.normalizeOrder(tx, targetParentId, targetStatus);
      }

      return tx.task.findUniqueOrThrow({
        where: { id },
        include: TASK_DETAIL_INCLUDE,
      });
    });
  }

  async remove(id: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.acquireOrderLock(tx);

      const task = await tx.task.findUnique({
        where: { id },
        select: { id: true, status: true, parentId: true },
      });

      if (!task) {
        throw new NotFoundException("Task not found");
      }

      await tx.task.delete({
        where: { id },
      });

      await this.normalizeOrder(tx, task.parentId, task.status);

      return {
        message: "Task deleted successfully",
        id,
      };
    });
  }

  async reorder(dto: ReorderTasksDto) {
    return this.prisma.$transaction(async (tx) => {
      await this.acquireOrderLock(tx);

      const [tasks, totalCount] = await Promise.all([
        tx.task.findMany({
          where: {
            id: { in: dto.taskIds },
            status: dto.status,
            parentId: null,
          },
          select: { id: true },
        }),
        tx.task.count({
          where: {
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
            where: { id },
            data: { sortOrder: index },
          }),
        ),
      );

      return tx.task.findMany({
        where: {
          status: dto.status,
          parentId: null,
        },
        orderBy: TASK_ORDER_BY,
        include: TASK_DETAIL_INCLUDE,
      });
    });
  }
}
