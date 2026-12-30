import { Controller, Get, ServiceUnavailableException } from "@nestjs/common";
import { Public } from "./auth/auth.types";
import { PrismaService } from "./prisma/prisma.service";

@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async check() {
    if (!process.env.DATABASE_URL?.trim()) {
      throw new ServiceUnavailableException({
        status: "error",
        database: "disconnected",
        reason: "DATABASE_URL is not configured",
        project: "2027 Map",
      });
    }

    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({
        status: "error",
        database: "disconnected",
        project: "2027 Map",
      });
    }

    return {
      status: "ok",
      database: "connected",
      project: "2027 Map",
    };
  }
}
