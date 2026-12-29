import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { CreateTaskDto } from "./dto/create-task.dto";
import { UpdateTaskDto } from "./dto/update-task.dto";
import { ReorderTasksDto } from "./dto/reorder-tasks.dto";
import { TaskStatus } from "@prisma/client";

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  private async validateRelations(
    goalId?: string | null,
    milestoneId?: string | null,
    parentId?: string | null,
    currentTaskId?: string,
  ) {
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

      if (goalId && milestone.goalId !== goalId) {
        throw new BadRequestException(
          "Milestone does not belong to the specified goal",
        );
      }
    }

    if (parentId) {
      if (parentId === currentTaskId) {
        throw new BadRequestException("A task cannot be its own parent");
      }

      const parent = await this.prisma.task.findUnique({
        where: { id: parentId },
        select: { id: true },
      });

      if (!parent) {
        throw new NotFoundException("Parent task not found");
      }
    }
  }

  async create(dto: CreateTaskDto) {
    await this.validateRelations(dto.goalId, dto.milestoneId, dto.parentId);

    let sortOrder = dto.sortOrder;

    if (sortOrder === undefined) {
      const result = await this.prisma.task.aggregate({
        where: { status: dto.status ?? TaskStatus.TODO },
        _max: { sortOrder: true },
      });

      sortOrder = (result._max.sortOrder ?? -1) + 1;
    }

    return this.prisma.task.create({
      data: {
        title: dto.title,
        description: dto.description,
        status: dto.status ?? TaskStatus.TODO,
        priority: dto.priority,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
        estimatedMinutes: dto.estimatedMinutes,
        goalId: dto.goalId,
        milestoneId: dto.milestoneId,
        parentId: dto.parentId,
        sortOrder,
      },
      include: {
        subtasks: true,
        _count: {
          select: {
            subtasks: true,
            timeEntries: true,
          },
        },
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
        subtasks: {
          orderBy: { sortOrder: "asc" },
        },
        _count: {
          select: {
            subtasks: true,
            timeEntries: true,
          },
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

    const goalId = dto.goalId !== undefined ? dto.goalId : existing.goalId;

    const milestoneId =
      dto.milestoneId !== undefined ? dto.milestoneId : existing.milestoneId;

    const parentId =
      dto.parentId !== undefined ? dto.parentId : existing.parentId;

    await this.validateRelations(goalId, milestoneId, parentId, id);

    const statusChanged =
      dto.status !== undefined && dto.status !== existing.status;

    return this.prisma.task.update({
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
        ...(dto.goalId !== undefined && { goalId: dto.goalId }),
        ...(dto.milestoneId !== undefined && {
          milestoneId: dto.milestoneId,
        }),
        ...(dto.parentId !== undefined && {
          parentId: dto.parentId,
        }),
        ...(dto.sortOrder !== undefined && {
          sortOrder: dto.sortOrder,
        }),
        ...(dto.status !== undefined && {
          status: dto.status,
        }),
        ...(statusChanged && {
          completedAt: dto.status === TaskStatus.DONE ? new Date() : null,
        }),
      },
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
    const [tasks, totalCount] = await Promise.all([
      this.prisma.task.findMany({
        where: {
          id: { in: dto.taskIds },
          status: dto.status,
          parentId: null,
        },
        select: { id: true },
      }),
      this.prisma.task.count({
        where: {
          status: dto.status,
          parentId: null,
        },
      }),
    ]);

    if (tasks.length !== dto.taskIds.length || tasks.length !== totalCount) {
      throw new BadRequestException(
        "taskIds must contain every top-level task in this status exactly once",
      );
    }

    await this.prisma.$transaction(
      dto.taskIds.map((id, index) =>
        this.prisma.task.update({
          where: { id },
          data: { sortOrder: index },
        }),
      ),
    );

    return this.prisma.task.findMany({
      where: {
        status: dto.status,
        parentId: null,
      },
      orderBy: { sortOrder: "asc" },
    });
  }
}
