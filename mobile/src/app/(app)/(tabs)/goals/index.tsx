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
import { GoalStatusBadge } from "../../../../components/ui/Badges";
import { Card } from "../../../../components/ui/Card";
import { IconButton } from "../../../../components/ui/IconButton";
import { ProgressBar } from "../../../../components/ui/ProgressBar";
import {
  EmptyView,
  ErrorView,
  LoadingView,
} from "../../../../components/ui/States";
import { formatDateOnly, formatMinutes } from "../../../../lib/dates";
import { getApiErrorMessage } from "../../../../services/api/client";
import { getGoals } from "../../../../services/api/goals";
import { queryKeys } from "../../../../services/api/queryKeys";
import { useAppTheme } from "../../../../theme/ThemeContext";
import type { Goal } from "../../../../types/api";

function GoalCard({ goal, onPress }: { goal: Goal; onPress: () => void }) {
  const { colors } = useAppTheme();
  const percent =
    goal.targetMinutes && goal.targetMinutes > 0
      ? Math.min(100, Math.round((goal.loggedMinutes / goal.targetMinutes) * 100))
      : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open goal ${goal.title}`}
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
              {formatDateOnly(goal.startDate, "—")} →{" "}
              {formatDateOnly(goal.targetDate, "—")}
            </Text>
          </View>
        ) : null}

        <View style={styles.progressBlock}>
          {percent !== null && goal.targetMinutes ? (
            <>
              <View style={styles.progressLabels}>
                <Text
                  style={[styles.progressText, { color: colors.textSecondary }]}
                >
                  {formatMinutes(goal.loggedMinutes)} of{" "}
                  {formatMinutes(goal.targetMinutes)} tracked
                </Text>
                <Text style={[styles.progressPercent, { color: colors.brand }]}>
                  {percent}%
                </Text>
              </View>
              <ProgressBar percent={percent} height={7} />
            </>
          ) : (
            <Text style={[styles.progressText, { color: colors.textSecondary }]}>
              {formatMinutes(goal.loggedMinutes)} tracked
              {goal.targetMinutes ? " · no target set" : ""}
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
              {goal._count.milestones === 1 ? "milestone" : "milestones"}
            </Text>
          </View>
          <View style={styles.countItem}>
            <Ionicons
              name="checkbox-outline"
              size={14}
              color={colors.textSecondary}
            />
            <Text style={[styles.countText, { color: colors.textSecondary }]}>
              {goal._count.tasks} {goal._count.tasks === 1 ? "task" : "tasks"}
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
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
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.goals,
    queryFn: getGoals,
  });

  return (
    <ScreenContainer>
      <ScreenHeader
        title="Goals"
        subtitle="Yearly targets and milestones"
        right={
          <IconButton
            icon="add"
            tone="brand"
            accessibilityLabel="Create goal"
            onPress={() => router.push("/goal-form")}
          />
        }
      />

      {isPending ? (
        <LoadingView label="Loading goals..." />
      ) : isError ? (
        <View style={styles.stateWrapper}>
          <ErrorView
            title="Unable to load goals"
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
              title="No goals yet"
              description="Set a direction for 2027 by creating your first goal, then add milestones and tasks to track progress."
              action={
                <IconButton
                  icon="add"
                  tone="brand"
                  accessibilityLabel="Create your first goal"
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
