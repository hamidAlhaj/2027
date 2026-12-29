import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from "@nestjs/common";

import {
  CurrentUser,
  type AuthenticatedUser,
} from "../auth/auth.types";
import { MilestonesService } from "./milestones.service";
import { CreateMilestoneDto } from "./dto/create-milestone.dto";
import { UpdateMilestoneDto } from "./dto/update-milestone.dto";
import { ReorderMilestonesDto } from "./dto/reorder-milestones.dto";

@Controller()
export class MilestonesController {
  constructor(private readonly milestonesService: MilestonesService) {}

  @Post("goals/:goalId/milestones")
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param("goalId") goalId: string,
    @Body() dto: CreateMilestoneDto,
  ) {
    return this.milestonesService.create(user.id, goalId, dto);
  }

  @Get("goals/:goalId/milestones")
  findAllByGoal(
    @CurrentUser() user: AuthenticatedUser,
    @Param("goalId") goalId: string,
  ) {
    return this.milestonesService.findAllByGoal(user.id, goalId);
  }

  @Patch("goals/:goalId/milestones/reorder")
  reorder(
    @CurrentUser() user: AuthenticatedUser,
    @Param("goalId") goalId: string,
    @Body() dto: ReorderMilestonesDto,
  ) {
    return this.milestonesService.reorder(user.id, goalId, dto);
  }

  @Get("milestones/:id")
  findOne(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.milestonesService.findOne(user.id, id);
  }

  @Patch("milestones/:id")
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateMilestoneDto,
  ) {
    return this.milestonesService.update(user.id, id, dto);
  }

  @Delete("milestones/:id")
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.milestonesService.remove(user.id, id);
  }
}
