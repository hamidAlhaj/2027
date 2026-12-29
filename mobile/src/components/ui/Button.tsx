import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { useI18n } from "../../features/i18n/I18nContext";
import { useAppTheme } from "../../theme/ThemeContext";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "dangerGhost";
type Size = "sm" | "md";

export function Button({
  label,
  onPress,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  icon,
  style,
  fullWidth = true,
}: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
}) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const isDisabled = disabled || loading;
  const displayedLabel = t(label);

  const backgroundColor =
    variant === "primary"
      ? colors.brand
      : variant === "secondary"
        ? colors.surface
        : variant === "danger"
          ? colors.crimson
          : "transparent";

  const borderColor =
    variant === "primary"
      ? colors.brand
      : variant === "secondary"
        ? colors.borderStrong
        : variant === "danger"
          ? colors.crimson
          : "transparent";

  const textColor =
    variant === "primary"
      ? colors.onBrand
      : variant === "danger"
        ? colors.onCrimson
        : variant === "secondary"
          ? colors.textPrimary
          : variant === "dangerGhost"
            ? colors.crimson
            : colors.brand;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={displayedLabel}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        fullWidth && styles.fullWidth,
        size === "sm" ? styles.sizeSm : styles.sizeMd,
        {
          backgroundColor,
          borderColor,
          opacity: isDisabled ? 0.6 : pressed ? 0.82 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        icon
      )}
      <Text
        style={[
          styles.label,
          size === "sm" ? styles.labelSm : styles.labelMd,
          { color: textColor },
        ]}
      >
        {displayedLabel}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  fullWidth: {
    alignSelf: "stretch",
  },
  sizeSm: {
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  sizeMd: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  label: {
    fontWeight: "600",
  },
  labelSm: {
    fontSize: 13,
  },
  labelMd: {
    fontSize: 15,
  },
});
