import { Pressable, StyleSheet } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { useAppTheme } from "../../theme/ThemeContext";
import type { IoniconName } from "./States";

export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  tone = "default",
  disabled = false,
}: {
  icon: IoniconName;
  onPress: () => void;
  accessibilityLabel: string;
  tone?: "default" | "brand" | "danger";
  disabled?: boolean;
}) {
  const { colors } = useAppTheme();
  const backgroundColor =
    tone === "brand"
      ? colors.brand
      : tone === "danger"
        ? colors.crimsonSoft
        : colors.surface;
  const iconColor =
    tone === "brand"
      ? colors.onBrand
      : tone === "danger"
        ? colors.crimson
        : colors.textSecondary;
  const borderColor =
    tone === "brand"
      ? colors.brand
      : tone === "danger"
        ? colors.crimson
        : colors.border;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor,
          borderColor,
          opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        },
      ]}
    >
      <Ionicons name={icon} size={20} color={iconColor} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
