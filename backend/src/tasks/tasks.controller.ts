import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";

import {
  CurrentUser,
  type AuthenticatedUser,
} from "../auth/auth.types";
import { TasksService } from "./tasks.service";
import { CreateTaskDto } from "./dto/create-task.dto";
import { UpdateTaskDto } from "./dto/update-task.dto";
import { ReorderTasksDto } from "./dto/reorder-tasks.dto";
import { TaskStatus } from "@prisma/client";

@Controller("tasks")
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTaskDto,
  ) {
    return this.tasksService.create(user.id, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query("status") status?: TaskStatus,
    @Query("completed") completed?: string,
    @Query("goalId") goalId?: string,
    @Query("milestoneId") milestoneId?: string,
    @Query("period") period?: "daily" | "weekly" | "monthly",
    @Query("date") date?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("tzOffsetMinutes") tzOffsetMinutes?: string,
  ) {
    return this.tasksService.findAll(user.id, {
      status,
      completed,
      goalId,
      milestoneId,
      period,
      date,
      from,
      to,
      tzOffsetMinutes,
    });
  }

  @Patch("reorder")
  reorder(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReorderTasksDto,
  ) {
    return this.tasksService.reorder(user.id, dto);
  }

  @Get(":id")
  findOne(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.tasksService.findOne(user.id, id);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasksService.update(user.id, id, dto);
  }

  @Delete(":id")
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.tasksService.remove(user.id, id);
  }
}
