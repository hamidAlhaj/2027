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
 * Premium 3D emerald hourglass driven strictly by the single TimeTracking
 * timer state (zero internal clock):
 * - Particle physics are rendered on a clipped high-DPI canvas.
 * - Sand level and falling grains are pure functions of `progress`, so pause
 *   freezes every grain and resume continues from the exact same fraction.
 * - The glass, dark metallic frames, neon-green ring, reflections and flowing
 *   stream are layered SVG/CSS on top of the existing particle engine.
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
  const isBreak = state === "break";

  // Draw the sand grains strictly from `effectiveProgress`.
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

    // Clip to the exact glass interior silhouette (top bulb + neck + bottom bulb).
    const clipRegion = new Path2D();
    clipRegion.addPath(new Path2D(TOP_BULB_PATH));
    clipRegion.rect(80, 148, 40, 4);
    clipRegion.addPath(new Path2D(BOTTOM_BULB_PATH));
    ctx.clip(clipRegion);

    // Soft inner sand glow so the pile reads as luminous in both themes.
    const glowColor = isBreak
      ? "rgba(70, 230, 205, 0.22)"
      : "rgba(62, 255, 145, 0.24)";
    const topGlow = ctx.createRadialGradient(100, 108, 4, 100, 108, 84);
    topGlow.addColorStop(0, glowColor);
    topGlow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, HOURGLASS_VIEW_WIDTH, 152);

    const bottomGlow = ctx.createRadialGradient(100, 238, 6, 100, 238, 88);
    bottomGlow.addColorStop(0, glowColor);
    bottomGlow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bottomGlow;
    ctx.fillRect(0, 148, HOURGLASS_VIEW_WIDTH, 152);

    const palette = isBreak ? BREAK_GRAIN_COLORS : FOCUS_GRAIN_COLORS;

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
  }, [grains, effectiveProgress, isBreak]);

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
      ? isBreak
        ? t("5 min break")
        : t("25 min focus")
      : mode === "countdown"
        ? `${Math.max(1, Math.round(totalSeconds / 60))}m ${t("countdown")}`
        : t("Elapsed timer");

  const ariaLabel = `${stateLabel} ${modeLabel} - ${formatClock(remainingSeconds)}${
    mode !== "elapsed" ? ` (${remainingPercent}% ${t("remaining")})` : ""
  }`;

  const streamStart = isBreak ? "#9ffceb" : "#c8ffdc";
  const streamMid = isBreak ? "#3fe6c8" : "#39ff8f";
  const streamEnd = isBreak ? "#0c8f7b" : "#0f9b52";

  return (
    <div
      data-hourglass-slot="true"
      data-hourglass-engine="tomato-supplied"
      data-state={state}
      data-mode={mode}
      data-progress={effectiveProgress.toFixed(4)}
      data-remaining-ratio={clampedRemaining.toFixed(4)}
      className="hourglass-card"
      role="img"
      aria-label={ariaLabel}
    >
      <div className="hourglass-stage" data-state={state} data-mode={mode}>
        <div className="hourglass-aura" aria-hidden="true" />
        <div className="hourglass-orbit hourglass-orbit-one" aria-hidden="true" />
        <div className="hourglass-orbit hourglass-orbit-two" aria-hidden="true" />

        <div className="hourglass-glass-shell">
          <canvas
            ref={canvasRef}
            className={`hourglass-canvas ${isBreak ? "is-break" : "is-focus"}`}
            aria-hidden="true"
          />
        </div>

        <svg
          className="hourglass-stream"
          viewBox="0 0 200 300"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="hg-stream-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={streamStart} stopOpacity="0" />
              <stop offset="12%" stopColor={streamStart} stopOpacity="0.95" />
              <stop offset="55%" stopColor={streamMid} stopOpacity="0.95" />
              <stop offset="88%" stopColor={streamMid} stopOpacity="0.75" />
              <stop offset="100%" stopColor={streamEnd} stopOpacity="0" />
            </linearGradient>
          </defs>
          <line
            className="hourglass-stream-glow"
            x1="100"
            y1="150"
            x2="100"
            y2="264"
            stroke="url(#hg-stream-gradient)"
          />
          <line
            className="hourglass-stream-core"
            x1="100"
            y1="150"
            x2="100"
            y2="264"
            stroke="url(#hg-stream-gradient)"
          />
          <circle
            className="hourglass-stream-spark"
            cx="100"
            cy="152"
            r="2.6"
            fill={streamStart}
          />
        </svg>

        <svg
          className="hourglass-frame-svg"
          viewBox="0 0 200 320"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="hg-glass-fill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#dcffe9" stopOpacity="0.10" />
              <stop offset="45%" stopColor="#0e2419" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#b8ffd6" stopOpacity="0.08" />
            </linearGradient>
            <linearGradient id="hg-glass-stroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#9fe6bd" stopOpacity="0.55" />
              <stop offset="22%" stopColor="#e9fff2" stopOpacity="0.32" />
              <stop offset="52%" stopColor="#3f7359" stopOpacity="0.45" />
              <stop offset="78%" stopColor="#d6ffe6" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#79bd97" stopOpacity="0.5" />
            </linearGradient>
            <linearGradient id="hg-metal-body" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#050b08" />
              <stop offset="16%" stopColor="#2f3d35" />
              <stop offset="34%" stopColor="#7f948a" />
              <stop offset="50%" stopColor="#1b2822" />
              <stop offset="72%" stopColor="#3a4a41" />
              <stop offset="100%" stopColor="#050b08" />
            </linearGradient>
            <linearGradient id="hg-metal-cap" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#1d2822" />
              <stop offset="28%" stopColor="#6c8076" />
              <stop offset="52%" stopColor="#2b3831" />
              <stop offset="78%" stopColor="#93a89e" />
              <stop offset="100%" stopColor="#101813" />
            </linearGradient>
            <linearGradient id="hg-metal-edge" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#40534a" />
              <stop offset="50%" stopColor="#a4b8ae" />
              <stop offset="100%" stopColor="#2f3d35" />
            </linearGradient>
            <linearGradient id="hg-green-ring" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0c8a4b" />
              <stop offset="30%" stopColor="#4dff9b" />
              <stop offset="55%" stopColor="#d6ffe8" />
              <stop offset="80%" stopColor="#3cf58c" />
              <stop offset="100%" stopColor="#0a6f3d" />
            </linearGradient>
            <radialGradient id="hg-sand-aura" cx="50%" cy="60%" r="60%">
              <stop offset="0%" stopColor="#4dff9b" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#4dff9b" stopOpacity="0" />
            </radialGradient>
            <filter id="hg-glow-sm" x="-40%" y="-120%" width="180%" height="340%">
              <feGaussianBlur stdDeviation="1.6" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id="hg-glow-md" x="-60%" y="-120%" width="220%" height="340%">
              <feGaussianBlur stdDeviation="4" />
            </filter>
            <filter id="hg-glow-lg" x="-60%" y="-160%" width="220%" height="420%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
          </defs>

          {/* Ground shadow + emerald floor glow */}
          <ellipse
            cx="100"
            cy="310"
            rx="72"
            ry="8"
            fill="#020604"
            opacity="0.72"
            filter="url(#hg-glow-md)"
          />
          <ellipse
            cx="100"
            cy="306"
            rx="62"
            ry="6.5"
            fill="#2fe27f"
            opacity="0.32"
            filter="url(#hg-glow-md)"
          />

          {/* Transparent glass bulbs aligned 1:1 with the canvas physics */}
          <g transform="translate(0 10)">
            <ellipse
              cx="100"
              cy="250"
              rx="46"
              ry="26"
              fill="url(#hg-sand-aura)"
              className="hourglass-inner-aura"
            />
            <path
              d={TOP_BULB_PATH}
              fill="url(#hg-glass-fill)"
              stroke="url(#hg-glass-stroke)"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path
              d={BOTTOM_BULB_PATH}
              fill="url(#hg-glass-fill)"
              stroke="url(#hg-glass-stroke)"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />

            {/* Curved specular reflections */}
            <path
              d="M 55 38 Q 28 72 24 104 Q 21 128 42 145"
              fill="none"
              stroke="rgba(225,255,238,0.52)"
              strokeWidth="4.6"
              strokeLinecap="round"
              opacity="0.55"
            />
            <path
              d="M 50 164 Q 26 192 22 222 Q 19 250 44 270"
              fill="none"
              stroke="rgba(215,255,233,0.44)"
              strokeWidth="4"
              strokeLinecap="round"
              opacity="0.42"
            />
            <path
              d="M 146 40 Q 174 66 177 98"
              fill="none"
              stroke="rgba(190,255,222,0.26)"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M 150 170 Q 173 196 175 226"
              fill="none"
              stroke="rgba(190,255,222,0.2)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <ellipse
              cx="51"
              cy="62"
              rx="6.5"
              ry="15"
              transform="rotate(24 51 62)"
              fill="rgba(220,255,238,0.16)"
            />
            <ellipse
              cx="48"
              cy="196"
              rx="5.5"
              ry="13"
              transform="rotate(18 48 196)"
              fill="rgba(220,255,238,0.12)"
            />
            <ellipse
              cx="100"
              cy="150.5"
              rx="5"
              ry="1.8"
              fill="#e2ffef"
              opacity="0.55"
            />
          </g>

          {/* Bottom dark metallic frame with neon green ring */}
          <g>
            <path
              d="M 38 292 Q 38 286 100 286 Q 162 286 162 292 L 162 308 Q 162 316 100 316 Q 38 316 38 308 Z"
              fill="url(#hg-metal-body)"
              stroke="url(#hg-metal-edge)"
              strokeWidth="1"
            />
            <ellipse
              cx="100"
              cy="291"
              rx="62"
              ry="8.5"
              fill="url(#hg-metal-cap)"
            />
            <ellipse cx="100" cy="291" rx="50" ry="5.6" fill="#07100c" opacity="0.82" />
            <ellipse
              cx="100"
              cy="300"
              rx="61"
              ry="6.2"
              fill="none"
              stroke="url(#hg-green-ring)"
              strokeWidth="2.2"
              filter="url(#hg-glow-sm)"
            />
            <path
              d="M 39 307 Q 100 316 161 307"
              fill="none"
              stroke="url(#hg-green-ring)"
              strokeWidth="1.4"
              opacity="0.72"
              filter="url(#hg-glow-sm)"
            />
            <path
              d="M 46 294 Q 70 288 100 287"
              fill="none"
              stroke="rgba(255,255,255,0.34)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>

          {/* Top dark metallic frame with neon green ring */}
          <g>
            <ellipse cx="100" cy="29" rx="48" ry="6" fill="#030705" opacity="0.88" />
            <path
              d="M 38 8 Q 38 2 100 2 Q 162 2 162 8 L 162 23 Q 162 31 100 31 Q 38 31 38 23 Z"
              fill="url(#hg-metal-body)"
              stroke="url(#hg-metal-edge)"
              strokeWidth="1"
            />
            <ellipse
              cx="100"
              cy="8"
              rx="62"
              ry="8"
              fill="url(#hg-metal-cap)"
            />
            <ellipse cx="100" cy="8" rx="49" ry="5.2" fill="#0b1410" opacity="0.78" />
            <ellipse
              cx="100"
              cy="17"
              rx="61"
              ry="6.4"
              fill="none"
              stroke="url(#hg-green-ring)"
              strokeWidth="2.2"
              filter="url(#hg-glow-sm)"
            />
            <path
              d="M 39 23 Q 100 32 161 23"
              fill="none"
              stroke="url(#hg-green-ring)"
              strokeWidth="1.5"
              opacity="0.86"
              filter="url(#hg-glow-sm)"
            />
            <path
              d="M 45 12 Q 68 5 100 4"
              fill="none"
              stroke="rgba(255,255,255,0.4)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </g>
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Badge tone={tone}>{stateLabel}</Badge>
        <span className="hourglass-caption text-xs font-medium">{modeLabel}</span>
      </div>

      <p className="hourglass-timer-label">{formatClock(remainingSeconds)}</p>

      {mode !== "elapsed" ? (
        <p className="hourglass-caption text-[11px] font-medium tabular-nums">
          {remainingPercent}% {t("remaining")} · {percent}% {t("elapsed")}
        </p>
      ) : null}
    </div>
  );
}
