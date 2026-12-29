import { ConflictException } from "@nestjs/common";
import { TimeEntrySource } from "@prisma/client";

import { BackupService } from "../src/backup/backup.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { createTestPrisma, createTestUser, resetTestDatabase } from "./test-utils";

describe("BackupService authenticated ownership", () => {
  let prisma: PrismaService;
  let service: BackupService;
  let ownerId: string;

  beforeAll(() => {
    prisma = createTestPrisma();
    service = new BackupService(prisma);
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
    ownerId = (await createTestUser(prisma, "backup-owner@test.local")).id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function createGoal(userId: string, title: string) {
    return prisma.goal.create({
      data: { userId, title, targetMinutes: 400 * 60 },
    });
  }

  it("exports only the authenticated user's records and preserves time metadata", async () => {
    const goal = await createGoal(ownerId, "IELTS");
    const other = await createTestUser(prisma, "other@test.local");
    await createGoal(other.id, "Private goal");

    await prisma.timeEntry.create({
      data: {
        userId: ownerId,
        goalId: goal.id,
        startAt: new Date("2027-01-02T12:00:00.000Z"),
        endAt: new Date("2027-01-02T12:30:00.000Z"),
        durationMinutes: 30,
        source: TimeEntrySource.MANUAL,
        activityDate: new Date("2027-01-02T00:00:00.000Z"),
        clientSessionId: "manual-session-1",
        note: "Listening practice",
      },
    });
    await prisma.setting.update({
      where: { userId: ownerId },
      data: { language: "ar", theme: "dark" },
    });

    const backup = await service.exportBackup(ownerId);

    expect(backup.data.goals.map((item) => item.title)).toEqual(["IELTS"]);
    expect(backup.data.timeEntries).toHaveLength(1);
    expect(backup.data.timeEntries[0]).toMatchObject({
      goalId: goal.id,
      source: "MANUAL",
      clientSessionId: "manual-session-1",
      note: "Listening practice",
    });
    expect(backup.data.settings).toEqual({
      theme: "dark",
      language: "ar",
      year: 2027,
    });
  });

  it("restores only records owned by the current user and keeps unrelated records", async () => {
    const goal = await createGoal(ownerId, "IELTS");
    const backup = JSON.parse(JSON.stringify(await service.exportBackup(ownerId)));

    await prisma.goal.update({
      where: { id: goal.id },
      data: { title: "Changed locally" },
    });
    const extra = await createGoal(ownerId, "Keep this goal");

    const result = await service.restoreBackup(ownerId, backup);

    expect(result.summary.goals).toEqual({ created: 0, updated: 1 });
    expect(
      (await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).title,
    ).toBe("IELTS");
    expect(
      (await prisma.goal.findUniqueOrThrow({ where: { id: extra.id } })).title,
    ).toBe("Keep this goal");
  });

  it("rejects time entries whose goal does not match the linked task", async () => {
    const taskGoal = await createGoal(ownerId, "IELTS");
    const differentGoal = await createGoal(ownerId, "Personal project");
    const task = await prisma.task.create({
      data: {
        userId: ownerId,
        title: "Listening practice",
        goalId: taskGoal.id,
      },
    });

    await prisma.timeEntry.create({
      data: {
        userId: ownerId,
        goalId: differentGoal.id,
        taskId: task.id,
        startAt: new Date("2027-01-02T12:00:00.000Z"),
        endAt: new Date("2027-01-02T12:30:00.000Z"),
        durationMinutes: 30,
        source: TimeEntrySource.MANUAL,
        activityDate: new Date("2027-01-02T00:00:00.000Z"),
        note: "Invalid cross-goal link",
      },
    });

    const backup = await service.exportBackup(ownerId);
    await expect(service.restoreBackup(ownerId, backup)).rejects.toThrow(
      "does not match the selected task's goal",
    );
  });

  it("rejects backup IDs owned by another user without modifying their records", async () => {
    const ownerGoal = await createGoal(ownerId, "My goal");
    const other = await createTestUser(prisma, "other@test.local");
    const otherGoal = await createGoal(other.id, "Other user's private goal");
    const backup = JSON.parse(JSON.stringify(await service.exportBackup(ownerId)));

    backup.data.goals[0].id = otherGoal.id;
    backup.data.goals[0].title = "Attempted overwrite";

    await expect(service.restoreBackup(ownerId, backup)).rejects.toBeInstanceOf(
      ConflictException,
    );

    const unchanged = await prisma.goal.findUniqueOrThrow({
      where: { id: otherGoal.id },
    });
    expect(unchanged.userId).toBe(other.id);
    expect(unchanged.title).toBe("Other user's private goal");
    expect(ownerGoal.userId).toBe(ownerId);
  });
});
