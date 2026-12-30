import { Controller, Get } from "@nestjs/common";
import { Public } from "./auth/auth.types";
import { PrismaService } from "./prisma/prisma.service";

@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;

    return {
      status: "ok",
      database: this.prisma.isUsingInMemory() ? "in-memory" : "connected",
      project: "2027 Map",
    };
  }
}
