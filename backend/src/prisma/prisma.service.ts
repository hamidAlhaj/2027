import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@prisma/client";
import { InMemoryPrismaClient } from "./in-memory-prisma";

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PrismaService.name);
  private usingInMemory = false;
  private memoryClient: InMemoryPrismaClient | null = null;

  constructor() {
    super({
      datasources: {
        db: {
          url:
            process.env.DATABASE_URL?.trim() ||
            "postgresql://postgres:postgres@localhost:5432/planner_2027",
        },
      },
    });

    if (!process.env.DATABASE_URL?.trim()) {
      this.enableInMemory("DATABASE_URL is not configured");
    }

    return new Proxy(this, {
      get(target, prop, receiver) {
        if (
          target.usingInMemory &&
          target.memoryClient &&
          prop in target.memoryClient &&
          prop !== "onModuleInit" &&
          prop !== "onModuleDestroy"
        ) {
          const val = (target.memoryClient as any)[prop];
          return typeof val === "function" ? val.bind(target.memoryClient) : val;
        }
        return Reflect.get(target, prop, receiver);
      },
    });
  }

  private enableInMemory(reason: string) {
    if (!this.memoryClient) {
      this.memoryClient = new InMemoryPrismaClient();
    }
    this.usingInMemory = true;
    this.logger.warn(
      `[AI Studio] ${reason} — running with in-memory database fallback. Data resets on restart.`,
    );
  }

  isUsingInMemory(): boolean {
    return this.usingInMemory;
  }

  async onModuleInit() {
    if (this.usingInMemory) {
      return;
    }

    try {
      await this.$connect();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.enableInMemory(`PostgreSQL unavailable (${message.split("\n")[0]})`);
    }
  }

  async onModuleDestroy() {
    if (this.usingInMemory) {
      return;
    }

    try {
      await this.$disconnect();
    } catch {
      // Ignore disconnect errors during shutdown.
    }
  }
}

