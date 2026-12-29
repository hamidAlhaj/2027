import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";

import { AuthModule } from "./auth/auth.module";
import { PrismaModule } from "./prisma/prisma.module";
import { HealthController } from "./health.controller";
import { GoalsModule } from "./goals/goals.module";
import { MilestonesModule } from "./milestones/milestones.module";
import { TasksModule } from "./tasks/tasks.module";
import { TimeEntriesModule } from "./time-entries/time-entries.module";
import { SchedulesModule } from "./schedules/schedules.module";
import { CalendarModule } from "./calendar/calendar.module";
import { DashboardModule } from "./dashboard/dashboard.module";
import { SettingsModule } from "./settings/settings.module";
import { RecurringTasksModule } from "./recurring-tasks/recurring-tasks.module";
import { BackupModule } from "./backup/backup.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    AuthModule,
    PrismaModule,
    GoalsModule,
    MilestonesModule,
    TasksModule,
    TimeEntriesModule,
    SchedulesModule,
    CalendarModule,
    DashboardModule,
    SettingsModule,
    RecurringTasksModule,
    BackupModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
