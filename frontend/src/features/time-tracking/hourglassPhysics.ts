/**
 * Deterministic sand geometry & easing ported directly from the supplied Tomato.jsx.
 *
 * Original SVG viewBox: 200 x 300, neck centered at x=100, y=148..152.
 * All grain positions are pure functions of `progress` in [0, 1] so:
 * - There is NO second internal timer or GSAP clock drift.
 * - Pause freezes every single grain at its exact coordinates (including mid-fall).
 * - Resume continues seamlessly from the exact same fraction.
 * - Reset restores progress=0 (all sand packed in the top bulb).
 * - Completion finishes cleanly at progress=1 (all sand in the bottom cone pile).
 */

export const HOURGLASS_VIEW_WIDTH = 200;
export const HOURGLASS_VIEW_HEIGHT = 300;
export const NECK_X = 100;
export const NECK_Y = 150;

export const TOP_BULB_PATH =
  "M 62 20 L 138 20 Q 188 45 184 80 Q 176 133 120 148 L 80 148 Q 24 133 16 80 Q 12 45 62 20 Z";
export const BOTTOM_BULB_PATH =
  "M 80 152 L 120 152 Q 176 167 184 220 Q 188 255 138 280 L 62 280 Q 12 255 16 220 Q 24 167 80 152 Z";

// Emerald / neon-green focus sand palette (glowing 3D hourglass look)
export const FOCUS_GRAIN_COLORS = [
  "#128045",
  "#17a35a",
  "#22c96d",
  "#3ee88a",
  "#9dffc7",
] as const;

// Calm mint / sea-green break palette preserving the same glowing texture
export const BREAK_GRAIN_COLORS = [
  "#0f7a68",
  "#149c86",
  "#22c4aa",
  "#49e6c9",
  "#b6fff2",
] as const;

const MIN_GRAIN_RADIUS = 0.55;
const MAX_GRAIN_RADIUS = 1.15;
export const DEFAULT_GRAIN_COUNT = 7200;

export interface HourglassGrain {
  topX: number;
  topY: number;
  neckX: number;
  midX: number;
  midY: number;
  bottomX: number;
  bottomY: number;
  compressedX: number;
  radius: number;
  colorIndex: number;
  startFrac: number;
  topFallFrac: number;
  midFrac: number;
  dropFrac: number;
  landFrac: number;
  compressEndFrac: number;
}

/** Simple deterministic Mulberry32 PRNG so sand layout is identical across refreshes. */
function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Approximate curved half-width of the supplied top bulb for dense interior fill. */
function topBulbHalfWidth(y: number): number {
  if (y <= 80) {
    const t = Math.max(0, Math.min(1, (y - 20) / 60));
    return 38 + Math.sin(t * Math.PI * 0.5) * 46;
  }
  const t = Math.max(0, Math.min(1, (y - 80) / 68));
  return 84 - t * t * 64;
}

/** Approximate curved half-width of the supplied bottom bulb for dense interior fill. */
function bottomBulbHalfWidth(y: number): number {
  if (y <= 220) {
    const t = Math.max(0, Math.min(1, (y - 152) / 68));
    return 20 + Math.sqrt(t) * 64;
  }
  const t = Math.max(0, Math.min(1, (y - 220) / 60));
  return 84 - t * 46;
}

function easePower2In(t: number): number {
  return t * t;
}

function easePower1In(t: number): number {
  return t * t * 0.5 + t * 0.5;
}

function easePower2Out(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

function easeBounceOut(t: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) {
    const u = t - 1.5 / d1;
    return n1 * u * u + 0.75;
  }
  if (t < 2.5 / d1) {
    const u = t - 2.25 / d1;
    return n1 * u * u + 0.9375;
  }
  const u = t - 2.625 / d1;
  return n1 * u * u + 0.984375;
}

/**
 * Generates top starting positions (`fillContainer`) and bottom conical pile
 * (`buildConePile`) matching Tomato.jsx, combined with normalized timing windows.
 */
