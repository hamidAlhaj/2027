import { StyleSheet, View } from "react-native";

import { useAppTheme } from "../../theme/ThemeContext";

export function ProgressBar({
  percent,
  height = 8,
}: {
  percent: number;
  height?: number;
}) {
  const { colors } = useAppTheme();
  const safePercent = Math.min(100, Math.max(0, percent));

  return (
    <View
      style={[
        styles.track,
        { backgroundColor: colors.track, height, borderRadius: height / 2 },
      ]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(safePercent) }}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${safePercent}%`,
            backgroundColor: colors.brand,
            borderRadius: height / 2,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: "100%",
    overflow: "hidden",
  },
  fill: {
    height: "100%",
  },
});
