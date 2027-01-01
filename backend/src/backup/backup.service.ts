import {
  BadRequestException,
  ConflictException,
  Injectable,
} from "@nestjs/common";
import {
  GoalPeriod,
  GoalStatus,
  Prisma,
  RecurrenceFrequency,
  ScheduleStatus,
  TaskPriority,
  TaskStatus,
  TimeEntrySource,
} from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import { reconcileAllUserCompletionCredits } from "../tasks/task-completion-credit";

const BACKUP_APP = "2027 Productivity Planner";
const BACKUP_SCHEMA_VERSION = 1;

const GOAL_STATUS_VALUES = Object.values(GoalStatus);
const GOAL_PERIOD_VALUES = Object.values(GoalPeriod);
const TASK_STATUS_VALUES = Object.values(TaskStatus);
const TASK_PRIORITY_VALUES = Object.values(TaskPriority);
const RECURRENCE_FREQUENCY_VALUES = Object.values(RecurrenceFrequency);
const SCHEDULE_STATUS_VALUES = Object.values(ScheduleStatus);
const THEME_VALUES = ["light", "dark"] as const;
const LANGUAGE_VALUES = ["en", "ar"] as const;
const TIME_ENTRY_SOURCE_VALUES = Object.values(TimeEntrySource);

type JsonObject = Record<string, unknown>;

interface BackupGoal {
  id: string;
  title: string;
  description: string | null;
  status: GoalStatus;
  period?: GoalPeriod;
  startDate: Date | null;
  targetDate: Date | null;
  targetMinutes: number | null;
  createdAt: Date;
  updatedAt: Date;
}

interface BackupMilestone {
  id: string;
  title: string;
  description: string | null;
  dueDate: Date | null;
  isCompleted: boolean;
  sortOrder: number;
  goalId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface BackupRecurringTask {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  frequency: RecurrenceFrequency;
  interval: number;
  weekdays: number[];
  startDate: Date;
  endDate: Date | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface BackupTask {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: Date | null;
  estimatedMinutes: number | null;
  sortOrder: number;
  goalId: string | null;
  milestoneId: string | null;
  parentId: string | null;
  recurringTaskId: string | null;
  occurrenceDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
}

interface BackupTimeEntry {
  id: string;
  goalId: string | null;
  taskId: string | null;
  startAt: Date;
  endAt: Date | null;
  durationMinutes: number | null;
  accumulatedSeconds?: number;
  runningSince?: Date | null;
  pausedAt?: Date | null;
  plannedSeconds?: number | null;
  source: TimeEntrySource;
  activityDate: Date | null;
  clientSessionId: string | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface BackupSchedule {
  id: string;
  title: string;
  description: string | null;
  startAt: Date;
  endAt: Date;
  status: ScheduleStatus;
  taskId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface BackupSettings {
  theme: (typeof THEME_VALUES)[number];
  language: (typeof LANGUAGE_VALUES)[number];
  year: number;
}

interface BackupData {
  goals: BackupGoal[];
  milestones: BackupMilestone[];
  recurringTasks: BackupRecurringTask[];
  tasks: BackupTask[];
  timeEntries: BackupTimeEntry[];
  schedules: BackupSchedule[];
  settings: BackupSettings;
}

interface ExistingState {
  goalIds: Set<string>;
  milestoneIds: Set<string>;
  milestoneGoalIds: Map<string, string>;
  recurringTaskIds: Set<string>;
  taskIds: Set<string>;
  taskParents: Map<string, string | null>;
  taskGoalIds: Map<string, string | null>;
  taskOccurrences: Array<{
    id: string;
    recurringTaskId: string | null;
    occurrenceDate: Date | null;
  }>;
  timeEntryIds: Set<string>;
  activeTimeEntryIds: Set<string>;
  scheduleIds: Set<string>;
  hasSetting: boolean;
}

export interface RestoreCount {
  created: number;
  updated: number;
}

function fail(message: string): never {
  throw new BadRequestException(`Invalid backup file: ${message}`);
}

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireObject(value: unknown, path: string): JsonObject {
  if (!isPlainObject(value)) {
    fail(`${path} must be an object`);
  }
  return value;
}

function requireArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) {
    fail(`${path} must be an array`);
  }
  return value;
}

function requireString(
  obj: JsonObject,
  key: string,
  path: string,
  maxLength?: number,
): string {
  const value = obj[key];

  if (typeof value !== "string" || value.trim().length === 0) {
    fail(`${path}.${key} must be a non-empty string`);
  }

  if (maxLength !== undefined && value.length > maxLength) {
    fail(`${path}.${key} must be ${maxLength} characters or fewer`);
  }

  return value;
}

function requireNullableString(
  obj: JsonObject,
  key: string,
  path: string,
  maxLength?: number,
): string | null {
  const value = obj[key];

  if (value === null) return null;

  if (typeof value !== "string") {
    fail(`${path}.${key} must be a string or null`);
  }

  if (maxLength !== undefined && value.length > maxLength) {
    fail(`${path}.${key} must be ${maxLength} characters or fewer`);
  }

  return value;
}

function requireBoolean(obj: JsonObject, key: string, path: string): boolean {
  const value = obj[key];

  if (typeof value !== "boolean") {
    fail(`${path}.${key} must be true or false`);
  }

  return value;
}

function parseIntValue(
  value: unknown,
  path: string,
  min?: number,
  max?: number,
): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    fail(`${path} must be an integer`);
  }

