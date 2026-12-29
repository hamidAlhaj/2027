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

  private async validateRelations(
    goalId?: string | null,
    milestoneId?: string | null,
    parentId?: string | null,
    currentTaskId?: string,
  ): Promise<string | null> {
    let effectiveGoalId = goalId ?? null;

    if (goalId) {
      const goal = await this.prisma.goal.findUnique({
        where: { id: goalId },
        select: { id: true },
      });

      if (!goal) {
        throw new NotFoundException("Goal not found");
      }
    }

    if (milestoneId) {
      const milestone = await this.prisma.milestone.findUnique({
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
        await this.prisma.task.findUnique({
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

          parent = await this.prisma.task.findUnique({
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
    status: TaskStatus,
    parentId: string | null,
  ) {
    const tasks = await tx.task.findMany({
      where: { status, parentId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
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
    const effectiveGoalId = await this.validateRelations(
      dto.goalId,
      dto.milestoneId,
      dto.parentId,
    );

    const status = dto.status ?? TaskStatus.TODO;

    let sortOrder = dto.sortOrder;

    if (sortOrder === undefined) {
      const result = await this.prisma.task.aggregate({
        where: dto.parentId
          ? { parentId: dto.parentId }
          : { status, parentId: null },
        _max: { sortOrder: true },
      });

      sortOrder = (result._max.sortOrder ?? -1) + 1;
    }

    return this.prisma.task.create({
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
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      include: {
        ...TASK_SUMMARY_INCLUDE,
        subtasks: {
          orderBy: { sortOrder: "asc" },
          include: TASK_SUMMARY_INCLUDE,
        },
      },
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
          orderBy: { sortOrder: "asc" },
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
    const existing = await this.prisma.task.findUnique({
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
      goalIdInput,
      milestoneIdInput,
      parentIdInput,
      id,
    );

    const statusChanged =
      dto.status !== undefined && dto.status !== existing.status;
    const targetStatus = dto.status ?? existing.status;
    const isTopLevel = existing.parentId === null;

    return this.prisma.$transaction(async (tx) => {
      let nextSortOrder = dto.sortOrder;

      if (statusChanged && isTopLevel && nextSortOrder === undefined) {
        const result = await tx.task.aggregate({
          where: { status: targetStatus, parentId: null },
          _max: { sortOrder: true },
        });

        nextSortOrder = (result._max.sortOrder ?? -1) + 1;
      }

      const updated = await tx.task.update({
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
        include: {
          ...TASK_SUMMARY_INCLUDE,
          subtasks: {
            orderBy: { sortOrder: "asc" },
            include: TASK_SUMMARY_INCLUDE,
          },
        },
      });

      if (isTopLevel) {
        if (statusChanged) {
          await this.normalizeOrder(tx, existing.status, null);
          await this.normalizeOrder(tx, targetStatus, null);
        } else if (dto.sortOrder !== undefined) {
          await this.normalizeOrder(tx, targetStatus, null);
        }
      } else if (dto.sortOrder !== undefined) {
        await this.normalizeOrder(tx, targetStatus, existing.parentId);
      }

      return updated;
    });
  }

  async remove(id: string) {
    const task = await this.prisma.task.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!task) {
      throw new NotFoundException("Task not found");
    }

    await this.prisma.task.delete({
      where: { id },
    });

    return {
      message: "Task deleted successfully",
      id,
    };
  }

  async reorder(dto: ReorderTasksDto) {
    return this.prisma.$transaction(async (tx) => {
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
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
        include: {
          ...TASK_SUMMARY_INCLUDE,
          subtasks: {
            orderBy: { sortOrder: "asc" },
            include: TASK_SUMMARY_INCLUDE,
          },
        },
      });
    });
  }
}
