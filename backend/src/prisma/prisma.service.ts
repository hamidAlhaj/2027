import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    if (!process.env.DATABASE_URL?.trim()) {
      this.logger.warn(
        "DATABASE_URL is not configured. Starting HTTP server without an active PostgreSQL connection; database-backed API endpoints will return errors until PostgreSQL is configured.",
      );
      return;
    }

    try {
      await this.$connect();
    } catch (error) {
      this.logger.warn(
        `Initial PostgreSQL connection failed: ${error instanceof Error ? error.message : String(error)}. Starting HTTP server; database-backed API endpoints will fail until PostgreSQL is reachable.`,
      );
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
