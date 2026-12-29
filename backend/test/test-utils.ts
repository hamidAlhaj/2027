import path from "node:path";
import dotenv from "dotenv";

import { PrismaService } from "../src/prisma/prisma.service";

dotenv.config({ path: path.resolve(__dirname, "../.env"), quiet: true });

export function getTestDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured for backend tests");
  }

  const url = new URL(databaseUrl);
  const databaseName = url.pathname.replace(/^\//, "");

  url.pathname = `/${databaseName.endsWith("_test") ? databaseName : `${databaseName}_test`}`;

  const testUrl = url.toString();
  const testDatabaseName = new URL(testUrl).pathname.replace(/^\//, "");

  if (!testDatabaseName.endsWith("_test")) {
    throw new Error("Refusing to run tests against a non-test database");
  }

  return testUrl;
}

export function createTestPrisma(): PrismaService {
  return new PrismaService({
    datasources: { db: { url: getTestDatabaseUrl() } },
  });
}

export async function resetTestDatabase(prisma: PrismaService) {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "User", "RefreshToken", "Goal", "Milestone", "RecurringTask", "Task", "TimeEntry", "Schedule", "Setting" RESTART IDENTITY CASCADE',
  );
}

export async function createTestUser(
  prisma: PrismaService,
  email = "owner@test.local",
) {
  return prisma.user.create({
    data: {
      email,
      passwordHash: "!disabled",
      setting: {
        create: {
          theme: "light",
          year: 2027,
        },
      },
    },
  });
}
