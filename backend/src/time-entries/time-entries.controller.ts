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
import { TimeEntriesService } from "./time-entries.service";
import { TimeEntrySource } from "@prisma/client";
import { CreateTimeEntryDto } from "./dto/create-time-entry.dto";
import { UpdateTimeEntryDto } from "./dto/update-time-entry.dto";

@Controller("time-entries")
export class TimeEntriesController {
  constructor(private readonly timeEntriesService: TimeEntriesService) {}

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTimeEntryDto,
  ) {
    return this.timeEntriesService.create(user.id, dto);
  }

  @Get("daily")
  getDaily(
    @CurrentUser() user: AuthenticatedUser,
    @Query("date") date?: string,
    @Query("tzOffsetMinutes") tzOffsetMinutes?: string,
  ) {
    return this.timeEntriesService.getDaily(user.id, date, tzOffsetMinutes);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Query("taskId") taskId?: string,
    @Query("goalId") goalId?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("active") active?: string,
    @Query("source") source?: TimeEntrySource,
  ) {
    return this.timeEntriesService.findAll(user.id, {
      taskId,
      goalId,
      from,
      to,
      active,
      source,
    });
  }

  @Get(":id")
  findOne(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.timeEntriesService.findOne(user.id, id);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateTimeEntryDto,
  ) {
    return this.timeEntriesService.update(user.id, id, dto);
  }

  @Post(":id/pause")
  pause(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.timeEntriesService.pause(user.id, id);
  }

  @Post(":id/resume")
  resume(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.timeEntriesService.resume(user.id, id);
  }

  @Post(":id/stop")
  stop(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.timeEntriesService.stop(user.id, id);
  }

  @Delete(":id")
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.timeEntriesService.remove(user.id, id);
  }
}
