import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma, TimeEntrySource } from "@prisma/client";

import { PrismaService } from "../prisma/prisma.service";
import {
  acquireCompletionCreditLock,
  reconcileTaskCompletionCredit,
} from "../tasks/task-completion-credit";
import { CreateTimeEntryDto } from "./dto/create-time-entry.dto";
import { UpdateTimeEntryDto } from "./dto/update-time-entry.dto";
import {
  computeDurationMinutesFromSeconds,
  computePausedTransition,
  computeResumedTransition,
  computeStoppedTransition,
  getEntryEffectiveMinutes,
  getEntryElapsedSeconds,
  isEntryPaused,
} from "./time-accounting";

const GOAL_SUMMARY_SELECT = { id: true, title: true } as const;

const ENTRY_INCLUDE = {
  goal: { select: GOAL_SUMMARY_SELECT },
  task: {
    select: {
      id: true,
      title: true,
      status: true,
      goal: { select: GOAL_SUMMARY_SELECT },
      milestone: {
        select: {
          goal: { select: GOAL_SUMMARY_SELECT },
        },
      },
    },
  },
} satisfies Prisma.TimeEntryInclude;

const MAX_MANUAL_MINUTES = 24 * 60;

// Timer state transitions lock the row so concurrent pause/resume/stop calls
// from different devices apply exactly once in a deterministic order.
const TRANSITION_TRANSACTION_OPTIONS = {
  maxWait: 15_000,
  timeout: 30_000,
} as const;

@Injectable()
export class TimeEntriesService {
  constructor(private readonly prisma: PrismaService) {}

