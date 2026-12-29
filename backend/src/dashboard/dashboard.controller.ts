import { Controller, Get, Query } from "@nestjs/common";
import { CurrentUser, type AuthenticatedUser } from "../auth/auth.types";
import { DashboardService } from "./dashboard.service";

@Controller("dashboard")
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get()
  getSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Query("tzOffsetMinutes") tzOffsetMinutes?: string,
  ) {
    return this.dashboardService.getSummary(user.id, tzOffsetMinutes);
  }
}
