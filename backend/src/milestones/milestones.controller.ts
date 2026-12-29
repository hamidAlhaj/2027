import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from "@nestjs/common";

import { MilestonesService } from "./milestones.service";
import { CreateMilestoneDto } from "./dto/create-milestone.dto";
import { UpdateMilestoneDto } from "./dto/update-milestone.dto";
import { ReorderMilestonesDto } from "./dto/reorder-milestones.dto";

@Controller()
export class MilestonesController {
  constructor(private readonly milestonesService: MilestonesService) {}

  @Post("goals/:goalId/milestones")
  create(@Param("goalId") goalId: string, @Body() dto: CreateMilestoneDto) {
    return this.milestonesService.create(goalId, dto);
  }

  @Get("goals/:goalId/milestones")
  findAllByGoal(@Param("goalId") goalId: string) {
    return this.milestonesService.findAllByGoal(goalId);
  }

  @Patch("goals/:goalId/milestones/reorder")
  reorder(@Param("goalId") goalId: string, @Body() dto: ReorderMilestonesDto) {
    return this.milestonesService.reorder(goalId, dto);
  }

  @Get("milestones/:id")
  findOne(@Param("id") id: string) {
    return this.milestonesService.findOne(id);
  }

  @Patch("milestones/:id")
  update(@Param("id") id: string, @Body() dto: UpdateMilestoneDto) {
    return this.milestonesService.update(id, dto);
  }

  @Delete("milestones/:id")
  remove(@Param("id") id: string) {
    return this.milestonesService.remove(id);
  }
}