  private async lockEntryForTransition(
    tx: Prisma.TransactionClient,
    userId: string,
    id: string,
  ) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "TimeEntry"
      WHERE "id" = ${id} AND "userId" = ${userId}
      FOR UPDATE
    `;

    if (rows.length === 0) {
      throw new NotFoundException("Time entry not found");
    }

    return tx.timeEntry.findFirstOrThrow({
      where: { id, userId },
      include: ENTRY_INCLUDE,
    });
  }

  private calculateDuration(startAt: Date, endAt: Date): number {
    const difference = endAt.getTime() - startAt.getTime();

    if (
      Number.isNaN(startAt.getTime()) ||
      Number.isNaN(endAt.getTime()) ||
      difference <= 0
    ) {
      throw new BadRequestException("endAt must be after startAt");
    }

    // Completed entries must have a positive duration; round partial minutes up.
    return Math.max(1, Math.ceil(difference / 60000));
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    );
  }

  private activeTimerConflictError() {
    return new BadRequestException(
      "Another time entry is already running. Stop it first.",
    );
  }

  private parseActivityDate(value: string): Date {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

    if (!match) {
      throw new BadRequestException(
        "activityDate must use the YYYY-MM-DD format",
      );
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));

    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      throw new BadRequestException("Invalid activityDate");
    }

    return date;
  }

  private validateManualDuration(durationMinutes: number | undefined): number {
    if (
      durationMinutes === undefined ||
      !Number.isInteger(durationMinutes) ||
      durationMinutes < 1 ||
      durationMinutes > MAX_MANUAL_MINUTES
    ) {
      throw new BadRequestException(
        `durationMinutes must be between 1 and ${MAX_MANUAL_MINUTES}`,
      );
    }

    return durationMinutes;
  }

  private async validateGoal(userId: string, goalId: string) {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, userId },
      select: { id: true },
    });

    if (!goal) {
      throw new NotFoundException("Goal not found");
    }
  }

  private async resolveGoalAndTask(
    userId: string,
    taskIdInput: string | null,
    goalIdInput: string | null,
    options: { enforceGoalMatch?: boolean } = {},
  ): Promise<{ taskId: string | null; goalId: string | null }> {
    const taskId = taskIdInput || null;
    const requestedGoalId = goalIdInput || null;
    let resolvedGoalId = requestedGoalId;
    let taskGoalId: string | null = null;

    if (requestedGoalId) {
      await this.validateGoal(userId, requestedGoalId);
    }

    if (taskId) {
      const task = await this.prisma.task.findFirst({
        where: { id: taskId, userId },
        select: {
          id: true,
          goalId: true,
          milestone: { select: { goalId: true } },
        },
      });

      if (!task) {
        throw new NotFoundException("Task not found");
      }

      taskGoalId = task.goalId ?? task.milestone?.goalId ?? null;
    }

    if (
      requestedGoalId &&
      taskGoalId &&
      requestedGoalId !== taskGoalId &&
      options.enforceGoalMatch !== false
    ) {
      throw new BadRequestException(
        "Task does not belong to the selected goal",
      );
    }

    if (!resolvedGoalId && taskGoalId) {
      resolvedGoalId = taskGoalId;
    }

    return { taskId, goalId: resolvedGoalId };
  }

  private async findExistingSession(
    userId: string,
    clientSessionId: string,
  ) {
    return this.prisma.timeEntry.findFirst({
      where: { userId, clientSessionId },
      include: ENTRY_INCLUDE,
    });
  }

  async create(userId: string, dto: CreateTimeEntryDto) {
    const clientSessionId = dto.clientSessionId?.trim() || null;

    if (clientSessionId) {
      const existing = await this.findExistingSession(
        userId,
        clientSessionId,
      );

      if (existing) {
        return existing;
      }
    }

    let startAt: Date;
    let endAt: Date | null;
    let durationMinutes: number | null;
    let activityDate: Date | null;
    let source: TimeEntrySource;

    if (dto.durationMinutes !== undefined || dto.activityDate !== undefined) {
      if (!dto.activityDate) {
        throw new BadRequestException(
          "activityDate is required for manual entries",
        );
      }

      const duration = this.validateManualDuration(dto.durationMinutes);
      const day = this.parseActivityDate(dto.activityDate);
      startAt = new Date(day.getTime() + 12 * 60 * 60 * 1000);
      endAt = new Date(startAt.getTime() + duration * 60 * 1000);
      durationMinutes = duration;
      activityDate = day;
      source = dto.source ?? TimeEntrySource.MANUAL;
    } else {
      if (!dto.startAt) {
        throw new BadRequestException(
          "startAt is required when durationMinutes is not provided",
        );
      }

      startAt = new Date(dto.startAt);

      if (Number.isNaN(startAt.getTime())) {
        throw new BadRequestException("Invalid startAt");
      }

      endAt = dto.endAt ? new Date(dto.endAt) : null;

      if (endAt && (Number.isNaN(endAt.getTime()) || endAt <= startAt)) {
        throw new BadRequestException("endAt must be after startAt");
      }

      durationMinutes = endAt ? this.calculateDuration(startAt, endAt) : null;
      activityDate = null;
      source =
        dto.source ?? (endAt ? TimeEntrySource.MANUAL : TimeEntrySource.TIMER);
    }

    const { taskId, goalId } = await this.resolveGoalAndTask(
      userId,
      dto.taskId ?? null,
      dto.goalId ?? null,
    );

    if (
      (dto.durationMinutes !== undefined || dto.activityDate !== undefined) &&
      !goalId
    ) {
      throw new BadRequestException(
        "A goal is required for manually recorded time",
      );
    }

    if (!endAt) {
      const activeEntry = await this.prisma.timeEntry.findFirst({
        where: { userId, endAt: null },
        select: { id: true },
      });

      if (activeEntry) {
        throw this.activeTimerConflictError();
      }
    }

    const isActive = endAt === null;
    const accumulatedSeconds = isActive
      ? 0
      : (durationMinutes ?? 0) * 60;
    const runningSince = isActive ? startAt : null;
    const pausedAt = null;
    const plannedSeconds =
      isActive && dto.plannedSeconds ? dto.plannedSeconds : null;

    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.timeEntry.create({
          data: {
            userId,
            goalId,
            taskId,
            startAt,
            endAt,
            durationMinutes,
            accumulatedSeconds,
            runningSince,
            pausedAt,
            plannedSeconds,
            source,
            activityDate,
            clientSessionId,
            note: dto.note ?? null,
          },
          include: ENTRY_INCLUDE,
        });

        if (created.taskId && created.endAt !== null) {
          await acquireCompletionCreditLock(tx, userId);
          await reconcileTaskCompletionCredit(tx, userId, created.taskId);
        }

        return created;
      }, TRANSITION_TRANSACTION_OPTIONS);
    } catch (error) {
      if (clientSessionId) {
        const existing = await this.findExistingSession(
          userId,
          clientSessionId,
        );

        if (existing) {
          return existing;
        }
      }

      if (!endAt && this.isUniqueConstraintError(error)) {
        throw this.activeTimerConflictError();
      }

      throw error;
    }
  }

  async findAll(
    userId: string,
    filters: {
      taskId?: string;
      goalId?: string;
      from?: string;
      to?: string;
      active?: string;
      source?: TimeEntrySource;
    },
  ) {
    const where: Prisma.TimeEntryWhereInput = { userId };

    if (filters.source) {
      if (!Object.values(TimeEntrySource).includes(filters.source)) {
        throw new BadRequestException("Invalid time entry source");
      }
      where.source = filters.source;
    }

    if (filters.taskId) {
      const task = await this.prisma.task.findFirst({
        where: { id: filters.taskId, userId },
        select: { id: true },
      });

      if (!task) {
        throw new NotFoundException("Task not found");
      }

      where.taskId = filters.taskId;
    }

    if (filters.goalId) {
      await this.validateGoal(userId, filters.goalId);
      where.goalId = filters.goalId;
    }

    if (filters.from || filters.to) {
      where.startAt = {};

      if (filters.from) {
        const from = new Date(filters.from);

        if (Number.isNaN(from.getTime())) {
          throw new BadRequestException("Invalid from date");
        }

        where.startAt.gte = from;
      }

      if (filters.to) {
        const to = new Date(filters.to);

        if (Number.isNaN(to.getTime())) {
          throw new BadRequestException("Invalid to date");
        }

        where.startAt.lte = to;
      }

      if (
        where.startAt.gte &&
        where.startAt.lte &&
        where.startAt.gte > where.startAt.lte
      ) {
        throw new BadRequestException("from must be before to");
      }
    }

    if (filters.active === "true") {
      where.endAt = null;
    }

    return this.prisma.timeEntry.findMany({
      where,
      orderBy: { startAt: "desc" },
      include: ENTRY_INCLUDE,
    });
  }

  async getDaily(
    userId: string,
    dateValue?: string,
    tzOffsetMinutesValue?: string,
  ) {
    const date = (dateValue || new Date().toISOString().slice(0, 10)).trim();
    const dayStart = this.parseActivityDate(date);

    let tzOffsetMinutes = 0;
    if (tzOffsetMinutesValue !== undefined && tzOffsetMinutesValue !== "") {
      tzOffsetMinutes = Number(tzOffsetMinutesValue);

      if (
        !Number.isFinite(tzOffsetMinutes) ||
        Math.abs(tzOffsetMinutes) > 14 * 60
      ) {
        throw new BadRequestException("Invalid tzOffsetMinutes");
      }
    }

    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    const localDayStart = new Date(
      dayStart.getTime() + tzOffsetMinutes * 60 * 1000,
    );
    const localDayEnd = new Date(localDayStart.getTime() + 24 * 60 * 60 * 1000);

    const entries = await this.prisma.timeEntry.findMany({
      where: {
        userId,
        OR: [
          { activityDate: { gte: dayStart, lt: dayEnd } },
          {
            activityDate: null,
            startAt: { gte: localDayStart, lt: localDayEnd },
          },
        ],
      },
      orderBy: { startAt: "desc" },
      include: ENTRY_INCLUDE,
    });

    const nowMs = Date.now();
    let completedMinutes = 0;
    let activeMinutes = 0;
    const byGoalMap = new Map<
      string,
      {
        goalId: string | null;
        goalTitle: string | null;
        totalMinutes: number;
        entryCount: number;
      }
    >();

    const mappedEntries = entries.map((entry) => {
      const isRunning = entry.endAt === null && !isEntryPaused(entry);
      const isPaused = isEntryPaused(entry);
      const isActive = entry.endAt === null;
      const elapsedSeconds = isActive
        ? getEntryElapsedSeconds(entry, nowMs)
        : null;
      const elapsedMinutes = isActive
        ? getEntryEffectiveMinutes(entry, nowMs)
        : 0;
      const minutes = isActive
        ? elapsedMinutes
        : (entry.durationMinutes ?? 0);
      const effectiveGoal =
        entry.goal ??
        entry.task?.goal ??
        entry.task?.milestone?.goal ??
        null;

      if (isActive) {
        activeMinutes += elapsedMinutes;
      } else {
        completedMinutes += minutes;
      }

      const bucketKey = effectiveGoal?.id ?? "__none__";
      const bucket = byGoalMap.get(bucketKey) ?? {
        goalId: effectiveGoal?.id ?? null,
        goalTitle: effectiveGoal?.title ?? null,
        totalMinutes: 0,
        entryCount: 0,
      };
      bucket.totalMinutes += minutes;
      bucket.entryCount += 1;
      byGoalMap.set(bucketKey, bucket);

      return {
        ...entry,
        goal: effectiveGoal,
        isRunning,
        isPaused,
        elapsedSeconds,
        elapsedMinutes: isActive ? elapsedMinutes : null,
        minutes,
      };
    });

    const byGoal = Array.from(byGoalMap.values()).sort(
      (a, b) =>
        b.totalMinutes - a.totalMinutes ||
        (a.goalTitle ?? "").localeCompare(b.goalTitle ?? ""),
    );

    return {
      date,
      totalMinutes: completedMinutes + activeMinutes,
      completedMinutes,
      activeMinutes,
      entries: mappedEntries,
      byGoal,
    };
  }

  async findOne(userId: string, id: string) {
    const entry = await this.prisma.timeEntry.findFirst({
      where: { id, userId },
      include: {
        goal: { select: GOAL_SUMMARY_SELECT },
        task: true,
      },
    });

    if (!entry) {
      throw new NotFoundException("Time entry not found");
    }

    return entry;
  }

  async update(userId: string, id: string, dto: UpdateTimeEntryDto) {
    const existing = await this.prisma.timeEntry.findFirst({
      where: { id, userId },
    });

    if (!existing) {
      throw new NotFoundException("Time entry not found");
    }

    const manualMode =
      dto.durationMinutes !== undefined || dto.activityDate !== undefined;

    let startAt: Date;
    let endAt: Date | null;
    let durationMinutes: number | null;
    let activityDate: Date | null;
    let source: TimeEntrySource;

    if (manualMode) {
      const duration = this.validateManualDuration(
        dto.durationMinutes ?? existing.durationMinutes ?? undefined,
      );
      const dateValue =
        dto.activityDate ??
        (existing.activityDate
          ? existing.activityDate.toISOString().slice(0, 10)
          : null);

      if (!dateValue) {
        throw new BadRequestException(
          "activityDate is required for manual entries",
        );
      }

      const day = this.parseActivityDate(dateValue);
      startAt = new Date(day.getTime() + 12 * 60 * 60 * 1000);
      endAt = new Date(startAt.getTime() + duration * 60 * 1000);
      durationMinutes = duration;
      activityDate = day;
      source = dto.source ?? existing.source;
    } else {
      startAt =
        dto.startAt !== undefined ? new Date(dto.startAt) : existing.startAt;

      if (Number.isNaN(startAt.getTime())) {
        throw new BadRequestException("Invalid startAt");
      }

      endAt =
        dto.endAt !== undefined
          ? dto.endAt
            ? new Date(dto.endAt)
            : null
          : existing.endAt;

      if (endAt && (Number.isNaN(endAt.getTime()) || endAt <= startAt)) {
        throw new BadRequestException("endAt must be after startAt");
      }

      durationMinutes = endAt
        ? this.calculateDuration(startAt, endAt)
        : null;
      const timeChanged =
        dto.startAt !== undefined || dto.endAt !== undefined;
      activityDate = timeChanged ? null : existing.activityDate;
      source = dto.source ?? existing.source;
    }

    const taskIdInput =
      dto.taskId !== undefined ? dto.taskId : existing.taskId;
    const goalIdInput =
      dto.goalId !== undefined ? dto.goalId : existing.goalId;

    const { taskId, goalId } = await this.resolveGoalAndTask(
      userId,
      taskIdInput,
      goalIdInput,
      {
        enforceGoalMatch:
          dto.taskId !== undefined || dto.goalId !== undefined,
      },
    );

    if ((manualMode || existing.activityDate !== null) && !goalId) {
      throw new BadRequestException(
        "A goal is required for manually recorded time",
      );
    }

    if (endAt === null && existing.endAt !== null) {
      const activeEntry = await this.prisma.timeEntry.findFirst({
        where: {
          userId,
          endAt: null,
          id: { not: id },
        },
        select: { id: true },
      });

      if (activeEntry) {
        throw this.activeTimerConflictError();
      }
    }

    let accumulatedSeconds = existing.accumulatedSeconds ?? 0;
    let runningSince: Date | null = existing.runningSince ?? null;
    let pausedAt: Date | null = existing.pausedAt ?? null;
    const plannedSeconds =
      dto.plannedSeconds !== undefined
        ? dto.plannedSeconds
        : (existing.plannedSeconds ?? null);

    if (manualMode) {
      accumulatedSeconds = (durationMinutes ?? 0) * 60;
      runningSince = null;
      pausedAt = null;
    } else if (endAt === null && existing.endAt !== null) {
      // Reactivating an entry resets paused/accumulated tracking state.
      accumulatedSeconds = 0;
      runningSince = startAt;
      pausedAt = null;
    } else if (
      endAt !== null &&
      existing.endAt === null &&
      (existing.pausedAt !== null ||
        existing.runningSince !== null ||
        (existing.accumulatedSeconds ?? 0) > 0)
    ) {
      // Stopping an active pause-aware timer via PATCH must never count paused intervals.
      const focusedSeconds = getEntryElapsedSeconds(existing, endAt.getTime());
      durationMinutes = computeDurationMinutesFromSeconds(focusedSeconds);
      accumulatedSeconds = focusedSeconds;
      runningSince = null;
      pausedAt = null;
    } else if (endAt !== null) {
      accumulatedSeconds = (durationMinutes ?? 0) * 60;
      runningSince = null;
      pausedAt = null;
    } else if (dto.startAt !== undefined && pausedAt === null) {
      runningSince = startAt;
    }

    const affectedTaskIds = Array.from(
      new Set(
        [existing.taskId, taskId].filter(
          (value): value is string => Boolean(value),
        ),
      ),
    );

    try {
      return await this.prisma.$transaction(async (tx) => {
        const updated = await tx.timeEntry.update({
          where: { id, userId },
          data: {
            startAt,
            endAt,
            durationMinutes,
            accumulatedSeconds,
            runningSince,
            pausedAt,
            plannedSeconds,
            activityDate,
            goalId,
            taskId,
            source,
            ...(dto.note !== undefined && { note: dto.note }),
          },
          include: ENTRY_INCLUDE,
        });

        if (affectedTaskIds.length > 0) {
          await acquireCompletionCreditLock(tx, userId);
          for (const affectedTaskId of affectedTaskIds) {
            await reconcileTaskCompletionCredit(tx, userId, affectedTaskId);
          }
        }

        return updated;
      }, TRANSITION_TRANSACTION_OPTIONS);
    } catch (error) {
      if (endAt === null && this.isUniqueConstraintError(error)) {
        throw this.activeTimerConflictError();
      }

      throw error;
    }
  }

  async pause(userId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await this.lockEntryForTransition(tx, userId, id);

      if (existing.endAt !== null) {
        throw new BadRequestException("Cannot pause a completed time entry");
      }

      // Idempotent: if already paused, return current frozen entry without double counting.
      if (isEntryPaused(existing)) {
        return existing;
      }

      const next = computePausedTransition(existing, new Date());

      return tx.timeEntry.update({
        where: { id, userId },
        data: {
          accumulatedSeconds: next.accumulatedSeconds,
          pausedAt: next.pausedAt,
          runningSince: next.runningSince,
        },
        include: ENTRY_INCLUDE,
      });
    }, TRANSITION_TRANSACTION_OPTIONS);
  }

  async resume(userId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await this.lockEntryForTransition(tx, userId, id);

      if (existing.endAt !== null) {
        throw new BadRequestException("Cannot resume a completed time entry");
      }

      // Idempotent: if already running, keep the active segment untouched.
      if (!isEntryPaused(existing)) {
        return existing;
      }

      const next = computeResumedTransition(existing, new Date());

      return tx.timeEntry.update({
        where: { id, userId },
        data: {
          accumulatedSeconds: next.accumulatedSeconds,
          pausedAt: next.pausedAt,
          runningSince: next.runningSince,
        },
        include: ENTRY_INCLUDE,
      });
    }, TRANSITION_TRANSACTION_OPTIONS);
  }

  async stop(userId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const existing = await this.lockEntryForTransition(tx, userId, id);

      // Idempotent: stopping an already completed entry returns it without creating duplicates.
      if (existing.endAt !== null) {
        return existing;
      }

      const next = computeStoppedTransition(existing, new Date());

      const stopped = await tx.timeEntry.update({
        where: { id, userId },
        data: {
          endAt: next.endAt,
          durationMinutes: next.durationMinutes,
          accumulatedSeconds: next.accumulatedSeconds,
          pausedAt: next.pausedAt,
          runningSince: next.runningSince,
        },
        include: ENTRY_INCLUDE,
      });

      if (stopped.taskId) {
        await acquireCompletionCreditLock(tx, userId);
        await reconcileTaskCompletionCredit(tx, userId, stopped.taskId);
      }

      return stopped;
    }, TRANSITION_TRANSACTION_OPTIONS);
  }

  async remove(userId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const entry = await tx.timeEntry.findFirst({
        where: { id, userId },
        select: { id: true, taskId: true },
      });

      if (!entry) {
        throw new NotFoundException("Time entry not found");
      }

      await tx.timeEntry.delete({ where: { id, userId } });

      if (entry.taskId) {
        await acquireCompletionCreditLock(tx, userId);
        await reconcileTaskCompletionCredit(tx, userId, entry.taskId);
      }

      return {
        message: "Time entry deleted successfully",
        id,
      };
    }, TRANSITION_TRANSACTION_OPTIONS);
  }
}
