import { BadRequestException } from "@nestjs/common";

import { PrismaService } from "../src/prisma/prisma.service";
import { TimeEntriesService } from "../src/time-entries/time-entries.service";
import {
  createTestPrisma,
  createTestUser,
  resetTestDatabase,
} from "./test-utils";

describe("TimeEntriesService (integration)", () => {
  let prisma: PrismaService;
  let service: TimeEntriesService;
  let userId: string;

  beforeAll(() => {
    prisma = createTestPrisma();
    service = new TimeEntriesService(prisma);
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
    const user = await createTestUser(prisma);
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("allows only one active timer under concurrent start requests", async () => {
    const startAt = new Date().toISOString();

    const results = await Promise.allSettled([
      service.create(userId, { startAt }),
      service.create(userId, { startAt }),
    ]);

    const fulfilled = results.filter(
      (result) => result.status === "fulfilled",
    );
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(BadRequestException);

    const activeCount = await prisma.timeEntry.count({
      where: { endAt: null },
    });
    expect(activeCount).toBe(1);
  });

  it("persists positive duration when stopping a timer", async () => {
    const start = new Date(Date.now() - 10 * 60 * 1000);
    const active = await service.create(userId, {
      startAt: start.toISOString(),
    });
    const endAt = new Date();

    const stopped = await service.update(userId, active.id, {
      endAt: endAt.toISOString(),
    });

    expect(stopped.endAt).not.toBeNull();
    expect(stopped.durationMinutes).toBeGreaterThanOrEqual(10);
  });

  it("rounds sub-minute completed entries to at least one minute", async () => {
    const start = new Date("2027-01-10T10:00:00.000Z");

    const entry = await service.create(userId, {
      startAt: start.toISOString(),
      endAt: new Date(start.getTime() + 30_000).toISOString(),
    });

    expect(entry.durationMinutes).toBe(1);
  });

  it("rejects endAt equal to or before startAt", async () => {
    const start = new Date("2027-01-10T10:00:00.000Z");

    await expect(
      service.create(userId, {
        startAt: start.toISOString(),
        endAt: start.toISOString(),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.create(userId, {
        startAt: start.toISOString(),
        endAt: new Date(start.getTime() - 60_000).toISOString(),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("rejects reactivating a second entry while one timer is active", async () => {
    const first = await service.create(userId, {
      startAt: "2027-01-10T10:00:00.000Z",
      endAt: "2027-01-10T11:00:00.000Z",
    });
    const second = await service.create(userId, {
      startAt: "2027-01-11T10:00:00.000Z",
      endAt: "2027-01-11T11:00:00.000Z",
    });

    await service.update(userId, first.id, { endAt: null });

    await expect(
      service.update(userId, second.id, { endAt: null }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const activeCount = await prisma.timeEntry.count({
      where: { endAt: null },
    });
    expect(activeCount).toBe(1);
  });

  it("enforces the single active timer per user, not globally", async () => {
    const otherUser = await createTestUser(prisma, "other@test.local");
    const startAt = new Date().toISOString();

    await service.create(userId, { startAt });
    await service.create(otherUser.id, { startAt });

    await expect(
      service.create(userId, { startAt }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create(otherUser.id, { startAt }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const activeCount = await prisma.timeEntry.count({
      where: { endAt: null },
    });
    expect(activeCount).toBe(2);
  });
});