  if (min !== undefined && value < min) {
    fail(`${path} must be at least ${min}`);
  }

  if (max !== undefined && value > max) {
    fail(`${path} must be at most ${max}`);
  }

  return value;
}

function parseNullableInt(
  value: unknown,
  path: string,
  min?: number,
  max?: number,
): number | null {
  if (value === null) return null;
  return parseIntValue(value, path, min, max);
}

function parseDateValue(value: unknown, path: string): Date {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) {
      fail(`${path} must be a valid date`);
    }
    return value;
  }

  if (typeof value !== "string" || value.trim().length === 0) {
    fail(`${path} must be a date string`);
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    fail(`${path} must be a valid date`);
  }

  return date;
}

function parseNullableDate(value: unknown, path: string): Date | null {
  if (value === null) return null;
  return parseDateValue(value, path);
}

function parseEnumValue<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    fail(`${path} must be one of: ${allowed.join(", ")}`);
  }

  return value as T;
}

function assertUniqueIds(items: Array<{ id: string }>, entity: string) {
  const seen = new Set<string>();

  for (const item of items) {
    if (seen.has(item.id)) {
      fail(`data.${entity} contains duplicate id "${item.id}"`);
    }
    seen.add(item.id);
  }
}

function parseGoals(value: unknown): BackupGoal[] {
  const items = requireArray(value, "data.goals");

  const goals = items.map((item, index) => {
    const path = `data.goals[${index}]`;
    const obj = requireObject(item, path);

    return {
      id: requireString(obj, "id", path, 191),
      title: requireString(obj, "title", path, 150),
      description: requireNullableString(obj, "description", path, 5000),
      status: parseEnumValue(obj.status, GOAL_STATUS_VALUES, `${path}.status`),
      period:
        obj.period === undefined || obj.period === null
          ? GoalPeriod.CUSTOM
          : parseEnumValue(obj.period, GOAL_PERIOD_VALUES, `${path}.period`),
      startDate: parseNullableDate(obj.startDate, `${path}.startDate`),
      targetDate: parseNullableDate(obj.targetDate, `${path}.targetDate`),
      targetMinutes: parseNullableInt(
        obj.targetMinutes,
        `${path}.targetMinutes`,
        1,
      ),
      createdAt: parseDateValue(obj.createdAt, `${path}.createdAt`),
      updatedAt: parseDateValue(obj.updatedAt, `${path}.updatedAt`),
    };
  });

  assertUniqueIds(goals, "goals");
  return goals;
}

function parseMilestones(value: unknown): BackupMilestone[] {
  const items = requireArray(value, "data.milestones");

  const milestones = items.map((item, index) => {
    const path = `data.milestones[${index}]`;
    const obj = requireObject(item, path);

    return {
      id: requireString(obj, "id", path, 191),
      title: requireString(obj, "title", path, 150),
      description: requireNullableString(obj, "description", path, 5000),
      dueDate: parseNullableDate(obj.dueDate, `${path}.dueDate`),
      isCompleted: requireBoolean(obj, "isCompleted", path),
      sortOrder: parseIntValue(obj.sortOrder, `${path}.sortOrder`, 0),
      goalId: requireString(obj, "goalId", path, 191),
      createdAt: parseDateValue(obj.createdAt, `${path}.createdAt`),
      updatedAt: parseDateValue(obj.updatedAt, `${path}.updatedAt`),
    };
  });

  assertUniqueIds(milestones, "milestones");
  return milestones;
}

