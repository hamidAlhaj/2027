import { BadRequestException } from "@nestjs/common";
import { TaskPriority, TaskStatus } from "@prisma/client";

import { MilestonesService } from "../src/milestones/milestones.service";
import { PrismaService } from "../src/prisma/prisma.service";
import { TasksService } from "../src/tasks/tasks.service";
import { createTestPrisma, resetTestDatabase } from "./test-utils";

describe("TasksService (integration)", () => {
  let prisma: PrismaService;
  let service: TasksService;
  let milestonesService: MilestonesService;

  beforeAll(() => {
    prisma = createTestPrisma();
    service = new TasksService(prisma);
    milestonesService = new MilestonesService(prisma);
  });

  beforeEach(async () => {
    await resetTestDatabase(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("prevents all ancestor/descendant parent cycles", async () => {
    const root = await service.create({ title: "Root task" });
    const child = await service.create({
      title: "Child task",
      parentId: root.id,
    });
    const grandchild = await service.create({
      title: "Grandchild task",
      parentId: child.id,
    });

    await expect(
      service.update(root.id, { parentId: root.id }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.update(root.id, { parentId: child.id }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.update(root.id, { parentId: grandchild.id }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.update(child.id, { parentId: grandchild.id }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const unchanged = await prisma.task.findUniqueOrThrow({
      where: { id: root.id },
    });
    expect(unchanged.parentId).toBeNull();
  });

  it("derives goal from milestone and rejects mismatched relations", async () => {
    const goalA = await prisma.goal.create({ data: { title: "Goal A" } });
    const goalB = await prisma.goal.create({ data: { title: "Goal B" } });
    const milestoneA = await milestonesService.create(goalA.id, {
      title: "Milestone A",
    });
    const milestoneB = await milestonesService.create(goalB.id, {
      title: "Milestone B",
    });

    const derived = await service.create({
      title: "Milestone-linked task",
      milestoneId: milestoneA.id,
    });
    expect(derived.goalId).toBe(goalA.id);

    await expect(
      service.create({
        title: "Mismatched task",
        goalId: goalA.id,
        milestoneId: milestoneB.id,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.update(derived.id, { goalId: goalB.id }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("normalizes sort order in source and destination columns on status move", async () => {
    const task1 = await service.create({
      title: "Task 1",
      status: TaskStatus.TODO,
    });
    const task2 = await service.create({
      title: "Task 2",
      status: TaskStatus.TODO,
    });
    await service.create({ title: "Task 3", status: TaskStatus.TODO });
    await service.create({ title: "Task 4", status: TaskStatus.TODO });
    const tasks = [task1, task2];

    await service.update(tasks[1].id, { status: TaskStatus.IN_PROGRESS });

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

    const extra = await service.create({
      title: "Task 5",
      status: TaskStatus.IN_PROGRESS,
    });
    expect(extra.sortOrder).toBe(1);
  });

  it("reorders only complete top-level status scope and persists order", async () => {
    const first = await service.create({
      title: "First",
      priority: TaskPriority.HIGH,
    });
    const second = await service.create({ title: "Second" });
    const third = await service.create({ title: "Third" });
    const subtask = await service.create({
      title: "Subtask",
      parentId: first.id,
    });

    const reordered = await service.reorder({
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
      service.reorder({
        status: TaskStatus.TODO,
        taskIds: [third.id, first.id],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.reorder({
        status: TaskStatus.DONE,
        taskIds: [third.id, first.id, second.id],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.reorder({
        status: TaskStatus.TODO,
        taskIds: [third.id, first.id, subtask.id],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it("serializes concurrent creation into unique sort orders", async () => {
    await Promise.all(
      Array.from({ length: 4 }, (_, index) =>
        service.create({ title: `Concurrent task ${index + 1}` }),
      ),
    );

    const stored = await prisma.task.findMany({
      orderBy: { sortOrder: "asc" },
    });

    expect(stored).toHaveLength(4);
    expect(stored.map((task) => task.sortOrder)).toEqual([0, 1, 2, 3]);

    const listed = await service.findAll({});
    expect(listed.map((task) => task.sortOrder)).toEqual([0, 1, 2, 3]);
  });

  it("orders subtasks per parent across statuses and normalizes moved scopes", async () => {
    const parentA = await service.create({ title: "Parent A" });
    const parentB = await service.create({ title: "Parent B" });
    const subtaskA1 = await service.create({
      title: "Subtask A1",
      parentId: parentA.id,
      status: TaskStatus.DONE,
    });
    const subtaskA2 = await service.create({
      title: "Subtask A2",
      parentId: parentA.id,
      status: TaskStatus.TODO,
    });
    const subtaskB1 = await service.create({
      title: "Subtask B1",
      parentId: parentB.id,
      status: TaskStatus.TODO,
    });

    expect(subtaskA1.sortOrder).toBe(0);
    expect(subtaskA2.sortOrder).toBe(1);
    expect(subtaskB1.sortOrder).toBe(0);

    const movedToParentB = await service.update(subtaskA2.id, {
      parentId: parentB.id,
    });
    expect(movedToParentB.sortOrder).toBe(1);

    const remainingUnderA = await prisma.task.findMany({
      where: { parentId: parentA.id },
      orderBy: { sortOrder: "asc" },
    });
    expect(remainingUnderA.map((task) => [task.id, task.sortOrder])).toEqual([
      [subtaskA1.id, 0],
    ]);

    const underB = await prisma.task.findMany({
      where: { parentId: parentB.id },
      orderBy: { sortOrder: "asc" },
    });
    expect(underB.map((task) => [task.id, task.sortOrder])).toEqual([
      [subtaskB1.id, 0],
      [subtaskA2.id, 1],
    ]);

    const completedSubtask = await service.update(subtaskA2.id, {
      status: TaskStatus.DONE,
    });
    expect(completedSubtask.sortOrder).toBe(1);

    const promoted = await service.update(subtaskA2.id, {
      parentId: null,
      status: TaskStatus.TODO,
    });
    expect(promoted.parentId).toBeNull();
    expect(promoted.sortOrder).toBe(2);

    const remainingUnderB = await prisma.task.findMany({
      where: { parentId: parentB.id },
      orderBy: { sortOrder: "asc" },
    });
    expect(remainingUnderB.map((task) => [task.id, task.sortOrder])).toEqual([
      [subtaskB1.id, 0],
    ]);

    const topLevel = await service.findAll({ status: TaskStatus.TODO });
    expect(topLevel.map((task) => task.id)).toEqual([
      parentA.id,
      parentB.id,
      subtaskA2.id,
    ]);
    expect(topLevel.map((task) => task.sortOrder)).toEqual([0, 1, 2]);
  });

  it("keeps tasks when their milestone is deleted", async () => {
    const goal = await prisma.goal.create({ data: { title: "Goal" } });
    const milestone = await milestonesService.create(goal.id, {
      title: "Milestone",
    });
    const task = await service.create({
      title: "Linked task",
      milestoneId: milestone.id,
    });

    await milestonesService.remove(milestone.id);

    const surviving = await prisma.task.findUniqueOrThrow({
      where: { id: task.id },
    });
    expect(surviving.milestoneId).toBeNull();
    expect(surviving.goalId).toBe(goal.id);
  });
});
