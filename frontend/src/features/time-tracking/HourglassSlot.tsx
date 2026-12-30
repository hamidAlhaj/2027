import { Hourglass } from "lucide-react";

import { Badge } from "../../components/ui/Badge";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { useI18n } from "../i18n/I18nContext";

export type HourglassTimerState =
  | "idle"
  | "running"
  | "paused"
  | "completed"
  | "break";

export type HourglassTimerMode = "countdown" | "pomodoro" | "elapsed";

export interface HourglassSlotProps {
  /** Current state driven directly by the single TimeTracking timer state. */
  state: HourglassTimerState;
  /** Elapsed fraction in [0, 1]. Freezes on pause, resets to 0, reaches 1 on complete. */
  progress: number;
  /** Remaining fraction in [0, 1] for sand-level binding. */
  remainingRatio: number;
  /** Remaining seconds for countdown / Pomodoro / break modes. */
  remainingSeconds: number;
  /** Total duration in seconds for the current session. */
  totalSeconds: number;
  /** Active timer mode. */
  mode: HourglassTimerMode;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/**
 * Integration slot for the supplied hourglass animation assets.
 * Bound to the real timer progress without creating a second independent timer.
 * Replace the visual body below once the hourglass source files are provided.
 */
export function HourglassSlot({
  state,
  progress,
  remainingRatio,
  remainingSeconds,
  totalSeconds,
  mode,
}: HourglassSlotProps) {
  const { t } = useI18n();
  const clampedProgress = Math.max(0, Math.min(1, progress));
  const clampedRemaining = Math.max(0, Math.min(1, remainingRatio));
  const percent = Math.round(clampedProgress * 100);
  const remainingPercent = Math.round(clampedRemaining * 100);

  const tone =
    state === "break"
      ? "info"
      : state === "paused"
        ? "warning"
        : state === "completed"
          ? "success"
          : state === "running"
            ? "brand"
            : "neutral";

  const stateLabel =
    state === "running"
      ? t("Running")
      : state === "paused"
        ? t("Paused")
        : state === "completed"
          ? t("Completed")
          : state === "break"
            ? t("Break")
            : t("Ready");

  return (
    <div
      data-hourglass-slot="true"
      data-state={state}
      data-mode={mode}
      data-progress={clampedProgress.toFixed(4)}
      data-remaining-ratio={clampedRemaining.toFixed(4)}
      className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface/80 p-5 text-center"
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-soft text-brand">
        <Hourglass size={30} aria-hidden="true" />
      </div>

      <div className="mt-3 flex items-center gap-2">
        <Badge tone={tone}>{stateLabel}</Badge>
        <span className="text-xs font-medium text-text-muted">
          {mode === "pomodoro"
            ? state === "break"
              ? t("5 min break")
              : t("25 min focus")
            : mode === "countdown"
              ? `${Math.max(1, Math.round(totalSeconds / 60))}m ${t("countdown")}`
              : t("Elapsed timer")}
        </span>
      </div>

      <p className="mt-2 text-2xl font-semibold tabular-nums text-text-primary">
        {formatClock(remainingSeconds)}
      </p>

      {mode !== "elapsed" ? (
        <div className="mt-3 w-full max-w-[220px]">
          <ProgressBar
            value={percent}
            max={100}
            label={t("Session progress")}
            tone={state === "break" ? "info" : "brand"}
          />
          <p className="mt-1.5 text-[11px] text-text-muted tabular-nums">
            {remainingPercent}% {t("remaining")} · {percent}% {t("elapsed")}
          </p>
        </div>
      ) : null}

      <p className="mt-3 max-w-[240px] text-[11px] leading-relaxed text-text-muted">
        {t("Hourglass animation slot connected to live timer state. Waiting for the supplied animation source files.")}
      </p>
    </div>
  );
}
