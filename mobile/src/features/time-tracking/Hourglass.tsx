import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";

import {
  BREAK_GRAIN_COLORS,
  FOCUS_GRAIN_COLORS,
  bottomBulbHalfWidth,
  buildHourglassGrains,
  sampleGrainPosition,
  topBulbHalfWidth,
} from "../../lib/hourglassPhysics";
import { useI18n } from "../i18n/I18nContext";

export type HourglassTimerState =
  | "idle"
  | "running"
  | "paused"
  | "completed"
  | "break";

export type HourglassTimerMode = "countdown" | "pomodoro" | "elapsed";

export interface HourglassProps {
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
  /** Optional palette override so a paused break keeps its mint colour. */
  sessionKind?: "focus" | "break";
}

const TOP_ROW_COUNT = 16;
const BOTTOM_ROW_COUNT = 14;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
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
 * Native emerald hourglass driven strictly by the server-authoritative timer
 * state passed from TimeTrackingScreen (zero internal clock):
 * - Sand body rows + grain particles are pure functions of `progress`, so
 *   pause freezes every grain and resume continues from the exact fraction.
 * - Glass bulbs, dark metallic frames, neon ring, reflections, flowing stream
 *   and emerald aura are built with lightweight RN Views + native-driver
 *   Animated loops that only run while focus/break sessions are active.
 */
