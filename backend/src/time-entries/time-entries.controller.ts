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

import { TimeEntriesService } from "./time-entries.service";
import { CreateTimeEntryDto } from "./dto/create-time-entry.dto";
import { UpdateTimeEntryDto } from "./dto/update-time-entry.dto";

@Controller("time-entries")
export class TimeEntriesController {
  constructor(private readonly timeEntriesService: TimeEntriesService) {}

  @Post()
  create(@Body() dto: CreateTimeEntryDto) {
    return this.timeEntriesService.create(dto);
  }

  @Get()
  findAll(
    @Query("taskId") taskId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("active") active?: string,
  ) {
    return this.timeEntriesService.findAll({ taskId, from, to, active });
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.timeEntriesService.findOne(id);
  }

  @Patch(":id")
  update(@Param("id") id: string, @Body() dto: UpdateTimeEntryDto) {
    return this.timeEntriesService.update(id, dto);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.timeEntriesService.remove(id);
  }
}