function parseRecurringTasks(value: unknown): BackupRecurringTask[] {
  const items = requireArray(value, "data.recurringTasks");

  const recurringTasks = items.map((item, index) => {
    const path = `data.recurringTasks[${index}]`;
    const obj = requireObject(item, path);
    const weekdaysValue = requireArray(obj.weekdays, `${path}.weekdays`);

    if (weekdaysValue.length > 7) {
      fail(`${path}.weekdays must contain at most 7 values`);
    }

    const weekdays = weekdaysValue.map((weekday, weekdayIndex) =>
      parseIntValue(
        weekday,
        `${path}.weekdays[${weekdayIndex}]`,
        0,
        6,
      ),
    );
    const startDate = parseDateValue(obj.startDate, `${path}.startDate`);
    const endDate = parseNullableDate(obj.endDate, `${path}.endDate`);

    if (endDate && endDate < startDate) {
      fail(`${path}.endDate must be on or after startDate`);
    }

    return {
      id: requireString(obj, "id", path, 191),
      title: requireString(obj, "title", path, 200),
      description: requireNullableString(obj, "description", path, 5000),
      priority: parseEnumValue(
        obj.priority,
        TASK_PRIORITY_VALUES,
        `${path}.priority`,
      ),
      frequency: parseEnumValue(
        obj.frequency,
        RECURRENCE_FREQUENCY_VALUES,
        `${path}.frequency`,
      ),
      interval: parseIntValue(obj.interval, `${path}.interval`, 1, 365),
      weekdays,
      startDate,
      endDate,
      isActive: requireBoolean(obj, "isActive", path),
      createdAt: parseDateValue(obj.createdAt, `${path}.createdAt`),
      updatedAt: parseDateValue(obj.updatedAt, `${path}.updatedAt`),
    };
  });

  assertUniqueIds(recurringTasks, "recurringTasks");
  return recurringTasks;
}

function parseTasks(value: unknown): BackupTask[] {
  const items = requireArray(value, "data.tasks");

  const tasks = items.map((item, index) => {
    const path = `data.tasks[${index}]`;
    const obj = requireObject(item, path);

    return {
      id: requireString(obj, "id", path, 191),
      title: requireString(obj, "title", path, 200),
      description: requireNullableString(obj, "description", path, 5000),
      status: parseEnumValue(obj.status, TASK_STATUS_VALUES, `${path}.status`),
      priority: parseEnumValue(
        obj.priority,
        TASK_PRIORITY_VALUES,
        `${path}.priority`,
      ),
      dueDate: parseNullableDate(obj.dueDate, `${path}.dueDate`),
      estimatedMinutes: parseNullableInt(
        obj.estimatedMinutes,
        `${path}.estimatedMinutes`,
        0,
      ),
      sortOrder: parseIntValue(obj.sortOrder, `${path}.sortOrder`, 0),
      goalId: obj.goalId === null ? null : requireString(obj, "goalId", path, 191),
      milestoneId:
        obj.milestoneId === null
          ? null
          : requireString(obj, "milestoneId", path, 191),
      parentId:
        obj.parentId === null ? null : requireString(obj, "parentId", path, 191),
      recurringTaskId:
        obj.recurringTaskId === null
          ? null
          : requireString(obj, "recurringTaskId", path, 191),
      occurrenceDate: parseNullableDate(
        obj.occurrenceDate,
        `${path}.occurrenceDate`,
      ),
      createdAt: parseDateValue(obj.createdAt, `${path}.createdAt`),
      updatedAt: parseDateValue(obj.updatedAt, `${path}.updatedAt`),
      completedAt: parseNullableDate(obj.completedAt, `${path}.completedAt`),
    };
  });

  assertUniqueIds(tasks, "tasks");
  return tasks;
}

