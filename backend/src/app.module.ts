import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";

import { PrismaModule } from "./prisma/prisma.module";
import { HealthController } from "./health.controller";
import { GoalsModule } from "./goals/goals.module";
import { MilestonesModule } from "./milestones/milestones.module";
import { TasksModule } from "./tasks/tasks.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    GoalsModule,
    MilestonesModule,
    TasksModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
