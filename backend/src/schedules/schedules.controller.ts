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

import { SchedulesService } from "./schedules.service";
import { CreateScheduleDto } from "./dto/create-schedule.dto";
import { UpdateScheduleDto } from "./dto/update-schedule.dto";

@Controller("schedules")
export class SchedulesController {
  constructor(private readonly schedulesService: SchedulesService) {}

  @Post()
  create(@Body() dto: CreateScheduleDto) {
    return this.schedulesService.create(dto);
  }

  @Get()
  findAll(
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("taskId") taskId?: string,
  ) {
    return this.schedulesService.findAll({ from, to, taskId });
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.schedulesService.findOne(id);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateScheduleDto) {
    return this.schedulesService.update(id, dto);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.schedulesService.remove(id);
  }
}