function parseTimeEntries(value: unknown): BackupTimeEntry[] {
  const items = requireArray(value, "data.timeEntries");

  const timeEntries = items.map((item, index) => {
    const path = `data.timeEntries[${index}]`;
    const obj = requireObject(item, path);
    const startAt = parseDateValue(obj.startAt, `${path}.startAt`);
    const endAt = parseNullableDate(obj.endAt, `${path}.endAt`);
    const durationMinutes = parseNullableInt(
      obj.durationMinutes,
      `${path}.durationMinutes`,
      0,
    );

    if (endAt) {
      if (endAt <= startAt) {
        fail(`${path}.endAt must be after startAt`);
      }
      if (durationMinutes === null || durationMinutes < 1) {
        fail(`${path}.durationMinutes must be a positive integer for a completed entry`);
      }
    } else if (durationMinutes !== null) {
      fail(`${path}.durationMinutes must be null for a running entry`);
    }

    const accumulatedSeconds =
      obj.accumulatedSeconds === undefined || obj.accumulatedSeconds === null
        ? endAt && durationMinutes !== null
          ? durationMinutes * 60
          : 0
        : parseIntValue(obj.accumulatedSeconds, `${path}.accumulatedSeconds`, 0);
    const runningSince =
      obj.runningSince === undefined
        ? null
        : parseNullableDate(obj.runningSince, `${path}.runningSince`);
    const pausedAt =
      obj.pausedAt === undefined
        ? null
        : parseNullableDate(obj.pausedAt, `${path}.pausedAt`);
    const plannedSeconds =
      obj.plannedSeconds === undefined
        ? null
        : parseNullableInt(obj.plannedSeconds, `${path}.plannedSeconds`, 60, 86400);

    return {
      id: requireString(obj, "id", path, 191),
      goalId:
        obj.goalId === undefined || obj.goalId === null
          ? null
          : requireString(obj, "goalId", path, 191),
      taskId: obj.taskId === null ? null : requireString(obj, "taskId", path, 191),
      startAt,
      endAt,
      durationMinutes,
      accumulatedSeconds,
      runningSince:
        endAt === null && pausedAt === null && runningSince === null
          ? startAt
          : runningSince,
      pausedAt: endAt === null ? pausedAt : null,
      plannedSeconds,
      source:
        obj.source === undefined
          ? TimeEntrySource.MANUAL
          : parseEnumValue(obj.source, TIME_ENTRY_SOURCE_VALUES, `${path}.source`),
      activityDate:
        obj.activityDate === undefined
          ? null
          : parseNullableDate(obj.activityDate, `${path}.activityDate`),
      clientSessionId:
        obj.clientSessionId === undefined
          ? null
          : requireNullableString(obj, "clientSessionId", path, 100),
      note: requireNullableString(obj, "note", path, 5000),
      createdAt: parseDateValue(obj.createdAt, `${path}.createdAt`),
      updatedAt: parseDateValue(obj.updatedAt, `${path}.updatedAt`),
    };
  });

  assertUniqueIds(timeEntries, "timeEntries");

  const activeEntries = timeEntries.filter((entry) => entry.endAt === null);
  if (activeEntries.length > 1) {
    fail("data.timeEntries contains more than one running timer");
  }

  return timeEntries;
}

function parseSchedules(value: unknown): BackupSchedule[] {
  const items = requireArray(value, "data.schedules");

  const schedules = items.map((item, index) => {
    const path = `data.schedules[${index}]`;
    const obj = requireObject(item, path);
    const startAt = parseDateValue(obj.startAt, `${path}.startAt`);
    const endAt = parseDateValue(obj.endAt, `${path}.endAt`);

    if (endAt <= startAt) {
      fail(`${path}.endAt must be after startAt`);
    }

    return {
      id: requireString(obj, "id", path, 191),
      title: requireString(obj, "title", path, 200),
      description: requireNullableString(obj, "description", path, 5000),
      startAt,
      endAt,
      status: parseEnumValue(
        obj.status,
        SCHEDULE_STATUS_VALUES,
        `${path}.status`,
      ),
      taskId: obj.taskId === null ? null : requireString(obj, "taskId", path, 191),
      createdAt: parseDateValue(obj.createdAt, `${path}.createdAt`),
      updatedAt: parseDateValue(obj.updatedAt, `${path}.updatedAt`),
    };
  });

  assertUniqueIds(schedules, "schedules");
  return schedules;
}

function parseSettings(value: unknown): BackupSettings {
  const obj = requireObject(value, "data.settings");

  return {
    theme: parseEnumValue(obj.theme, THEME_VALUES, "data.settings.theme"),
    language:
      obj.language === undefined
        ? "en"
        : parseEnumValue(obj.language, LANGUAGE_VALUES, "data.settings.language"),
    year: parseIntValue(obj.year, "data.settings.year", 2027, 2100),
  };
}

function parseBackupPayload(payload: unknown): BackupData {
  const body = requireObject(payload, "backup");
  const metadata = requireObject(body.metadata, "metadata");

  if (metadata.app !== BACKUP_APP) {
    fail(`metadata.app must be "${BACKUP_APP}"`);
  }

  if (metadata.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    fail(
      `metadata.schemaVersion must be ${BACKUP_SCHEMA_VERSION} (received ${String(metadata.schemaVersion)})`,
    );
  }

  const data = requireObject(body.data, "data");

  return {
    goals: parseGoals(data.goals),
    milestones: parseMilestones(data.milestones),
    recurringTasks: parseRecurringTasks(data.recurringTasks),
    tasks: parseTasks(data.tasks),
    timeEntries: parseTimeEntries(data.timeEntries),
    schedules: parseSchedules(data.schedules),
    settings: parseSettings(data.settings),
  };
}

