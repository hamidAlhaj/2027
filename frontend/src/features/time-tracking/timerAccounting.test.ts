import { describe, expect, it } from "vitest";

import { formatHours } from "../../lib/dates";
import {
  POMODORO_FOCUS_SECONDS,
  computeActiveTimerSnapshot,
} from "./timerAccounting";
import {
  NECK_Y,
  buildHourglassGrains,
  sampleGrainPosition,
} from "./hourglassPhysics";

const BASE = Date.parse("2027-02-01T10:00:00.000Z");
const iso = (offsetSec: number) => new Date(BASE + offsetSec * 1000).toISOString();

describe("timerAccounting (server-authoritative snapshot)", () => {
  it("1. tracks a running timer accurately from runningSince", () => {
    const entry = {
      startAt: iso(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 0,
      runningSince: iso(0),
      pausedAt: null,
      plannedSeconds: POMODORO_FOCUS_SECONDS,
      source: "POMODORO" as const,
    };

    const snap = computeActiveTimerSnapshot(entry, BASE + 300_000);
    expect(snap.isPaused).toBe(false);
    expect(snap.elapsedSeconds).toBe(300);
    expect(snap.remainingSeconds).toBe(1200);
    expect(snap.progress).toBeCloseTo(0.2, 5);
  });

  it("2. freezes elapsed time and hourglass progress while paused", () => {
    const pausedEntry = {
      startAt: iso(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 600,
      runningSince: null,
      pausedAt: iso(600),
      plannedSeconds: POMODORO_FOCUS_SECONDS,
      source: "POMODORO" as const,
    };

    // Even 30 minutes later, paused time does NOT advance.
    const snap = computeActiveTimerSnapshot(pausedEntry, BASE + 2400_000);
    expect(snap.isPaused).toBe(true);
    expect(snap.elapsedSeconds).toBe(600);
    expect(snap.remainingSeconds).toBe(900);
    expect(snap.progress).toBeCloseTo(0.4, 5);
  });

  it("3. resumes from previously accumulated duration without counting pause gap", () => {
    // Focused 10m (0..600s), paused 15m (600..1500s), resumed at 1500s, now at 1800s (5m later)
    const resumedEntry = {
      startAt: iso(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 600,
      runningSince: iso(1500),
      pausedAt: null,
      plannedSeconds: POMODORO_FOCUS_SECONDS,
      source: "POMODORO" as const,
    };

    const snap = computeActiveTimerSnapshot(resumedEntry, BASE + 1800_000);
    expect(snap.isPaused).toBe(false);
    expect(snap.elapsedSeconds).toBe(900);
    expect(snap.remainingSeconds).toBe(600);
    expect(snap.progress).toBeCloseTo(0.6, 5);
  });

  it("4. supports multiple pause/resume cycles accurately", () => {
    // Cycle 1: 4m focus (240s), Cycle 2: 6m focus (360s) -> accumulated 600s, Cycle 3 running 2m (120s)
    const entry = {
      startAt: iso(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 600,
      runningSince: iso(3600), // long wall-clock gap from pauses
      pausedAt: null,
      plannedSeconds: null,
      source: "TIMER" as const,
    };

    const snap = computeActiveTimerSnapshot(entry, BASE + 3720_000);
    expect(snap.mode).toBe("elapsed");
    expect(snap.elapsedSeconds).toBe(720);
  });

  it("5. clamps Pomodoro completion at 25 minutes and never exceeds 100%", () => {
    const entry = {
      startAt: iso(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 1400,
      runningSince: iso(2000),
      pausedAt: null,
      plannedSeconds: POMODORO_FOCUS_SECONDS,
      source: "POMODORO" as const,
    };

    const snap = computeActiveTimerSnapshot(entry, BASE + 2600_000);
    expect(snap.elapsedSeconds).toBe(POMODORO_FOCUS_SECONDS);
    expect(snap.remainingSeconds).toBe(0);
    expect(snap.progress).toBe(1);
    expect(snap.remainingRatio).toBe(0);
  });

  it("6. recovers paused and legacy active entries on refresh without localStorage", () => {
    const legacyActive = {
      startAt: iso(0),
      endAt: null,
      durationMinutes: null,
      source: "TIMER" as const,
    };

    const legacySnap = computeActiveTimerSnapshot(legacyActive, BASE + 180_000);
    expect(legacySnap.elapsedSeconds).toBe(180);
    expect(legacySnap.isPaused).toBe(false);

    const pausedServerEntry = {
      startAt: iso(0),
      endAt: null,
      durationMinutes: null,
      accumulatedSeconds: 450,
      runningSince: null,
      pausedAt: iso(450),
      plannedSeconds: 1200,
      source: "TIMER" as const,
    };

    const recovered = computeActiveTimerSnapshot(
      pausedServerEntry,
      BASE + 7200_000,
    );
    expect(recovered.mode).toBe("countdown");
    expect(recovered.isPaused).toBe(true);
    expect(recovered.elapsedSeconds).toBe(450);
    expect(recovered.remainingSeconds).toBe(750);
  });

  it("7. formats decimal goal remaining hours accurately (400h - 30m = 399.5h)", () => {
    const targetMinutes = 400 * 60;
    const loggedMinutes = 30;
    const remainingMinutes = targetMinutes - loggedMinutes;
    expect(formatHours(targetMinutes)).toBe("400h");
    expect(formatHours(loggedMinutes)).toBe("0.5h");
    expect(formatHours(remainingMinutes)).toBe("399.5h");
  });
});

describe("hourglassPhysics (Tomato supplied geometry)", () => {
  const grains = buildHourglassGrains(120, 202701);

  it("starts with all grains packed inside the top bulb at progress 0", () => {
    for (const grain of grains) {
      const pos = sampleGrainPosition(grain, 0);
      expect(pos.y).toBeLessThan(NECK_Y);
    }
  });

  it("freezes identical grain coordinates for identical progress values (pause)", () => {
    const firstPass = grains.map((grain) => sampleGrainPosition(grain, 0.42));
    const secondPass = grains.map((grain) => sampleGrainPosition(grain, 0.42));
    expect(secondPass).toEqual(firstPass);
  });

  it("completes with all grains settled inside the bottom bulb at progress 1", () => {
    for (const grain of grains) {
      const pos = sampleGrainPosition(grain, 1);
      expect(pos.y).toBeGreaterThan(NECK_Y);
    }
  });
});
