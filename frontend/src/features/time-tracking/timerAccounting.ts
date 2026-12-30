import type { TimeEntry } from "../../types/api";
import type { HourglassTimerMode } from "./HourglassSlot";

export const POMODORO_FOCUS_SECONDS = 25 * 60;
export const POMODORO_BREAK_SECONDS = 5 * 60;
export const DEFAULT_COUNTDOWN_MINUTES = 25;
export const ELAPSED_HOURGLASS_CYCLE_SECONDS = 60;

export interface ActiveTimerSnapshot {
  mode: HourglassTimerMode;
  isPaused: boolean;
  elapsedSeconds: number;
  elapsedExactSeconds: number;
  totalSeconds: number;
  remainingSeconds: number;
  progress: number;
  remainingRatio: number;
}

export function isTimeEntryPaused(
  entry: Pick<TimeEntry, "endAt" | "pausedAt">,
): boolean {
  return entry.endAt === null && entry.pausedAt !== null && entry.pausedAt !== undefined;
}

export function deriveTimerModeFromEntry(
  entry: Pick<TimeEntry, "source" | "plannedSeconds">,
): HourglassTimerMode {
  if (entry.source === "POMODORO") return "pomodoro";
  if (typeof entry.plannedSeconds === "number" && entry.plannedSeconds > 0) {
    return "countdown";
  }
  return "elapsed";
}

/**
 * Computes live focused seconds & hourglass progress strictly from the
 * server-authoritative TimeEntry record (never from localStorage).
 */
export function computeActiveTimerSnapshot(
  entry: Pick<
    TimeEntry,
    | "startAt"
    | "endAt"
    | "durationMinutes"
    | "accumulatedSeconds"
    | "runningSince"
    | "pausedAt"
    | "plannedSeconds"
    | "source"
  >,
  nowMs: number,
): ActiveTimerSnapshot {
  const mode = deriveTimerModeFromEntry(entry);
  const isPaused = isTimeEntryPaused(entry);
  const accumulated = Math.max(0, Number(entry.accumulatedSeconds ?? 0));

  let exactElapsed = accumulated;
  if (entry.endAt !== null) {
    exactElapsed =
      accumulated > 0
        ? accumulated
        : Math.max(0, (entry.durationMinutes ?? 0) * 60);
  } else if (!isPaused) {
    const anchorIso = entry.runningSince ?? entry.startAt;
    const anchorMs = new Date(anchorIso).getTime();
    if (Number.isFinite(anchorMs)) {
      exactElapsed = accumulated + Math.max(0, (nowMs - anchorMs) / 1000);
    }
  }

  const totalSeconds =
    mode === "pomodoro"
      ? entry.plannedSeconds && entry.plannedSeconds > 0
        ? entry.plannedSeconds
        : POMODORO_FOCUS_SECONDS
      : mode === "countdown"
        ? entry.plannedSeconds && entry.plannedSeconds > 0
          ? entry.plannedSeconds
          : 0
        : 0;

  if (totalSeconds > 0) {
    exactElapsed = Math.min(exactElapsed, totalSeconds);
  }

  const elapsedSeconds = Math.max(0, Math.floor(exactElapsed));

  if (mode === "elapsed") {
    // Visual sand loop freezes cleanly on pause and shows steady flow while running.
    const cycleProgress =
      (exactElapsed % ELAPSED_HOURGLASS_CYCLE_SECONDS) /
      ELAPSED_HOURGLASS_CYCLE_SECONDS;
    return {
      mode,
      isPaused,
      elapsedSeconds,
      elapsedExactSeconds: exactElapsed,
      totalSeconds: ELAPSED_HOURGLASS_CYCLE_SECONDS,
      remainingSeconds: elapsedSeconds,
      progress: Math.max(0, Math.min(1, cycleProgress)),
      remainingRatio: Math.max(0, Math.min(1, 1 - cycleProgress)),
    };
  }

  const progress =
    totalSeconds > 0 ? Math.max(0, Math.min(1, exactElapsed / totalSeconds)) : 0;
  const remainingSeconds = Math.max(0, Math.ceil(totalSeconds - exactElapsed));

  return {
    mode,
    isPaused,
    elapsedSeconds,
    elapsedExactSeconds: exactElapsed,
    totalSeconds,
    remainingSeconds,
    progress,
    remainingRatio: Math.max(0, Math.min(1, 1 - progress)),
  };
}