export function buildHourglassGrains(
  count: number = DEFAULT_GRAIN_COUNT,
  seed: number = 202701,
): HourglassGrain[] {
  const rand = createSeededRandom(seed);

  const topPositions: Array<{ x: number; y: number; radius: number }> = [];
  for (let i = 0; i < count; i++) {
    const finalY = 22 + rand() * 124; // [22, 146]
    const halfW = Math.max(2, topBulbHalfWidth(finalY) - 3);
    const finalX = NECK_X + (rand() * 2 - 1) * halfW;
    topPositions.push({
      x: finalX,
      y: finalY,
      radius: MIN_GRAIN_RADIUS + rand() * (MAX_GRAIN_RADIUS - MIN_GRAIN_RADIUS),
    });
  }
  // Smallest y drains first so the top sand surface drops downward matching gravity.
  topPositions.sort((a, b) => a.y - b.y);

  const slope = 0.28;
  const peakY = 156;
  const floorY = 278;
  const coneH = floorY - peakY;
  const bottomPositions: Array<{ x: number; y: number }> = [];

  for (let i = 0; i < count; i++) {
    const finalY = peakY + Math.sqrt(rand()) * coneH;
    const coneHalfW = (finalY - peakY) / slope;
    const glassHalfW = Math.max(2, bottomBulbHalfWidth(finalY) - 3);
    const halfW = Math.min(coneHalfW, glassHalfW);
    const finalX = NECK_X + (rand() * 2 - 1) * halfW;
    bottomPositions.push({ x: finalX, y: finalY });
  }
  // Cone wavefront ordering from center-floor outward and upward.
  bottomPositions.sort((a, b) => {
    const da = floorY - a.y + Math.abs(a.x - NECK_X) * slope;
    const db = floorY - b.y + Math.abs(b.x - NECK_X) * slope;
    return da - db;
  });

  // Normalized timing spans so progress in [0, 1] mirrors Tomato.jsx phases exactly
  const topFallMax = 0.032;
  const midFrac = 0.018;
  const dropFrac = 0.016;
  const landFrac = 0.01;
  const maxPerGrain = topFallMax + midFrac + dropFrac + landFrac;
  const fallSpan = Math.max(0.1, 1 - maxPerGrain);
  const denom = Math.max(1, count - 1);

  return topPositions.map((top, i) => {
    const bottom = bottomPositions[i];
    const startFrac = Math.max(0, Math.min(fallSpan, (i / denom) * fallSpan));
    const neckX = NECK_X + (rand() - 0.5) * 10;
    const midX = neckX + (rand() - 0.5) * 10;
    const midY = bottom.y - (bottom.y - NECK_Y) * (0.4 + rand() * 0.2);

    const dx = top.x - NECK_X;
    const dy = NECK_Y - top.y;
    const topFallFrac =
      0.008 +
      0.024 * Math.min(1, Math.sqrt(dx * dx + dy * dy) / Math.sqrt(84 * 84 + 130 * 130));

    // Gravity compression: deeper grains widen outward as weight builds above them.
    const depthFraction = 1 - i / denom;
    const glassFloorW = Math.max(2, bottomBulbHalfWidth(bottom.y) - 3);
    const rawCompressedX =
      bottom.x + (bottom.x - NECK_X) * 0.72 * depthFraction;
    const compressedX = Math.max(
      NECK_X - glassFloorW,
      Math.min(NECK_X + glassFloorW, rawCompressedX),
    );

    return {
      topX: top.x,
      topY: top.y,
      neckX,
      midX,
      midY: Math.min(bottom.y - 4, midY + 26),
      bottomX: bottom.x,
      bottomY: bottom.y,
      compressedX,
      radius: top.radius,
      colorIndex: i % FOCUS_GRAIN_COLORS.length,
      startFrac,
      topFallFrac,
      midFrac,
      dropFrac,
      landFrac,
      compressEndFrac: 1,
    };
  });
}

/** Pure trajectory sampler for one grain at normalized progress p in [0, 1]. */
export function sampleGrainPosition(
  grain: HourglassGrain,
  progress: number,
): { x: number; y: number } {
  const p = Math.max(0, Math.min(1, progress));

  if (p <= grain.startFrac) {
    return { x: grain.topX, y: grain.topY };
  }

  let t = p - grain.startFrac;

  // Phase 1: funnel from top bulb to neck
  if (t < grain.topFallFrac) {
    const e = easePower2In(t / grain.topFallFrac);
    return {
      x: grain.topX + (grain.neckX - grain.topX) * e,
      y: grain.topY + (NECK_Y - grain.topY) * e,
    };
  }
  t -= grain.topFallFrac;

  // Phase 2: drop through neck into middle chamber
  if (t < grain.midFrac) {
    const e = easePower1In(t / grain.midFrac);
    return {
      x: grain.neckX + (grain.midX - grain.neckX) * e,
      y: NECK_Y + (grain.midY - NECK_Y) * e,
    };
  }
  t -= grain.midFrac;

  // Phase 3: fall onto cone pile
  if (t < grain.dropFrac) {
    const e = easePower2In(t / grain.dropFrac);
    return {
      x: grain.midX + (grain.bottomX - grain.midX) * e,
      y: grain.midY + (grain.bottomY - 2 - grain.midY) * e,
    };
  }
  t -= grain.dropFrac;

  // Phase 4: bounce settle on cone surface
  if (t < grain.landFrac) {
    const e = easeBounceOut(t / grain.landFrac);
    return {
      x: grain.bottomX,
      y: grain.bottomY - 2 + e * 2,
    };
  }
  t -= grain.landFrac;

  // Phase 5: gradual gravity compression outward as upper grains accumulate
  const compressDuration = Math.max(
    0.0001,
    grain.compressEndFrac -
      (grain.startFrac +
        grain.topFallFrac +
        grain.midFrac +
        grain.dropFrac +
        grain.landFrac),
  );
  const e = easePower2Out(Math.min(1, t / compressDuration));
  return {
    x: grain.bottomX + (grain.compressedX - grain.bottomX) * e,
    y: grain.bottomY,
  };
}
