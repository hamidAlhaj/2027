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
import { RecurringTasksService } from "./recurring-tasks.service";
import { CreateRecurringTaskDto } from "./dto/create-recurring-task.dto";
import { UpdateRecurringTaskDto } from "./dto/update-recurring-task.dto";

@Controller("recurring-tasks")
export class RecurringTasksController {
  constructor(private readonly recurringTasksService: RecurringTasksService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRecurringTaskDto,
  ) {
    return this.recurringTasksService.create(user.id, dto);
  }

  @Get()
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.recurringTasksService.findAll(user.id);
  }

  @Get(":id")
  findOne(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.recurringTasksService.findOne(user.id, id);
  }

  @Post(":id/generate")
  generate(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Query("from") from: string,
    @Query("to") to: string,
  ) {
    return this.recurringTasksService.generate(user.id, id, from, to);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateRecurringTaskDto,
  ) {
    return this.recurringTasksService.update(user.id, id, dto);
  }

  @Delete(":id")
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.recurringTasksService.remove(user.id, id);
  }
}
