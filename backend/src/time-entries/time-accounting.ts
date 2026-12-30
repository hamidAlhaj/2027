/**
 * Single authoritative source of truth for TimeEntry duration accounting.
 *
 * Used identically by:
 * - TimeEntriesService (create / pause / resume / stop / update / getDaily)
 * - GoalsService (getTimeSummary / getRoadmap)
 * - DashboardService (getSummary)
 *
 * Paused intervals are excluded strictly on the server:
 * - When paused (endAt === null && pausedAt !== null), elapsed time is frozen at accumulatedSeconds.
 * - When running (endAt === null && pausedAt === null), elapsed time is
 *   accumulatedSeconds + max(0, floor((now - (runningSince ?? startAt)) / 1000)).
 * - Legacy active rows (runningSince === null, pausedAt === null, accumulatedSeconds === 0)
 *   seamlessly fall back to startAt.
 */

export interface TimeEntryAccountingFields {
  startAt: Date;
  endAt: Date | null;
  durationMinutes: number | null;
  accumulatedSeconds?: number | null;
  runningSince?: Date | null;
  pausedAt?: Date | null;
  plannedSeconds?: number | null;
}

export function isEntryActive(
  entry: Pick<TimeEntryAccountingFields, "endAt">,
): boolean {
  return entry.endAt === null;
}

export function isEntryPaused(
  entry: Pick<TimeEntryAccountingFields, "endAt" | "pausedAt">,
): boolean {
  return entry.endAt === null && entry.pausedAt !== null && entry.pausedAt !== undefined;
}

export function getEntryElapsedSeconds(
  entry: TimeEntryAccountingFields,
  nowMs: number = Date.now(),
): number {
  const accumulated = Math.max(0, Math.floor(entry.accumulatedSeconds ?? 0));

  if (entry.endAt !== null) {
    if (accumulated > 0) {
      return accumulated;
    }
    return Math.max(0, Math.floor((entry.durationMinutes ?? 0) * 60));
  }

  let total: number;
  if (entry.pausedAt !== null && entry.pausedAt !== undefined) {
    // Frozen strictly at accumulatedSeconds; paused wall-clock time never counts.
    total = accumulated;
  } else {
    const segmentStart = entry.runningSince ?? entry.startAt;
    const segmentSeconds = Math.max(
      0,
      Math.floor((nowMs - segmentStart.getTime()) / 1000),
    );
    total = accumulated + segmentSeconds;
  }

  if (
    typeof entry.plannedSeconds === "number" &&
    Number.isFinite(entry.plannedSeconds) &&
    entry.plannedSeconds > 0
  ) {
    return Math.min(total, Math.floor(entry.plannedSeconds));
  }

  return total;
}

export function getEntryEffectiveMinutes(
  entry: TimeEntryAccountingFields,
  nowMs: number = Date.now(),
): number {
  if (entry.endAt !== null) {
    return Math.max(0, entry.durationMinutes ?? 0);
  }
  return Math.floor(getEntryElapsedSeconds(entry, nowMs) / 60);
}

export function computeDurationMinutesFromSeconds(seconds: number): number {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  // Completed entries always record a positive duration; partial minutes round up.
  return Math.max(1, Math.ceil(safeSeconds / 60));
}

export function computePausedTransition(
  entry: TimeEntryAccountingFields,
  now: Date = new Date(),
): {
  accumulatedSeconds: number;
  pausedAt: Date;
  runningSince: null;
} {
  if (isEntryPaused(entry) && entry.pausedAt) {
    return {
      accumulatedSeconds: Math.max(0, Math.floor(entry.accumulatedSeconds ?? 0)),
      pausedAt: entry.pausedAt,
      runningSince: null,
    };
  }

  return {
    accumulatedSeconds: getEntryElapsedSeconds(entry, now.getTime()),
    pausedAt: now,
    runningSince: null,
  };
}

export function computeResumedTransition(
  entry: TimeEntryAccountingFields,
  now: Date = new Date(),
): {
  accumulatedSeconds: number;
  pausedAt: null;
  runningSince: Date;
} {
  if (!isEntryPaused(entry)) {
    return {
      accumulatedSeconds: Math.max(0, Math.floor(entry.accumulatedSeconds ?? 0)),
      pausedAt: null,
      runningSince: entry.runningSince ?? entry.startAt,
    };
  }

  return {
    accumulatedSeconds: Math.max(0, Math.floor(entry.accumulatedSeconds ?? 0)),
    pausedAt: null,
    runningSince: now,
  };
}

export function computeStoppedTransition(
  entry: TimeEntryAccountingFields,
  now: Date = new Date(),
): {
  endAt: Date;
  durationMinutes: number;
  accumulatedSeconds: number;
  pausedAt: null;
  runningSince: null;
} {
  const focusedSeconds = getEntryElapsedSeconds(entry, now.getTime());
  const durationMinutes = computeDurationMinutesFromSeconds(focusedSeconds);
  const minEndMs = entry.startAt.getTime() + 1000;
  const endAt = new Date(Math.max(minEndMs, now.getTime()));

  return {
    endAt,
    durationMinutes,
    accumulatedSeconds: focusedSeconds,
    pausedAt: null,
    runningSince: null,
  };
}
