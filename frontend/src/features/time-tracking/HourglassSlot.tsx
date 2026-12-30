import { useEffect, useMemo, useRef } from "react";

import { Badge } from "../../components/ui/Badge";
import { useI18n } from "../i18n/I18nContext";
import {
  BOTTOM_BULB_PATH,
  BREAK_GRAIN_COLORS,
  FOCUS_GRAIN_COLORS,
  HOURGLASS_VIEW_HEIGHT,
  HOURGLASS_VIEW_WIDTH,
  TOP_BULB_PATH,
  buildHourglassGrains,
  sampleGrainPosition,
} from "./hourglassPhysics";
import "./Tomato.css";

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
  /** Remaining seconds for countdown / Pomodoro / break modes (or elapsed seconds in elapsed mode). */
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
 * Actual hourglass animation integrated from the supplied Tomato.jsx / Tomato.css assets.
 *
 * Uses the EXACT supplied SVG bulb paths, rim lines, shine highlights, sand palette,
 * fillContainer / buildConePile distribution, and gravity-compression fall trajectory,
 * rendered on a clipped high-DPI canvas for smooth 60fps performance across desktop and mobile.
 *
 * Strictly driven by props from the single TimeTracking timer state (zero internal timer).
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const grains = useMemo(() => buildHourglassGrains(), []);

  const clampedProgress = Math.max(0, Math.min(1, progress));
  const clampedRemaining = Math.max(0, Math.min(1, remainingRatio));
  const effectiveProgress =
    state === "completed"
      ? 1
      : state === "idle"
        ? 0
        : clampedProgress;
  const percent = Math.round(effectiveProgress * 100);
  const remainingPercent = Math.round(clampedRemaining * 100);

  // Draw the sand grains strictly from `effectiveProgress`.
  // Because no internal timer or GSAP clock runs here, pausing automatically freezes
  // every grain in place and resuming continues seamlessly from the exact same fraction.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = HOURGLASS_VIEW_WIDTH * dpr;
    const targetH = HOURGLASS_VIEW_HEIGHT * dpr;
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, HOURGLASS_VIEW_WIDTH, HOURGLASS_VIEW_HEIGHT);

    // Clip to the exact supplied glass interior silhouette (top bulb + neck + bottom bulb).
    const clipRegion = new Path2D();
    clipRegion.addPath(new Path2D(TOP_BULB_PATH));
    clipRegion.rect(80, 148, 40, 4);
    clipRegion.addPath(new Path2D(BOTTOM_BULB_PATH));
    ctx.clip(clipRegion);

    const palette = state === "break" ? BREAK_GRAIN_COLORS : FOCUS_GRAIN_COLORS;

    // Batch draw by color for fast 60fps mobile & desktop painting.
    for (let colorIdx = 0; colorIdx < palette.length; colorIdx++) {
      ctx.fillStyle = palette[colorIdx];
      ctx.beginPath();
      for (let i = colorIdx; i < grains.length; i += palette.length) {
        const grain = grains[i];
        const pos = sampleGrainPosition(grain, effectiveProgress);
        ctx.moveTo(pos.x + grain.radius, pos.y);
        ctx.arc(pos.x, pos.y, grain.radius, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    ctx.restore();
  }, [grains, effectiveProgress, state]);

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

  const modeLabel =
    mode === "pomodoro"
      ? state === "break"
        ? t("5 min break")
        : t("25 min focus")
      : mode === "countdown"
        ? `${Math.max(1, Math.round(totalSeconds / 60))}m ${t("countdown")}`
        : t("Elapsed timer");

  const ariaLabel = `${stateLabel} ${modeLabel} — ${formatClock(remainingSeconds)}${
    mode !== "elapsed" ? ` (${remainingPercent}% ${t("remaining")})` : ""
  }`;

  const glassTint =
    state === "break"
      ? "rgba(120, 195, 255, 0.14)"
      : "rgba(180, 220, 255, 0.10)";

  return (
    <div
      data-hourglass-slot="true"
      data-hourglass-engine="tomato-supplied"
      data-state={state}
      data-mode={mode}
      data-progress={effectiveProgress.toFixed(4)}
      data-remaining-ratio={clampedRemaining.toFixed(4)}
      className="tomato-wrapper rounded-xl border border-border bg-surface/80 p-4 sm:p-5"
      role="img"
      aria-label={ariaLabel}
    >
      <div className="tomato-stage">
        <canvas
          ref={canvasRef}
          className="tomato-canvas"
          aria-hidden="true"
        />
        <svg
          className="tomato-svg"
          viewBox="0 0 200 300"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <clipPath id="glass-interior-clip">
              <path d={TOP_BULB_PATH} />
              <rect x="80" y="148" width="40" height="4" />
              <path d={BOTTOM_BULB_PATH} />
            </clipPath>
          </defs>

          {/* Top glass bulb (exact supplied path) */}
          <path
            d={TOP_BULB_PATH}
            fill={glassTint}
            stroke="#888"
            strokeWidth="2.5"
          />

          {/* Bottom glass bulb (exact supplied path) */}
          <path
            d={BOTTOM_BULB_PATH}
            fill={glassTint}
            stroke="#888"
            strokeWidth="2.5"
          />

          {/* Rim lines */}
          <line
            x1="60"
            y1="20"
            x2="140"
            y2="20"
            stroke="#888"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="60"
            y1="280"
            x2="140"
            y2="280"
            stroke="#888"
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Glass shine highlights */}
          <path
            d="M 52 36 Q 24 72 20 108 Q 17 132 38 147"
            fill="none"
            stroke="rgba(255,255,255,0.35)"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M 48 158 Q 22 190 18 222 Q 15 252 42 272"
            fill="none"
            stroke="rgba(255,255,255,0.28)"
            strokeWidth="8"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge tone={tone}>{stateLabel}</Badge>
        <span className="text-xs font-medium text-text-muted">{modeLabel}</span>
      </div>

      <p className="tomato-timer-label text-text-primary">
        {formatClock(remainingSeconds)}
      </p>

      {mode !== "elapsed" ? (
        <p className="text-[11px] font-medium text-text-muted tabular-nums">
          {remainingPercent}% {t("remaining")} · {percent}% {t("elapsed")}
        </p>
      ) : null}
    </div>
  );
}