export function Hourglass({
  state,
  progress,
  remainingRatio,
  remainingSeconds,
  totalSeconds,
  mode,
  sessionKind,
}: HourglassProps) {
  const { t } = useI18n();
  const { width: windowWidth } = useWindowDimensions();
  const grains = useMemo(() => buildHourglassGrains(), []);

  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch(() => undefined);
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => setReduceMotion(enabled),
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  const clampedProgress = clamp01(progress);
  const clampedRemaining = clamp01(remainingRatio);
  const effectiveProgress =
    state === "completed"
      ? 1
      : state === "idle"
        ? 0
        : clampedProgress;
  const percent = Math.round(effectiveProgress * 100);
  const remainingPercent = Math.round(clampedRemaining * 100);

  const isBreak = sessionKind === "break" || state === "break";
  const isMotionActive =
    (state === "running" || state === "break") && !reduceMotion;
  const showStream = state !== "idle" && state !== "completed";
  const palette = isBreak ? BREAK_GRAIN_COLORS : FOCUS_GRAIN_COLORS;

  // Responsive stage: fixed 200 x 320 logical grid scaled to the device width.
  const stageWidth = Math.max(168, Math.min(238, windowWidth * 0.64));
  const u = stageWidth / 200;
  const stageHeight = 320 * u;

  const topRows = useMemo(
    () =>
      Array.from({ length: TOP_ROW_COUNT }, (_, index) => {
        const y = 25 + (index / (TOP_ROW_COUNT - 1)) * 121;
        return {
          y,
          halfWidth: Math.max(2, topBulbHalfWidth(y) - 4),
        };
      }),
    [],
  );

  const bottomRows = useMemo(
    () =>
      Array.from({ length: BOTTOM_ROW_COUNT }, (_, index) => {
        const y = 160 + (index / (BOTTOM_ROW_COUNT - 1)) * 116;
        return {
          y,
          glassHalfWidth: Math.max(2, bottomBulbHalfWidth(y) - 4),
        };
      }),
    [],
  );

  const auraPulse = useRef(new Animated.Value(0)).current;
  const streamFlow = useRef(new Animated.Value(0)).current;
  const sparkPulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isMotionActive) {
      auraPulse.stopAnimation();
      streamFlow.stopAnimation();
      sparkPulse.stopAnimation();
      if (state !== "paused") {
        auraPulse.setValue(0);
        streamFlow.setValue(0);
        sparkPulse.setValue(0);
      }
      return;
    }

    auraPulse.setValue(0);
    streamFlow.setValue(0);
    sparkPulse.setValue(0);

    const auraLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(auraPulse, {
          toValue: 1,
          duration: 1700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(auraPulse, {
          toValue: 0,
          duration: 1700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    const flowLoop = Animated.loop(
      Animated.timing(streamFlow, {
        toValue: 1,
        duration: 1300,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    const sparkLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sparkPulse, {
          toValue: 1,
          duration: 550,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(sparkPulse, {
          toValue: 0,
          duration: 550,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    auraLoop.start();
    flowLoop.start();
    sparkLoop.start();
    return () => {
      auraLoop.stop();
      flowLoop.stop();
      sparkLoop.stop();
    };
  }, [auraPulse, isMotionActive, sparkPulse, state, streamFlow]);

  const auraOpacity = auraPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 0.9],
  });
  const auraScale = auraPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1.06],
  });
  const sparkOpacity = sparkPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 1],
  });
  const sparkScale = sparkPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1.25],
  });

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

  const accessibilityLabel = `${stateLabel} ${modeLabel} - ${formatClock(remainingSeconds)}${
    mode !== "elapsed" ? ` (${remainingPercent}% ${t("remaining")})` : ""
  }`;

  const badgePalette =
    state === "paused"
      ? { bg: "rgba(250, 204, 21, 0.14)", fg: "#fde68a", dot: "#facc15" }
      : state === "break"
        ? { bg: "rgba(63, 230, 200, 0.14)", fg: "#8ff5e4", dot: "#3fe6c8" }
        : state === "running" || state === "completed"
          ? { bg: "rgba(47, 226, 127, 0.14)", fg: "#8bffbd", dot: "#4dff9b" }
          : { bg: "rgba(158, 211, 181, 0.12)", fg: "#c6e9d5", dot: "#9ed3b5" };

  const streamStart = isBreak ? "#9ffceb" : "#c8ffdc";
  const streamMid = isBreak ? "#3fe6c8" : "#39ff8f";
  const streamEnd = isBreak ? "#0c8f7b" : "#0f9b52";
  const streamTop = 160 * u;
  const streamHeight = Math.max(48, 108 * u);
  const dropHeight = Math.max(4, 7 * u);
  const dropWidth = Math.max(2.4, 3.4 * u);

  const surfaceY = 22 + 133 * effectiveProgress;
  const bottomPeakY = 278 - 122 * effectiveProgress;
  const topRowHeight = (121 / (TOP_ROW_COUNT - 1) + 1.7) * u;
  const bottomRowHeight = (116 / (BOTTOM_ROW_COUNT - 1) + 1.7) * u;

  return (
    <View
      style={styles.card}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <View
        pointerEvents="none"
        style={[
          styles.cardTopGlow,
          {
            width: stageWidth * 1.35,
            height: stageWidth * 0.9,
            borderRadius: stageWidth,
            top: -stageWidth * 0.46,
          },
        ]}
      />

      <View
        style={[
          styles.stage,
          {
            width: stageWidth,
            height: stageHeight,
            borderRadius: 18 * (u / 1.1),
          },
        ]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {/* Stage ambient emerald/teal light */}
        <View
          style={[
            styles.stageTopGlow,
            {
              left: 30 * u,
              width: 140 * u,
              top: 12 * u,
              height: 120 * u,
              borderRadius: 90 * u,
            },
          ]}
        />
        <Animated.View
          style={[
            styles.floorAura,
            {
              left: 22 * u,
              width: 156 * u,
              top: 268 * u,
              height: 38 * u,
              borderRadius: 999,
              backgroundColor: isBreak
                ? "rgba(63, 230, 200, 0.3)"
                : "rgba(47, 226, 127, 0.3)",
              opacity: auraOpacity,
              transform: [{ scale: auraScale }],
            },
          ]}
        />
        <View
          style={[
            styles.groundShadow,
            {
              left: 34 * u,
              width: 132 * u,
              top: 307 * u,
              height: 13 * u,
              borderRadius: 999,
            },
          ]}
        />
        <View
          style={[
            styles.floorGlow,
            {
              left: 40 * u,
              width: 120 * u,
              top: 304 * u,
              height: 11 * u,
              borderRadius: 999,
              backgroundColor: isBreak
                ? "rgba(63, 230, 200, 0.22)"
                : "rgba(47, 226, 127, 0.24)",
            },
          ]}
        />

        {/* Orbital rings */}
        <View
          style={[
            styles.orbit,
            {
              left: -8 * u,
              width: 216 * u,
              top: 96 * u,
              height: 122 * u,
              borderRadius: 999,
              transform: [{ rotate: "-16deg" }],
            },
          ]}
        />
        <View
          style={[
            styles.orbit,
            {
              left: -8 * u,
              width: 216 * u,
              top: 110 * u,
              height: 122 * u,
              borderRadius: 999,
              borderColor: "rgba(90, 255, 160, 0.08)",
              transform: [{ rotate: "18deg" }],
            },
          ]}
        />

        {/* Inner sand glow */}
        <View
          style={[
            styles.innerGlow,
            {
              left: 34 * u,
              width: 132 * u,
              top: 52 * u,
              height: 86 * u,
              borderRadius: 999,
              backgroundColor: isBreak
                ? "rgba(70, 230, 205, 0.12)"
                : "rgba(62, 255, 145, 0.13)",
            },
          ]}
        />
        <View
          style={[
            styles.innerGlow,
            {
              left: 32 * u,
              width: 136 * u,
              top: 218 * u,
              height: 62 * u,
              borderRadius: 999,
              backgroundColor: isBreak
                ? "rgba(70, 230, 205, 0.15)"
                : "rgba(62, 255, 145, 0.17)",
              opacity:
                state === "idle" || state === "completed" ? 0.4 : 1,
            },
          ]}
        />

        {/* Top bulb sand body (layered curved rows bound to progress) */}
        {topRows.map((row, index) => {
          const visibility = clamp01((row.y - surfaceY) / 6 + 0.25);
          if (visibility <= 0) return null;
          const rowIndex = Math.max(
            0,
            Math.min(
              palette.length - 1,
              1 + Math.floor((row.y - 25) / 30),
            ),
          );
          const width = row.halfWidth * 2 * u;
          return (
            <View
              key={`top-row-${index}`}
              style={{
                position: "absolute",
                left: (100 - row.halfWidth) * u,
                top: (row.y + 10) * u - topRowHeight / 2,
                width,
                height: topRowHeight,
                borderRadius: 999,
                backgroundColor: palette[rowIndex] ?? "#22c96d",
                opacity: visibility * 0.92,
              }}
            />
          );
        })}

        {/* Bottom bulb cone pile body */}
        {bottomRows.map((row, index) => {
          const coneHalf = (row.y - bottomPeakY) / 0.28;
          if (coneHalf <= 0) return null;
          const visibility = clamp01((row.y - bottomPeakY) / 4 + 0.35);
          const halfWidth = Math.min(row.glassHalfWidth, coneHalf);
          if (halfWidth <= 0.5 || visibility <= 0) return null;
          const rowIndex = Math.max(
            0,
            Math.min(
              palette.length - 1,
              2 + Math.floor((row.y - 160) / 42),
            ),
          );
          return (
            <View
              key={`bottom-row-${index}`}
              style={{
                position: "absolute",
                left: (100 - halfWidth) * u,
                top: (row.y + 10) * u - bottomRowHeight / 2,
                width: halfWidth * 2 * u,
                height: bottomRowHeight,
                borderRadius: 999,
                backgroundColor: palette[rowIndex] ?? "#22c96d",
                opacity: visibility * 0.94,
              }}
            />
          );
        })}

        {/* Deterministic sand grains sampled directly from progress */}
        {grains.map((grain, index) => {
          const position = sampleGrainPosition(grain, effectiveProgress);
          const radius = Math.max(1.25, grain.radius * 2.35) * u;
          const size = radius * 2;
          const color = palette[grain.colorIndex] ?? "#22c96d";
          const inTop = position.y < 150;
          const colorAt =
            inTop && grain.colorIndex === 0
              ? palette[1] ?? color
              : color;
          return (
            <View
              key={`grain-${index}`}
              style={{
                position: "absolute",
                left: position.x * u - radius,
                top: (position.y + 10) * u - radius,
                width: size,
                height: size,
                borderRadius: radius,
                backgroundColor: colorAt,
                opacity: 0.96,
              }}
            />
          );
        })}

        {/* Flowing sand stream */}
        <View
          pointerEvents="none"
          style={[
            styles.streamShell,
            {
              left: 100 * u - 8 * u,
              top: streamTop,
              width: 16 * u,
              height: streamHeight,
              opacity: !showStream ? 0 : state === "paused" ? 0.72 : 1,
            },
          ]}
        >
          <View
            style={[
              styles.streamGlow,
              {
                left: 8 * u - 3.5 * u,
                width: 7 * u,
                backgroundColor: streamMid,
              },
            ]}
          />
          <View
            style={[
              styles.streamCore,
              {
                left: 8 * u - 1.15 * u,
                width: 2.3 * u,
                backgroundColor:
                  state === "paused" || state === "completed"
                    ? streamEnd
                    : streamMid,
              },
            ]}
          />
          {showStream
            ? [0, 1, 2, 3].map((dropIndex) => {
                const phase = dropIndex / 4;
                const L = streamHeight;
                const translateY =
                  phase === 0
                    ? streamFlow.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0, L],
                      })
                    : streamFlow.interpolate({
                        inputRange: [
                          0,
                          1 - phase - 0.0001,
                          1 - phase,
                          1,
                        ],
                        outputRange: [phase * L, L, 0, phase * L],
                        extrapolate: "clamp",
                      });
                return (
                  <Animated.View
                    key={`drop-${dropIndex}`}
                    style={[
                      styles.streamDrop,
                      {
                        left: 8 * u - dropWidth / 2,
                        width: dropWidth,
                        height: dropHeight,
                        borderRadius: dropWidth,
                        backgroundColor: streamStart,
                        transform: [{ translateY }],
                      },
                    ]}
                  />
                );
              })
            : null}
        </View>

        {/* Neck spark */}
        {state === "running" || state === "break" ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.spark,
              {
                left: 100 * u - 3.4 * u,
                top: 162 * u - 3.4 * u,
                width: 6.8 * u,
                height: 6.8 * u,
                borderRadius: 999,
                backgroundColor: streamStart,
                opacity: sparkOpacity,
                transform: [{ scale: sparkScale }],
              },
            ]}
          />
        ) : null}

        {/* Transparent curved glass bulbs */}
        <View
          pointerEvents="none"
          style={[
            styles.glass,
            {
              left: 15 * u,
              top: 30 * u,
              width: 170 * u,
              height: 128 * u,
              borderTopLeftRadius: 47 * u,
              borderTopRightRadius: 47 * u,
              borderBottomLeftRadius: 65 * u,
              borderBottomRightRadius: 65 * u,
              borderWidth: Math.max(1.2, 1.8 * u),
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.glass,
            {
              left: 15 * u,
              top: 162 * u,
              width: 170 * u,
              height: 128 * u,
              borderTopLeftRadius: 65 * u,
              borderTopRightRadius: 65 * u,
              borderBottomLeftRadius: 47 * u,
              borderBottomRightRadius: 47 * u,
              borderWidth: Math.max(1.2, 1.8 * u),
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 92 * u,
            top: 153 * u,
            width: 16 * u,
            height: 14 * u,
            backgroundColor: "rgba(190, 255, 225, 0.06)",
          }}
        />

        {/* Curved specular reflections + highlights */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 37 * u,
            top: 58 * u,
            width: 7 * u,
            height: 80 * u,
            borderRadius: 999,
            backgroundColor: "rgba(225, 255, 238, 0.26)",
            transform: [{ rotate: "14deg" }],
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 37 * u,
            top: 182 * u,
            width: 6 * u,
            height: 72 * u,
            borderRadius: 999,
            backgroundColor: "rgba(220, 255, 238, 0.2)",
            transform: [{ rotate: "12deg" }],
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 52 * u,
            top: 55 * u,
            width: 12 * u,
            height: 25 * u,
            borderRadius: 999,
            backgroundColor: "rgba(220, 255, 238, 0.14)",
            transform: [{ rotate: "24deg" }],
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 50 * u,
            top: 186 * u,
            width: 10 * u,
            height: 22 * u,
            borderRadius: 999,
            backgroundColor: "rgba(220, 255, 238, 0.1)",
            transform: [{ rotate: "18deg" }],
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 154 * u,
            top: 52 * u,
            width: 4 * u,
            height: 48 * u,
            borderRadius: 999,
            backgroundColor: "rgba(190, 255, 222, 0.16)",
            transform: [{ rotate: "-14deg" }],
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 154 * u,
            top: 184 * u,
            width: 4 * u,
            height: 44 * u,
            borderRadius: 999,
            backgroundColor: "rgba(190, 255, 222, 0.12)",
            transform: [{ rotate: "-12deg" }],
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 96 * u,
            top: 156 * u,
            width: 8 * u,
            height: 2.6 * u,
            borderRadius: 999,
            backgroundColor: "rgba(226, 255, 239, 0.55)",
          }}
        />

        {/* Top dark metallic frame with neon green ring */}
        <View
          pointerEvents="none"
          style={[
            styles.capShadow,
            {
              left: 56 * u,
              top: 25 * u,
              width: 88 * u,
              height: 8 * u,
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.metalCap,
            {
              left: 38 * u,
              top: 2 * u,
              width: 124 * u,
              height: 29 * u,
              borderRadius: 11 * u,
              borderWidth: 1,
            },
          ]}
        >
          <View
            style={[
              styles.metalHighlight,
              {
                left: 8 * u,
                right: 8 * u,
                top: 2 * u,
                height: 9 * u,
                borderRadius: 999,
              },
            ]}
          />
          <View
            style={[
              styles.metalInset,
              {
                left: 11 * u,
                right: 11 * u,
                top: 7 * u,
                height: 8 * u,
                borderRadius: 999,
              },
            ]}
          />
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.ringGlow,
            {
              left: 35 * u,
              top: 9 * u,
              width: 130 * u,
              height: 20 * u,
              borderRadius: 999,
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.neonRing,
            {
              left: 39 * u,
              top: 12 * u,
              width: 122 * u,
              height: 13 * u,
              borderRadius: 999,
              borderWidth: Math.max(1.4, 2 * u),
            },
          ]}
        />

        {/* Bottom dark metallic frame with neon green ring */}
        <View
          pointerEvents="none"
          style={[
            styles.metalCap,
            {
              left: 38 * u,
              top: 286 * u,
              width: 124 * u,
              height: 30 * u,
              borderRadius: 11 * u,
              borderWidth: 1,
            },
          ]}
        >
          <View
            style={[
              styles.metalHighlight,
              {
                left: 8 * u,
                right: 8 * u,
                top: 3 * u,
                height: 10 * u,
                borderRadius: 999,
              },
            ]}
          />
          <View
            style={[
              styles.metalInset,
              {
                left: 11 * u,
                right: 11 * u,
                top: 8 * u,
                height: 8 * u,
                borderRadius: 999,
              },
            ]}
          />
        </View>
        <View
          pointerEvents="none"
          style={[
            styles.ringGlow,
            {
              left: 35 * u,
              top: 291 * u,
              width: 130 * u,
              height: 20 * u,
              borderRadius: 999,
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={[
            styles.neonRing,
            {
              left: 39 * u,
              top: 294 * u,
              width: 122 * u,
              height: 13 * u,
              borderRadius: 999,
              borderWidth: Math.max(1.4, 2 * u),
            },
          ]}
        />
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 46 * u,
            top: 289 * u,
            width: 55 * u,
            height: 2 * u,
            borderRadius: 999,
            backgroundColor: "rgba(255, 255, 255, 0.32)",
            transform: [{ rotate: "-4deg" }],
          }}
        />
      </View>

      <View style={styles.footer}>
        <View
          style={[
            styles.statusPill,
            { backgroundColor: badgePalette.bg },
          ]}
        >
          <View
            style={[styles.statusDot, { backgroundColor: badgePalette.dot }]}
          />
          <Text style={[styles.statusText, { color: badgePalette.fg }]}>
            {stateLabel}
          </Text>
        </View>
        <Text style={styles.modeLabel}>{modeLabel}</Text>
      </View>

      <Text style={styles.clock}>{formatClock(remainingSeconds)}</Text>

      {mode !== "elapsed" ? (
        <Text style={styles.caption}>
          {remainingPercent}% {t("remaining")} · {percent}% {t("elapsed")}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: "relative",
    overflow: "hidden",
    alignItems: "center",
    gap: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(74, 222, 128, 0.26)",
    backgroundColor: "#07130e",
    paddingHorizontal: 12,
    paddingVertical: 14,
    shadowColor: "#000000",
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  cardTopGlow: {
    position: "absolute",
    alignSelf: "center",
    backgroundColor: "rgba(28, 95, 58, 0.34)",
  },
  stage: {
    position: "relative",
    overflow: "hidden",
    backgroundColor: "#050f0b",
    borderWidth: 1,
    borderColor: "rgba(117, 255, 170, 0.1)",
  },
  stageTopGlow: {
    position: "absolute",
    backgroundColor: "rgba(26, 84, 55, 0.32)",
  },
  floorAura: {
    position: "absolute",
  },
  groundShadow: {
    position: "absolute",
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  floorGlow: {
    position: "absolute",
  },
  orbit: {
    position: "absolute",
    borderWidth: 1,
    borderColor: "rgba(90, 255, 160, 0.13)",
  },
  innerGlow: {
    position: "absolute",
  },
  streamShell: {
    position: "absolute",
    overflow: "hidden",
    alignItems: "flex-start",
  },
  streamGlow: {
    position: "absolute",
    top: 0,
    bottom: 0,
    borderRadius: 999,
    opacity: 0.26,
  },
  streamCore: {
    position: "absolute",
    top: 0,
    bottom: 0,
    borderRadius: 999,
    opacity: 0.86,
  },
  streamDrop: {
    position: "absolute",
    top: 0,
    opacity: 0.95,
  },
  spark: {
    position: "absolute",
    shadowColor: "#c8ffdc",
    shadowOpacity: 0.9,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 0 },
    elevation: 4,
  },
  glass: {
    position: "absolute",
    backgroundColor: "rgba(210, 255, 232, 0.045)",
    borderColor: "rgba(176, 240, 205, 0.36)",
  },
  capShadow: {
    position: "absolute",
    borderRadius: 999,
    backgroundColor: "rgba(3, 7, 5, 0.7)",
  },
  metalCap: {
    position: "absolute",
    overflow: "hidden",
    backgroundColor: "#1b2822",
    borderColor: "rgba(147, 168, 158, 0.45)",
  },
  metalHighlight: {
    position: "absolute",
    backgroundColor: "rgba(147, 168, 158, 0.32)",
  },
  metalInset: {
    position: "absolute",
    backgroundColor: "rgba(7, 16, 12, 0.8)",
  },
  ringGlow: {
    position: "absolute",
    backgroundColor: "rgba(77, 255, 155, 0.2)",
  },
  neonRing: {
    position: "absolute",
    borderColor: "#4dff9b",
    shadowColor: "#4dff9b",
    shadowOpacity: 0.9,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 0 },
    elevation: 5,
  },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700",
  },
  modeLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#9ed3b5",
  },
  clock: {
    fontSize: 27,
    lineHeight: 32,
    fontWeight: "700",
    letterSpacing: 1,
    textAlign: "center",
    color: "#f2fff7",
    fontFamily: Platform.select({
      ios: "Menlo",
      android: "monospace",
      default: "monospace",
    }),
    fontVariant: ["tabular-nums"],
    textShadowColor: "rgba(64, 255, 144, 0.45)",
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 12,
  },
  caption: {
    fontSize: 11,
    fontWeight: "600",
    color: "#9ed3b5",
    fontVariant: ["tabular-nums"],
  },
});
