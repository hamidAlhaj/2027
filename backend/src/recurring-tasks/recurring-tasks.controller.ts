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

import { RecurringTasksService } from "./recurring-tasks.service";
import { CreateRecurringTaskDto } from "./dto/create-recurring-task.dto";
import { UpdateRecurringTaskDto } from "./dto/update-recurring-task.dto";

@Controller("recurring-tasks")
export class RecurringTasksController {
  constructor(private readonly recurringTasksService: RecurringTasksService) {}

  @Post()
  create(@Body() dto: CreateRecurringTaskDto) {
    return this.recurringTasksService.create(dto);
  }

  @Get()
  findAll() {
    return this.recurringTasksService.findAll();
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.recurringTasksService.findOne(id);
  }

  @Post(":id/generate")
  generate(
    @Param("id") id: string,
    @Query("from") from: string,
    @Query("to") to: string,
  ) {
    return this.recurringTasksService.generate(id, from, to);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateRecurringTaskDto) {
    return this.recurringTasksService.update(id, dto);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.recurringTasksService.remove(id);
  }
}