function validateReferences(data: BackupData, existing: ExistingState) {
  const goalIds = new Set(existing.goalIds);
  for (const goal of data.goals) goalIds.add(goal.id);

  const milestoneGoalIds = new Map(existing.milestoneGoalIds);
  for (const milestone of data.milestones) {
    milestoneGoalIds.set(milestone.id, milestone.goalId);
  }

  const recurringTaskIds = new Set(existing.recurringTaskIds);
  for (const template of data.recurringTasks) {
    recurringTaskIds.add(template.id);
  }

  const taskIds = new Set(existing.taskIds);
  for (const task of data.tasks) taskIds.add(task.id);

  const taskGoalIds = new Map(existing.taskGoalIds);
  for (const task of data.tasks) {
    taskGoalIds.set(
      task.id,
      task.goalId ??
        (task.milestoneId ? milestoneGoalIds.get(task.milestoneId) ?? null : null),
    );
  }

  data.milestones.forEach((milestone, index) => {
    if (!goalIds.has(milestone.goalId)) {
      fail(
        `data.milestones[${index}].goalId references missing goal "${milestone.goalId}"`,
      );
    }
  });

  data.tasks.forEach((task, index) => {
    const path = `data.tasks[${index}]`;

    if (task.goalId !== null && !goalIds.has(task.goalId)) {
      fail(`${path}.goalId references missing goal "${task.goalId}"`);
    }

    if (task.milestoneId !== null) {
      if (!milestoneGoalIds.has(task.milestoneId)) {
        fail(
          `${path}.milestoneId references missing milestone "${task.milestoneId}"`,
        );
      }

      if (
        task.goalId !== null &&
        milestoneGoalIds.get(task.milestoneId) !== task.goalId
      ) {
        fail(`${path}.milestoneId does not belong to the task's goal`);
      }
    }

    if (
      task.recurringTaskId !== null &&
      !recurringTaskIds.has(task.recurringTaskId)
    ) {
      fail(
        `${path}.recurringTaskId references missing recurring task "${task.recurringTaskId}"`,
      );
    }
  });

  const taskParents = new Map(existing.taskParents);
  for (const task of data.tasks) {
    taskParents.set(task.id, task.parentId);
  }

  data.tasks.forEach((task, index) => {
    const path = `data.tasks[${index}]`;

    if (task.parentId === task.id) {
      fail(`${path} cannot be its own parent`);
    }

    if (task.parentId !== null && !taskParents.has(task.parentId)) {
      fail(`${path}.parentId references missing task "${task.parentId}"`);
    }
  });

  for (const taskId of taskParents.keys()) {
    const visited = new Set<string>();
    let current: string | null = taskId;

    while (current !== null) {
      if (visited.has(current)) {
        fail(`task hierarchy contains a cycle involving task "${current}"`);
      }
      visited.add(current);
      current = taskParents.get(current) ?? null;
    }
  }

  const backupTaskIds = new Set(data.tasks.map((task) => task.id));
  const occurrenceOwners = new Map<string, string>();
  const occurrenceKey = (recurringTaskId: string, occurrenceDate: Date) =>
    `${recurringTaskId}::${occurrenceDate.getTime()}`;

  for (const task of existing.taskOccurrences) {
    if (backupTaskIds.has(task.id)) continue;
    if (task.recurringTaskId && task.occurrenceDate) {
      occurrenceOwners.set(
        occurrenceKey(task.recurringTaskId, task.occurrenceDate),
        task.id,
      );
    }
  }

  data.tasks.forEach((task, index) => {
    if (task.recurringTaskId && task.occurrenceDate) {
      const key = occurrenceKey(task.recurringTaskId, task.occurrenceDate);
      const owner = occurrenceOwners.get(key);

      if (owner && owner !== task.id) {
        fail(
          `data.tasks[${index}] duplicates recurring occurrence already used by task "${owner}"`,
        );
      }

      occurrenceOwners.set(key, task.id);
    }
  });

  const backupTimeEntryIds = new Set(data.timeEntries.map((entry) => entry.id));
  const remainingActiveIds = [...existing.activeTimeEntryIds].filter(
    (id) => !backupTimeEntryIds.has(id),
  );
  const backupActiveCount = data.timeEntries.filter(
    (entry) => entry.endAt === null,
  ).length;

  if (remainingActiveIds.length + backupActiveCount > 1) {
    throw new ConflictException(
      "Restore would create a second running timer. Stop the current timer and try again. No changes were made.",
    );
  }

  data.timeEntries.forEach((entry, index) => {
    if (entry.taskId !== null && !taskIds.has(entry.taskId)) {
      fail(
        `data.timeEntries[${index}].taskId references missing task "${entry.taskId}"`,
      );
    }
    if (entry.goalId !== null && !goalIds.has(entry.goalId)) {
      fail(
        `data.timeEntries[${index}].goalId references missing goal "${entry.goalId}"`,
      );
    }
    const taskGoalId = entry.taskId ? taskGoalIds.get(entry.taskId) ?? null : null;
    if (entry.goalId !== null && taskGoalId !== null && entry.goalId !== taskGoalId) {
      fail(
        `data.timeEntries[${index}].goalId does not match the selected task's goal`,
      );
    }
  });

  data.schedules.forEach((schedule, index) => {
    if (schedule.taskId !== null && !taskIds.has(schedule.taskId)) {
      fail(
        `data.schedules[${index}].taskId references missing task "${schedule.taskId}"`,
      );
    }
  });
}

