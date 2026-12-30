import { StyleSheet, Text, View } from "react-native";

import { useI18n } from "../../features/i18n/I18nContext";
import { useAppTheme } from "../../theme/ThemeContext";
import {
  GOAL_PERIOD_LABELS,
  GOAL_STATUS_LABELS,
  isTaskCompleted,
  TASK_PRIORITY_LABELS,
} from "../../lib/constants";
import type {
  GoalPeriod,
  GoalStatus,
  ScheduleStatus,
  TaskPriority,
  TaskStatus,
} from "../../types/api";

function Pill({
  label,
  color,
  backgroundColor,
}: {
  label: string;
  color: string;
  backgroundColor: string;
}) {
  return (
    <View style={[styles.pill, { backgroundColor }]}>
      <Text style={[styles.pillText, { color }]}>{label}</Text>
    </View>
  );
}

// Two visible states matching the latest web app: Completed / Not completed.
export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const completed = isTaskCompleted(status);
  const palette = completed
    ? { color: colors.brand, backgroundColor: colors.brandSoft }
    : { color: colors.textSecondary, backgroundColor: colors.surfaceMuted };

  return (
    <Pill
      label={t(completed ? "Completed" : "Not completed")}
      {...palette}
    />
  );
}

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const palette =
    priority === "URGENT"
      ? { color: colors.crimson, backgroundColor: colors.crimsonSoft }
      : priority === "HIGH"
        ? { color: colors.warning, backgroundColor: colors.warningSoft }
        : priority === "MEDIUM"
          ? { color: colors.info, backgroundColor: colors.infoSoft }
          : { color: colors.textSecondary, backgroundColor: colors.surfaceMuted };

  return <Pill label={t(TASK_PRIORITY_LABELS[priority])} {...palette} />;
}

export function GoalStatusBadge({ status }: { status: GoalStatus }) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const palette =
    status === "COMPLETED"
      ? { color: colors.brand, backgroundColor: colors.brandSoft }
      : status === "IN_PROGRESS"
        ? { color: colors.info, backgroundColor: colors.infoSoft }
        : status === "ON_HOLD"
          ? { color: colors.warning, backgroundColor: colors.warningSoft }
          : { color: colors.textSecondary, backgroundColor: colors.surfaceMuted };

  return <Pill label={t(GOAL_STATUS_LABELS[status])} {...palette} />;
}

export function GoalPeriodBadge({ period }: { period?: GoalPeriod | null }) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const safePeriod: GoalPeriod = period ?? "CUSTOM";
  return (
    <Pill
      label={t(GOAL_PERIOD_LABELS[safePeriod])}
      color={colors.textSecondary}
      backgroundColor={colors.surfaceMuted}
    />
  );
}

export function ScheduleStatusBadge({ status }: { status: ScheduleStatus }) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const label =
    status === "COMPLETED"
      ? "Completed"
      : status === "CANCELLED"
        ? "Cancelled"
        : "Planned";
  const palette =
    status === "COMPLETED"
      ? { color: colors.brand, backgroundColor: colors.brandSoft }
      : status === "CANCELLED"
        ? { color: colors.textMuted, backgroundColor: colors.surfaceMuted }
        : { color: colors.info, backgroundColor: colors.infoSoft };

  return <Pill label={t(label)} {...palette} />;
}

export function SimplePill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: "neutral" | "brand" | "info" | "warning" | "danger";
}) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const palette =
    tone === "brand"
      ? { color: colors.brand, backgroundColor: colors.brandSoft }
      : tone === "info"
        ? { color: colors.info, backgroundColor: colors.infoSoft }
        : tone === "warning"
          ? { color: colors.warning, backgroundColor: colors.warningSoft }
          : tone === "danger"
            ? { color: colors.crimson, backgroundColor: colors.crimsonSoft }
            : { color: colors.textSecondary, backgroundColor: colors.surfaceMuted };

  return <Pill label={t(label)} {...palette} />;
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: "flex-start",
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  pillText: {
    fontSize: 11,
    fontWeight: "600",
  },
});
