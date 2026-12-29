
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";

import { PrismaModule } from "./prisma/prisma.module";
import { HealthController } from "./health.controller";
import { GoalsModule } from "./goals/goals.module";
import { MilestonesModule } from "./milestones/milestones.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    GoalsModule,
    MilestonesModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