function countChanges(
  items: Array<{ id: string }>,
  existingIds: Set<string>,
): RestoreCount {
  const updated = items.filter((item) => existingIds.has(item.id)).length;
  return { created: items.length - updated, updated };
}

function isPrismaUniqueError(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

@Injectable()
export class BackupService {
  constructor(private readonly prisma: PrismaService) {}

  async exportBackup(userId: string) {
    const [goals, milestones, recurringTasks, tasks, timeEntries, schedules, setting] =
      await this.prisma.$transaction([
        this.prisma.goal.findMany({
          where: { userId },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        }),
        this.prisma.milestone.findMany({
          where: { userId },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        }),
        this.prisma.recurringTask.findMany({
          where: { userId },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        }),
        this.prisma.task.findMany({
          where: { userId },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        }),
        this.prisma.timeEntry.findMany({
          where: { userId },
          orderBy: [{ startAt: "asc" }, { id: "asc" }],
        }),
        this.prisma.schedule.findMany({
          where: { userId },
          orderBy: [{ startAt: "asc" }, { id: "asc" }],
        }),
        this.prisma.setting.findUnique({ where: { userId } }),
      ]);

    return {
      metadata: {
        app: BACKUP_APP,
        schemaVersion: BACKUP_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        plannerYear: 2027,
      },
      data: {
        goals,
        milestones,
        recurringTasks,
        tasks,
        timeEntries,
        schedules,
        settings: {
          theme: setting?.theme === "dark" ? "dark" : "light",
          language: setting?.language === "ar" ? "ar" : "en",
          year: setting?.year ?? 2027,
        },
      },
    };
  }

  async restoreBackup(userId: string, payload: unknown) {
    const data = parseBackupPayload(payload);

    try {
      return await this.prisma.$transaction(
        async (tx) => {
          const [
            goals,
            milestones,
            recurringTasks,
            tasks,
            timeEntries,
            schedules,
            setting,
          ] = await Promise.all([
            tx.goal.findMany({ where: { userId }, select: { id: true } }),
            tx.milestone.findMany({
              where: { userId },
              select: { id: true, goalId: true },
            }),
            tx.recurringTask.findMany({ where: { userId }, select: { id: true } }),
            tx.task.findMany({
              where: { userId },
              select: {
                id: true,
                parentId: true,
                goalId: true,
                milestoneId: true,
                recurringTaskId: true,
                occurrenceDate: true,
              },
            }),
            tx.timeEntry.findMany({
              where: { userId },
              select: { id: true, endAt: true },
            }),
            tx.schedule.findMany({ where: { userId }, select: { id: true } }),
            tx.setting.findUnique({
              where: { userId },
              select: { id: true },
            }),
          ]);

          const existingMilestoneGoalIds = new Map(
            milestones.map((milestone) => [milestone.id, milestone.goalId]),
          );
          const existing: ExistingState = {
            goalIds: new Set(goals.map((goal) => goal.id)),
            milestoneIds: new Set(milestones.map((milestone) => milestone.id)),
            milestoneGoalIds: existingMilestoneGoalIds,
            recurringTaskIds: new Set(
              recurringTasks.map((template) => template.id),
            ),
            taskIds: new Set(tasks.map((task) => task.id)),
            taskParents: new Map(
              tasks.map((task) => [task.id, task.parentId]),
            ),
            taskGoalIds: new Map(
              tasks.map((task) => [
                task.id,
                task.goalId ??
                  (task.milestoneId
                    ? existingMilestoneGoalIds.get(task.milestoneId) ?? null
                    : null),
              ]),
            ),
            taskOccurrences: tasks.map((task) => ({
              id: task.id,
              recurringTaskId: task.recurringTaskId,
              occurrenceDate: task.occurrenceDate,
            })),
            timeEntryIds: new Set(timeEntries.map((entry) => entry.id)),
            activeTimeEntryIds: new Set(
              timeEntries
                .filter((entry) => entry.endAt === null)
                .map((entry) => entry.id),
            ),
            scheduleIds: new Set(schedules.map((schedule) => schedule.id)),
            hasSetting: setting !== null,
          };

          const [
            foreignGoals,
            foreignMilestones,
            foreignRecurringTasks,
            foreignTasks,
            foreignTimeEntries,
            foreignSchedules,
          ] = await Promise.all([
            tx.goal.findMany({
              where: { id: { in: data.goals.map((item) => item.id) }, userId: { not: userId } },
              select: { id: true },
            }),
            tx.milestone.findMany({
              where: { id: { in: data.milestones.map((item) => item.id) }, userId: { not: userId } },
              select: { id: true },
            }),
            tx.recurringTask.findMany({
              where: { id: { in: data.recurringTasks.map((item) => item.id) }, userId: { not: userId } },
              select: { id: true },
            }),
            tx.task.findMany({
              where: { id: { in: data.tasks.map((item) => item.id) }, userId: { not: userId } },
              select: { id: true },
            }),
            tx.timeEntry.findMany({
              where: { id: { in: data.timeEntries.map((item) => item.id) }, userId: { not: userId } },
              select: { id: true },
            }),
            tx.schedule.findMany({
              where: { id: { in: data.schedules.map((item) => item.id) }, userId: { not: userId } },
              select: { id: true },
            }),
          ]);

          const foreignIds = [
            ...foreignGoals,
            ...foreignMilestones,
            ...foreignRecurringTasks,
            ...foreignTasks,
            ...foreignTimeEntries,
            ...foreignSchedules,
          ];
          if (foreignIds.length > 0) {
            throw new ConflictException(
              "Backup contains record IDs owned by another account. No data was changed.",
            );
          }

          validateReferences(data, existing);

          for (const goal of data.goals) {
            const goalData = {
              title: goal.title,
              description: goal.description,
              status: goal.status,
              period: goal.period ?? GoalPeriod.CUSTOM,
              startDate: goal.startDate,
              targetDate: goal.targetDate,
              targetMinutes: goal.targetMinutes,
              createdAt: goal.createdAt,
              updatedAt: goal.updatedAt,
            };

            const ownedGoal = await tx.goal.findFirst({
              where: { id: goal.id, userId },
              select: { id: true },
            });
            if (ownedGoal) {
              await tx.goal.update({
                where: { id: goal.id, userId },
                data: goalData,
              });
            } else {
              await tx.goal.create({
                data: { id: goal.id, userId, ...goalData },
              });
            }
          }

          for (const milestone of data.milestones) {
            const milestoneData = {
              title: milestone.title,
              description: milestone.description,
              dueDate: milestone.dueDate,
              isCompleted: milestone.isCompleted,
              sortOrder: milestone.sortOrder,
              goalId: milestone.goalId,
              createdAt: milestone.createdAt,
              updatedAt: milestone.updatedAt,
            };

            const ownedMilestone = await tx.milestone.findFirst({
              where: { id: milestone.id, userId },
              select: { id: true },
            });
            if (ownedMilestone) {
              await tx.milestone.update({
                where: { id: milestone.id, userId },
                data: milestoneData,
              });
            } else {
              await tx.milestone.create({
                data: { id: milestone.id, userId, ...milestoneData },
              });
            }
          }

          for (const template of data.recurringTasks) {
            const templateData = {
              title: template.title,
              description: template.description,
              priority: template.priority,
              frequency: template.frequency,
              interval: template.interval,
              weekdays: template.weekdays,
              startDate: template.startDate,
              endDate: template.endDate,
              isActive: template.isActive,
              createdAt: template.createdAt,
              updatedAt: template.updatedAt,
            };

            const ownedTemplate = await tx.recurringTask.findFirst({
              where: { id: template.id, userId },
              select: { id: true },
            });
            if (ownedTemplate) {
              await tx.recurringTask.update({
                where: { id: template.id, userId },
                data: templateData,
              });
            } else {
              await tx.recurringTask.create({
                data: { id: template.id, userId, ...templateData },
              });
            }
          }

          // First pass clears cross-row references so parents and recurring
          // occurrences can be restored in any order without transient
          // foreign-key or unique-index conflicts.
          for (const task of data.tasks) {
            const taskData = {
              title: task.title,
              description: task.description,
              status: task.status,
              priority: task.priority,
              dueDate: task.dueDate,
              estimatedMinutes: task.estimatedMinutes,
              sortOrder: task.sortOrder,
              goalId: task.goalId,
              milestoneId: task.milestoneId,
              parentId: null,
              recurringTaskId: null,
              occurrenceDate: null,
              completedAt: task.completedAt,
              createdAt: task.createdAt,
              updatedAt: task.updatedAt,
            };

            const ownedTask = await tx.task.findFirst({
              where: { id: task.id, userId },
              select: { id: true },
            });
            if (ownedTask) {
              await tx.task.update({
                where: { id: task.id, userId },
                data: taskData,
              });
            } else {
              await tx.task.create({
                data: { id: task.id, userId, ...taskData },
              });
            }
          }

          for (const task of data.tasks) {
            await tx.task.update({
              where: { id: task.id, userId },
              data: {
                parentId: task.parentId,
                recurringTaskId: task.recurringTaskId,
                occurrenceDate: task.occurrenceDate,
                updatedAt: task.updatedAt,
              },
            });
          }

          // Completed entries are applied before the running entry so the
          // partial single-active-timer index never sees two active rows.
          const orderedTimeEntries = [...data.timeEntries].sort(
            (a, b) => Number(a.endAt === null) - Number(b.endAt === null),
          );

          for (const entry of orderedTimeEntries) {
            const entryData = {
              goalId: entry.goalId,
              taskId: entry.taskId,
              startAt: entry.startAt,
              endAt: entry.endAt,
              durationMinutes: entry.durationMinutes,
              accumulatedSeconds: entry.accumulatedSeconds ?? 0,
              runningSince: entry.runningSince ?? null,
              pausedAt: entry.pausedAt ?? null,
              plannedSeconds: entry.plannedSeconds ?? null,
              source: entry.source,
              activityDate: entry.activityDate,
              clientSessionId: entry.clientSessionId,
              note: entry.note,
              createdAt: entry.createdAt,
              updatedAt: entry.updatedAt,
            };

            const ownedEntry = await tx.timeEntry.findFirst({
              where: { id: entry.id, userId },
              select: { id: true },
            });
            if (ownedEntry) {
              await tx.timeEntry.update({
                where: { id: entry.id, userId },
                data: entryData,
              });
            } else {
              await tx.timeEntry.create({
                data: { id: entry.id, userId, ...entryData },
              });
            }
          }

          for (const schedule of data.schedules) {
            const scheduleData = {
              title: schedule.title,
              description: schedule.description,
              startAt: schedule.startAt,
              endAt: schedule.endAt,
              status: schedule.status,
              taskId: schedule.taskId,
              createdAt: schedule.createdAt,
              updatedAt: schedule.updatedAt,
            };

            const ownedSchedule = await tx.schedule.findFirst({
              where: { id: schedule.id, userId },
              select: { id: true },
            });
            if (ownedSchedule) {
              await tx.schedule.update({
                where: { id: schedule.id, userId },
                data: scheduleData,
              });
            } else {
              await tx.schedule.create({
                data: { id: schedule.id, userId, ...scheduleData },
              });
            }
          }

          const ownedSetting = await tx.setting.findUnique({
            where: { userId },
            select: { id: true },
          });
          if (ownedSetting) {
            await tx.setting.update({
              where: { userId },
              data: {
                theme: data.settings.theme,
                language: data.settings.language,
                year: data.settings.year,
              },
            });
          } else {
            await tx.setting.create({
              data: {
                userId,
                theme: data.settings.theme,
                language: data.settings.language,
                year: data.settings.year,
              },
            });
          }

          await reconcileAllUserCompletionCredits(tx, userId);

          const summary = {
            goals: countChanges(data.goals, existing.goalIds),
            milestones: countChanges(data.milestones, existing.milestoneIds),
            recurringTasks: countChanges(
              data.recurringTasks,
              existing.recurringTaskIds,
            ),
            tasks: countChanges(data.tasks, existing.taskIds),
            timeEntries: countChanges(data.timeEntries, existing.timeEntryIds),
            schedules: countChanges(data.schedules, existing.scheduleIds),
            settings: existing.hasSetting
              ? { created: 0, updated: 1 }
              : { created: 1, updated: 0 },
          };

          const totals = Object.values(summary).reduce<RestoreCount>(
            (accumulator, count) => ({
              created: accumulator.created + count.created,
              updated: accumulator.updated + count.updated,
            }),
            { created: 0, updated: 0 },
          );

          return {
            message: "Backup restored successfully. Existing records not in the backup were kept.",
            summary,
            totals,
          };
        },
        { maxWait: 5000, timeout: 60000 },
      );
    } catch (error) {
      if (isPrismaUniqueError(error)) {
        const target = String(error.meta?.target ?? "");

        if (/active|TimeEntry/i.test(target)) {
          throw new ConflictException(
            "Restore conflicts with the single active timer constraint. Stop the current timer and try again. No changes were made.",
          );
        }

        throw new ConflictException(
          "Restore conflicts with an existing unique value (for example a recurring occurrence). No changes were made.",
        );
      }

      throw error;
    }
  }
}
