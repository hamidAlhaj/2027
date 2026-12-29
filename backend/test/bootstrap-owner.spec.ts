import path from "node:path";
import dotenv from "dotenv";

import { bootstrapOwner } from "../prisma/bootstrap-owner";
import { hashPassword, verifyPassword } from "../src/auth/password.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { createTestPrisma, resetTestDatabase } from "./test-utils";

dotenv.config({ path: path.resolve(__dirname, "../.env"), quiet: true });

async function createLegacyPlaceholder(prisma: PrismaService) {
  return prisma.user.create({
    data: {
      id: "legacy-owner",
      email: "legacy-owner@bootstrap.invalid",
      passwordHash: "!disabled",
    },
  });
}

describe("Owner bootstrap (integration)", () => {
  let prisma: PrismaService;

  beforeAll(() => {
    prisma = createTestPrisma();
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("reassigns all pre-authentication records to the owner without deleting data", async () => {
    await createLegacyPlaceholder(prisma);
    const legacyId = "legacy-owner";

    const goal = await prisma.goal.create({
      data: { userId: legacyId, title: "Legacy goal" },
    });
    const milestone = await prisma.milestone.create({
      data: { userId: legacyId, title: "Legacy milestone", goalId: goal.id },
    });
    const recurring = await prisma.recurringTask.create({
      data: {
        userId: legacyId,
        title: "Legacy recurring",
        frequency: "DAILY",
        startDate: new Date("2027-01-01T00:00:00.000Z"),
      },
    });
    const task = await prisma.task.create({
      data: {
        userId: legacyId,
        title: "Legacy task",
        goalId: goal.id,
        milestoneId: milestone.id,
        recurringTaskId: recurring.id,
        occurrenceDate: new Date("2027-01-01T00:00:00.000Z"),
      },
    });
    const subtask = await prisma.task.create({
      data: {
        userId: legacyId,
        title: "Legacy subtask",
        parentId: task.id,
      },
    });
    await prisma.timeEntry.create({
      data: {
        userId: legacyId,
        taskId: task.id,
        startAt: new Date("2027-01-01T09:00:00.000Z"),
        endAt: new Date("2027-01-01T10:00:00.000Z"),
        durationMinutes: 60,
      },
    });
    await prisma.schedule.create({
      data: {
        userId: legacyId,
        title: "Legacy schedule",
        startAt: new Date("2027-01-02T09:00:00.000Z"),
        endAt: new Date("2027-01-02T10:00:00.000Z"),
        taskId: task.id,
      },
    });
    await prisma.setting.create({
      data: { userId: legacyId, theme: "dark", year: 2027 },
    });

    const result = await bootstrapOwner(
      prisma,
      "  Owner@Example.com ",
      "OwnerPass!2027",
    );

    expect(result.ownerEmail).toBe("owner@example.com");
    expect(result.createdOwner).toBe(true);
    expect(result.legacyOwnerRemoved).toBe(true);
    expect(result.reassigned).toEqual({
      goals: 1,
      milestones: 1,
      recurringTasks: 1,
      tasks: 2,
      timeEntries: 1,
      schedules: 1,
      settings: 1,
    });

    const owner = await prisma.user.findUniqueOrThrow({
      where: { id: result.ownerId },
      include: { setting: true },
    });
    expect(owner.email).toBe("owner@example.com");
    expect(await verifyPassword("OwnerPass!2027", owner.passwordHash)).toBe(
      true,
    );
    expect(owner.setting?.theme).toBe("dark");
    expect(owner.setting?.year).toBe(2027);

    expect(await prisma.user.findUnique({ where: { id: legacyId } })).toBeNull();
    expect(await prisma.goal.count({ where: { userId: owner.id } })).toBe(1);
    expect(
      await prisma.milestone.count({ where: { userId: owner.id } }),
    ).toBe(1);
    expect(
      await prisma.recurringTask.count({ where: { userId: owner.id } }),
    ).toBe(1);
    expect(await prisma.task.count({ where: { userId: owner.id } })).toBe(2);
    expect(
      await prisma.timeEntry.count({ where: { userId: owner.id } }),
    ).toBe(1);
    expect(
      await prisma.schedule.count({ where: { userId: owner.id } }),
    ).toBe(1);
    expect(await prisma.task.findUniqueOrThrow({ where: { id: subtask.id } })).toMatchObject({
      userId: owner.id,
      parentId: task.id,
    });

    // Idempotent second run leaves the owner and its password unchanged.
    const second = await bootstrapOwner(
      prisma,
      "owner@example.com",
      "DifferentPass!2027",
    );
    expect(second.createdOwner).toBe(false);
    expect(second.legacyOwnerRemoved).toBe(false);
    expect(second.reassigned).toEqual({
      goals: 0,
      milestones: 0,
      recurringTasks: 0,
      tasks: 0,
      timeEntries: 0,
      schedules: 0,
      settings: 0,
    });
    const ownerAfter = await prisma.user.findUniqueOrThrow({
      where: { id: owner.id },
    });
    expect(
      await verifyPassword("OwnerPass!2027", ownerAfter.passwordHash),
    ).toBe(true);
    expect(
      await verifyPassword("DifferentPass!2027", ownerAfter.passwordHash),
    ).toBe(false);
  });

  it("merges legacy records into an existing owner account without replacing its password or creating a second active timer", async () => {
    await createLegacyPlaceholder(prisma);
    const existingOwner = await prisma.user.create({
      data: {
        email: "existing@example.com",
        passwordHash: await hashPassword("ExistingPass!2027"),
        setting: {
          create: { theme: "light", year: 2027 },
        },
      },
    });
    await prisma.timeEntry.create({
      data: {
        userId: existingOwner.id,
        startAt: new Date(Date.now() - 5 * 60 * 1000),
      },
    });
    await prisma.goal.create({
      data: { userId: "legacy-owner", title: "Legacy goal" },
    });
    await prisma.timeEntry.create({
      data: {
        userId: "legacy-owner",
        startAt: new Date(Date.now() - 20 * 60 * 1000),
      },
    });
    await prisma.setting.create({
      data: { userId: "legacy-owner", theme: "dark", year: 2027 },
    });

    const result = await bootstrapOwner(
      prisma,
      "existing@example.com",
      "ReplacementPass!2027",
    );

    expect(result.createdOwner).toBe(false);
    expect(result.ownerId).toBe(existingOwner.id);
    expect(result.legacyOwnerRemoved).toBe(true);
    expect(result.reassigned.goals).toBe(1);
    expect(result.reassigned.timeEntries).toBe(1);
    expect(result.reassigned.settings).toBe(0);

    const owner = await prisma.user.findUniqueOrThrow({
      where: { id: existingOwner.id },
      include: { setting: true },
    });
    expect(
      await verifyPassword("ExistingPass!2027", owner.passwordHash),
    ).toBe(true);
    expect(
      await verifyPassword("ReplacementPass!2027", owner.passwordHash),
    ).toBe(false);
    expect(owner.setting?.theme).toBe("light");

    const activeEntries = await prisma.timeEntry.findMany({
      where: { userId: owner.id, endAt: null },
    });
    expect(activeEntries).toHaveLength(1);

    const mergedEntry = await prisma.timeEntry.findFirstOrThrow({
      where: { userId: owner.id, endAt: { not: null } },
    });
    expect(mergedEntry.durationMinutes).toBeGreaterThanOrEqual(20);
  });

  it("rejects invalid bootstrap input", async () => {
    await expect(
      bootstrapOwner(prisma, "invalid-email", "OwnerPass!2027"),
    ).rejects.toThrow("OWNER_EMAIL must be a valid email address.");
    await expect(
      bootstrapOwner(prisma, "owner@example.com", "short"),
    ).rejects.toThrow("OWNER_PASSWORD must be between 8 and 128 characters.");
    await expect(
      bootstrapOwner(
        prisma,
        "legacy-owner@bootstrap.invalid",
        "OwnerPass!2027",
      ),
    ).rejects.toThrow("internal bootstrap placeholder email");
  });
});
