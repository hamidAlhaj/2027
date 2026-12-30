import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer, ScreenHeader } from "../../../../components/layout/Screen";
import {
  GoalPeriodBadge,
  GoalStatusBadge,
} from "../../../../components/ui/Badges";
import { Card } from "../../../../components/ui/Card";
import { IconButton } from "../../../../components/ui/IconButton";
import { ProgressBar } from "../../../../components/ui/ProgressBar";
import {
  EmptyView,
  ErrorView,
  LoadingView,
} from "../../../../components/ui/States";
import { useI18n } from "../../../../features/i18n/I18nContext";
import {
  formatDateOnly,
  formatHours,
  formatPercent,
} from "../../../../lib/dates";
import { getApiErrorMessage } from "../../../../services/api/client";
import { getGoals } from "../../../../services/api/goals";
import { queryKeys } from "../../../../services/api/queryKeys";
import { useAppTheme } from "../../../../theme/ThemeContext";
import type { Goal } from "../../../../types/api";

function GoalCard({ goal, onPress }: { goal: Goal; onPress: () => void }) {
  const { colors } = useAppTheme();
  const { t, isRTL } = useI18n();
  const percent =
    goal.progressPercent ??
    (goal.targetMinutes && goal.targetMinutes > 0
      ? (goal.loggedMinutes / goal.targetMinutes) * 100
      : null);
  const barPercent =
    percent === null ? null : Math.min(100, Math.max(0, percent));

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t("Open goal")} ${goal.title}`}
      style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
    >
      <Card style={styles.goalCard}>
        <View style={styles.goalHeader}>
          <Text
            style={[styles.goalTitle, { color: colors.textPrimary }]}
            numberOfLines={2}
          >
            {goal.title}
          </Text>
          <GoalStatusBadge status={goal.status} />
        </View>

        <View style={styles.badgeRow}>
          <GoalPeriodBadge period={goal.period} />
        </View>

        {goal.description ? (
          <Text
            style={[styles.goalDescription, { color: colors.textSecondary }]}
            numberOfLines={2}
          >
            {goal.description}
          </Text>
        ) : null}

        {goal.startDate || goal.targetDate ? (
          <View style={styles.dateRow}>
            <Ionicons
              name="calendar-outline"
              size={14}
              color={colors.textSecondary}
            />
            <Text style={[styles.dateText, { color: colors.textSecondary }]}>
              {formatDateOnly(goal.startDate, "—")} {isRTL ? "←" : "→"}{" "}
              {formatDateOnly(goal.targetDate, "—")}
            </Text>
          </View>
        ) : null}

        <View style={styles.progressBlock}>
          {barPercent !== null && goal.targetMinutes ? (
            <>
              <View style={styles.progressLabels}>
                <Text
                  style={[styles.progressText, { color: colors.textSecondary }]}
                >
                  {formatHours(goal.loggedMinutes)} {t("of")}{" "}
                  {formatHours(goal.targetMinutes)} ·{" "}
                  {formatHours(goal.remainingMinutes ?? 0)} {t("remaining")}
                </Text>
                <Text style={[styles.progressPercent, { color: colors.brand }]}>
                  {formatPercent(percent)}
                </Text>
              </View>
              <ProgressBar percent={barPercent} height={7} />
            </>
          ) : (
            <Text style={[styles.progressText, { color: colors.textSecondary }]}>
              {formatHours(goal.loggedMinutes)} {t("tracked")} ·{" "}
              {t("no target set")}
            </Text>
          )}
        </View>

        <View style={[styles.countRow, { borderTopColor: colors.border }]}>
          <View style={styles.countItem}>
            <Ionicons
              name="git-commit-outline"
              size={14}
              color={colors.textSecondary}
            />
            <Text style={[styles.countText, { color: colors.textSecondary }]}>
              {goal._count.milestones}{" "}
              {goal._count.milestones === 1 ? t("milestone") : t("milestones")}
            </Text>
          </View>
          <View style={styles.countItem}>
            <Ionicons
              name="checkbox-outline"
              size={14}
              color={colors.textSecondary}
            />
            <Text style={[styles.countText, { color: colors.textSecondary }]}>
              {goal._count.tasks}{" "}
              {goal._count.tasks === 1 ? t("task") : t("tasks")}
            </Text>
          </View>
          <Ionicons
            name={isRTL ? "chevron-back" : "chevron-forward"}
            size={16}
            color={colors.textMuted}
          />
        </View>
      </Card>
    </Pressable>
  );
}

export default function GoalsScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.goals,
    queryFn: getGoals,
  });

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t("Goals")}
        subtitle={t("Yearly targets and milestones")}
        right={
          <View style={styles.headerActions}>
            <IconButton
              icon="map-outline"
              accessibilityLabel={t("Open roadmap")}
              onPress={() => router.push("/roadmap")}
            />
            <IconButton
              icon="add"
              tone="brand"
              accessibilityLabel={t("Create goal")}
              onPress={() => router.push("/goal-form")}
            />
          </View>
        }
      />

      {isPending ? (
        <LoadingView label={t("Loading goals...")} />
      ) : isError ? (
        <View style={styles.stateWrapper}>
          <ErrorView
            title={t("Unable to load goals")}
            message={getApiErrorMessage(error)}
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={isFetching}
              onRefresh={() => void refetch()}
              tintColor={colors.brand}
              colors={[colors.brand]}
            />
          }
        >
          {data.length === 0 ? (
            <EmptyView
              icon="flag-outline"
              title={t("No goals yet")}
              description={t(
                "Set a direction for 2027 by creating your first goal, then add milestones and tasks to track progress.",
              )}
              action={
                <IconButton
                  icon="add"
                  tone="brand"
                  accessibilityLabel={t("Create your first goal")}
                  onPress={() => router.push("/goal-form")}
                />
              }
            />
          ) : (
            data.map((goal) => (
              <GoalCard
                key={goal.id}
                goal={goal}
                onPress={() => router.push(`/goals/${goal.id}`)}
              />
            ))
          )}
        </ScrollView>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  stateWrapper: {
    paddingHorizontal: 16,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 12,
  },
  goalCard: {
    gap: 10,
  },
  goalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  goalTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "700",
    lineHeight: 22,
  },
  goalDescription: {
    fontSize: 13,
    lineHeight: 19,
  },
  dateRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dateText: {
    fontSize: 12,
  },
  progressBlock: {
    gap: 6,
  },
  progressLabels: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  progressText: {
    fontSize: 12,
    flexShrink: 1,
  },
  progressPercent: {
    fontSize: 12,
    fontWeight: "700",
  },
  countRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 2,
  },
  countItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
  },
  countText: {
    fontSize: 12,
  },
});
