import type { ReactNode } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps } from "react";

import { useAppTheme } from "../../theme/ThemeContext";
import { Button } from "./Button";
import { Card } from "./Card";

export type IoniconName = ComponentProps<typeof Ionicons>["name"];

export function LoadingView({ label = "Loading..." }: { label?: string }) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.center} accessibilityRole="progressbar">
      <ActivityIndicator size="large" color={colors.brand} />
      <Text style={[styles.stateText, { color: colors.textSecondary }]}>
        {label}
      </Text>
    </View>
  );
}

export function ErrorView({
  title = "Unable to load data",
  message,
  onRetry,
  isRetrying = false,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  isRetrying?: boolean;
}) {
  const { colors } = useAppTheme();

  return (
    <Card style={styles.stateCard}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: colors.crimsonSoft },
        ]}
      >
        <Ionicons
          name="alert-circle-outline"
          size={24}
          color={colors.crimson}
        />
      </View>
      <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>
        {title}
      </Text>
      <Text style={[styles.stateText, { color: colors.textSecondary }]}>
        {message}
      </Text>
      {onRetry ? (
        <Button
          label={isRetrying ? "Retrying..." : "Retry"}
          onPress={onRetry}
          loading={isRetrying}
          variant="secondary"
          size="sm"
          fullWidth={false}
          style={styles.retryButton}
        />
      ) : null}
    </Card>
  );
}

export function EmptyView({
  icon = "sparkles-outline",
  title,
  description,
  action,
}: {
  icon?: IoniconName;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const { colors } = useAppTheme();

  return (
    <Card style={styles.stateCard}>
      <View
        style={[styles.iconCircle, { backgroundColor: colors.surfaceMuted }]}
      >
        <Ionicons name={icon} size={24} color={colors.textSecondary} />
      </View>
      <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>
        {title}
      </Text>
      <Text style={[styles.stateText, { color: colors.textSecondary }]}>
        {description}
      </Text>
      {action ? <View style={styles.action}>{action}</View> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingVertical: 48,
  },
  stateCard: {
    alignItems: "center",
    paddingVertical: 28,
    paddingHorizontal: 20,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  stateTitle: {
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center",
  },
  stateText: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  retryButton: {
    marginTop: 16,
  },
  action: {
    marginTop: 16,
  },
});
