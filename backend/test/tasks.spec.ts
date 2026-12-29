import { BadRequestException } from "@nestjs/common";
import { TaskPriority, TaskStatus } from "@prisma/client";

import { MilestonesService } from "../src/milestones/milestones.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { TasksService } from "../src/tasks/tasks.service";
import {
  createTestPrisma,
  createTestUser,
  resetTestDatabase,
} from "./test-utils";

describe("TasksService (integration)", () => {
  let prisma: PrismaService;
  let service: TasksService;
  let milestonesService: MilestonesService;
  let userId: string;

  beforeAll(() => {
    prisma = createTestPrisma();
    service = new TasksService(prisma);
    milestonesService = new MilestonesService(prisma);
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
    const user = await createTestUser(prisma);
    userId = user.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("prevents all ancestor/descendant parent cycles", async () => {
    const root = await service.create(userId, { title: "Root task" });
    const child = await service.create(userId, {
      title: "Child task",
      parentId: root.id,
    });
    const grandchild = await service.create(userId, {
      title: "Grandchild task",
      parentId: child.id,
    });

    await expect(
      service.update(userId, root.id, { parentId: root.id }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.update(userId, root.id, { parentId: child.id }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.update(userId, root.id, { parentId: grandchild.id }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.update(userId, child.id, { parentId: grandchild.id }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const unchanged = await prisma.task.findUniqueOrThrow({
      where: { id: root.id },
    });
    expect(unchanged.parentId).toBeNull();
  });

  it("derives goal from milestone and rejects mismatched relations", async () => {
    const goalA = await prisma.goal.create({
      data: { userId, title: "Goal A" },
    });
    const goalB = await prisma.goal.create({
      data: { userId, title: "Goal B" },
    });
    const milestoneA = await milestonesService.create(userId, goalA.id, {
      title: "Milestone A",
    });
    const milestoneB = await milestonesService.create(userId, goalB.id, {
      title: "Milestone B",
    });

    const derived = await service.create(userId, {
      title: "Milestone-linked task",
      milestoneId: milestoneA.id,
    });
    expect(derived.goalId).toBe(goalA.id);

    await expect(
      service.create(userId, {
        title: "Mismatched task",
        goalId: goalA.id,
        milestoneId: milestoneB.id,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.update(userId, derived.id, { goalId: goalB.id }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("normalizes sort order in source and destination columns on status move", async () => {
    const task1 = await service.create(userId, {
      title: "Task 1",
      status: TaskStatus.TODO,
    });
    const task2 = await service.create(userId, {
      title: "Task 2",
      status: TaskStatus.TODO,
    });
    await service.create(userId, { title: "Task 3", status: TaskStatus.TODO });
    await service.create(userId, { title: "Task 4", status: TaskStatus.TODO });
    const tasks = [task1, task2];

    await service.update(userId, tasks[1].id, {
      status: TaskStatus.IN_PROGRESS,
    });

    const todo = await prisma.task.findMany({
      where: { status: TaskStatus.TODO, parentId: null },
      orderBy: { sortOrder: "asc" },
    });
    const inProgress = await prisma.task.findMany({
      where: { status: TaskStatus.IN_PROGRESS, parentId: null },
      orderBy: { sortOrder: "asc" },
    });

    expect(todo.map((task) => [task.title, task.sortOrder])).toEqual([
      ["Task 1", 0],
      ["Task 3", 1],
      ["Task 4", 2],
    ]);
    expect(inProgress.map((task) => [task.title, task.sortOrder])).toEqual([
      ["Task 2", 0],
    ]);

    const extra = await service.create(userId, {
      title: "Task 5",
      status: TaskStatus.IN_PROGRESS,
    });
    expect(extra.sortOrder).toBe(1);
  });

  it("reorders only complete top-level status scope and persists order", async () => {
    const first = await service.create(userId, {
      title: "First",
      priority: TaskPriority.HIGH,
    });
    const second = await service.create(userId, { title: "Second" });
    const third = await service.create(userId, { title: "Third" });
    const subtask = await service.create(userId, {
      title: "Subtask",
      parentId: first.id,
    });

    const reordered = await service.reorder(userId, {
      status: TaskStatus.TODO,
      taskIds: [third.id, first.id, second.id],
    });

    expect(reordered.map((task) => task.id)).toEqual([
      third.id,
      first.id,
      second.id,
    ]);
    expect(reordered.map((task) => task.sortOrder)).toEqual([0, 1, 2]);

    await expect(
      service.reorder(userId, {
        status: TaskStatus.TODO,
        taskIds: [third.id, first.id],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.reorder(userId, {
        status: TaskStatus.DONE,
        taskIds: [third.id, first.id, second.id],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.reorder(userId, {
        status: TaskStatus.TODO,
        taskIds: [third.id, first.id, subtask.id],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("serializes concurrent task creation into unique sort orders", async () => {
    await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        service.create(userId, { title: `Concurrent task ${index + 1}` }),
      ),
    );

    const stored = await prisma.task.findMany({
      where: { userId, status: TaskStatus.TODO, parentId: null },
      orderBy: { sortOrder: "asc" },
    });

    expect(stored).toHaveLength(5);
    expect(stored.map((task) => task.sortOrder)).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps tasks when their milestone is deleted", async () => {
    const goal = await prisma.goal.create({ data: { userId, title: "Goal" } });
    const milestone = await milestonesService.create(userId, goal.id, {
      title: "Milestone",
    });
    const task = await service.create(userId, {
      title: "Linked task",
      milestoneId: milestone.id,
    });

    await milestonesService.remove(userId, milestone.id);

    const surviving = await prisma.task.findUniqueOrThrow({
      where: { id: task.id },
    });
    expect(surviving.milestoneId).toBeNull();
    expect(surviving.goalId).toBe(goal.id);
  });
});
