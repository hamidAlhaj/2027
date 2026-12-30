import { useMemo, useState } from "react";
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { format } from "date-fns";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer, ScreenHeader } from "../../../components/layout/Screen";
import {
  GoalPeriodBadge,
  GoalStatusBadge,
  SimplePill,
  TaskStatusBadge,
} from "../../../components/ui/Badges";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { IconButton } from "../../../components/ui/IconButton";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import {
  EmptyView,
  ErrorView,
  LoadingView,
} from "../../../components/ui/States";
import { useI18n } from "../../../features/i18n/I18nContext";
import { GOAL_STATUS_OPTIONS } from "../../../lib/constants";
import {
  formatDateOnly,
  formatHours,
  formatPercent,
  parseDateOnly,
} from "../../../lib/dates";
import { getApiErrorMessage } from "../../../services/api/client";
import { getRoadmap } from "../../../services/api/goals";
import { invalidateGoalRelated } from "../../../services/api/invalidation";
import { updateMilestone } from "../../../services/api/milestones";
import { queryKeys } from "../../../services/api/queryKeys";
import { useAppTheme } from "../../../theme/ThemeContext";
import type {
  GoalStatus,
  RoadmapGoal,
  RoadmapMilestone,
} from "../../../types/api";

type ViewMode = "goals" | "timeline";
type MilestoneFilter = "ALL" | "UPCOMING" | "OVERDUE" | "COMPLETED";

const ARABIC_MONTHS = [
  "كانون الثاني",
  "شباط",
  "آذار",
  "نيسان",
  "أيار",
  "حزيران",
  "تموز",
  "آب",
  "أيلول",
  "تشرين الأول",
  "تشرين الثاني",
  "كانون الأول",
];

function formatMonthGroup(key: string, language: "ar" | "en"): string {
  if (key === "undated") {
    return language === "ar" ? "بدون تاريخ" : "No due date";
  }
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) return key;
  if (language === "ar") {
    return `${ARABIC_MONTHS[month - 1]} ${year}`;
  }
  return format(new Date(year, month - 1, 1), "MMMM yyyy");
}

function monthKeyFromDate(dateStr?: string | null): string {
  const parsed = parseDateOnly(dateStr);
  if (!parsed) return "undated";
  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, "0")}`;
}

function milestoneMatchesFilter(
  milestone: RoadmapMilestone,
  filter: MilestoneFilter,
): boolean {
  if (filter === "ALL") return true;
  if (filter === "COMPLETED") return milestone.isCompleted;
  if (filter === "OVERDUE") return milestone.isOverdue;
  return milestone.isUpcoming;
}

interface TimelineEntry {
  milestone: RoadmapMilestone;
  goal: RoadmapGoal;
  monthKey: string;
}

export default function RoadmapScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t, language, isRTL } = useI18n();
  const queryClient = useQueryClient();

  const [viewMode, setViewMode] = useState<ViewMode>("goals");
  const [goalStatusFilter, setGoalStatusFilter] = useState<GoalStatus | "ALL">(
    "ALL",
  );
  const [milestoneFilter, setMilestoneFilter] =
    useState<MilestoneFilter>("ALL");

  const roadmapQuery = useQuery({
    queryKey: queryKeys.roadmap,
    queryFn: getRoadmap,
  });

  const toggleMilestoneMutation = useMutation({
    mutationFn: (milestone: RoadmapMilestone) =>
      updateMilestone(milestone.id, { isCompleted: !milestone.isCompleted }),
    onSuccess: () => invalidateGoalRelated(queryClient),
    onError: (mutationError) =>
      Alert.alert(
        t("Unable to update milestone"),
        getApiErrorMessage(mutationError),
      ),
  });

  const filteredGoals = useMemo(() => {
    const goals = roadmapQuery.data?.goals ?? [];
    return goals.filter((goal) =>
      goalStatusFilter === "ALL" ? true : goal.status === goalStatusFilter,
    );
  }, [roadmapQuery.data, goalStatusFilter]);

  const timelineGroups = useMemo(() => {
    const entries: TimelineEntry[] = [];
    for (const goal of filteredGoals) {
      for (const milestone of goal.milestones) {
        if (!milestoneMatchesFilter(milestone, milestoneFilter)) continue;
        entries.push({
          milestone,
          goal,
          monthKey: monthKeyFromDate(milestone.dueDate),
        });
      }
    }

    entries.sort((a, b) => {
      if (a.monthKey === "undated" && b.monthKey !== "undated") return 1;
      if (b.monthKey === "undated" && a.monthKey !== "undated") return -1;
      const aDate = a.milestone.dueDate ?? "9999-12-31";
      const bDate = b.milestone.dueDate ?? "9999-12-31";
      return aDate.localeCompare(bDate);
    });

    const groups: Array<{ key: string; items: TimelineEntry[] }> = [];
    for (const entry of entries) {
      const existing = groups.find((group) => group.key === entry.monthKey);
      if (existing) {
        existing.items.push(entry);
      } else {
        groups.push({ key: entry.monthKey, items: [entry] });
      }
    }
    return groups;
  }, [filteredGoals, milestoneFilter]);

  const renderMilestoneStatusPill = (milestone: RoadmapMilestone) => {
    if (milestone.isCompleted) {
      return <SimplePill label="Completed" tone="brand" />;
    }
    if (milestone.isOverdue) {
      return <SimplePill label="Overdue" tone="danger" />;
    }
    if (milestone.isUpcoming) {
      return <SimplePill label="Upcoming" tone="warning" />;
    }
    return <SimplePill label="Planned" tone="neutral" />;
  };

  const renderBody = () => {
    if (roadmapQuery.isPending) {
      return <LoadingView label={t("Loading roadmap...")} />;
    }

    if (roadmapQuery.isError) {
      return (
        <View style={styles.stateWrapper}>
          <ErrorView
            title={t("Unable to load roadmap")}
            message={getApiErrorMessage(roadmapQuery.error)}
            onRetry={() => void roadmapQuery.refetch()}
            isRetrying={roadmapQuery.isFetching}
          />
        </View>
      );
    }

    const { summary, goals } = roadmapQuery.data;

    if (goals.length === 0) {
      return (
        <View style={styles.stateWrapper}>
          <EmptyView
            icon="map-outline"
            title={t("No goals on your roadmap")}
            description={t(
              "Create goals and add milestones with target dates to visualize your 2027 roadmap.",
            )}
            action={
              <Button
                label={t("Create goal")}
                fullWidth={false}
                onPress={() => router.push("/goal-form")}
              />
            }
          />
        </View>
      );
    }

    return (
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={roadmapQuery.isFetching && !roadmapQuery.isPending}
            onRefresh={() => void roadmapQuery.refetch()}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        }
      >
        <View style={styles.statsGrid}>
          <Card style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.textPrimary }]}>
              {summary.totalGoals}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
              {t("Goals")}
            </Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.brand }]}>
              {summary.completedMilestones}/{summary.totalMilestones}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
              {t("Completed")}
            </Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.warning }]}>
              {summary.upcomingMilestones}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
              {t("Upcoming")}
            </Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={[styles.statValue, { color: colors.crimson }]}>
              {summary.overdueMilestones}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
              {t("Overdue")}
            </Text>
          </Card>
        </View>

        <View
          style={[
            styles.segmented,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}
        >
          {(["goals", "timeline"] as const).map((mode) => {
            const active = viewMode === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => setViewMode(mode)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.segmentButton,
                  active && { backgroundColor: colors.surface },
                ]}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    { color: active ? colors.brand : colors.textSecondary },
                  ]}
                >
                  {mode === "goals" ? t("Goals overview") : t("Timeline")}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Pressable
            onPress={() => setGoalStatusFilter("ALL")}
            style={[
              styles.filterChip,
              {
                backgroundColor:
                  goalStatusFilter === "ALL" ? colors.brand : colors.surface,
                borderColor:
                  goalStatusFilter === "ALL" ? colors.brand : colors.border,
              },
            ]}
          >
            <Text
              style={[
                styles.filterChipText,
                {
                  color:
                    goalStatusFilter === "ALL"
                      ? colors.onBrand
                      : colors.textSecondary,
                },
              ]}
            >
              {t("All goals")}
            </Text>
          </Pressable>
          {GOAL_STATUS_OPTIONS.map((option) => {
            const active = goalStatusFilter === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setGoalStatusFilter(option.value)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.brand : colors.surface,
                    borderColor: active ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: active ? colors.onBrand : colors.textSecondary },
                  ]}
                >
                  {t(option.label)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(["ALL", "UPCOMING", "OVERDUE", "COMPLETED"] as const).map(
            (state) => {
              const active = milestoneFilter === state;
              const label =
                state === "ALL"
                  ? "All milestones"
                  : state === "UPCOMING"
                    ? "Upcoming"
                    : state === "OVERDUE"
                      ? "Overdue"
                      : "Completed";
              return (
                <Pressable
                  key={state}
                  onPress={() => setMilestoneFilter(state)}
                  style={[
                    styles.filterChip,
                    {
                      backgroundColor: active
                        ? colors.brandSoft
                        : colors.surface,
                      borderColor: active ? colors.brand : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      { color: active ? colors.brand : colors.textSecondary },
                    ]}
                  >
                    {t(label)}
                  </Text>
                </Pressable>
              );
            },
          )}
        </ScrollView>

        {viewMode === "goals" ? (
          filteredGoals.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                {t("No goals match the selected filter.")}
              </Text>
            </Card>
          ) : (
            filteredGoals.map((goal) => {
              const visibleMilestones = goal.milestones.filter((m) =>
                milestoneMatchesFilter(m, milestoneFilter),
              );
              const percent =
                goal.progressPercent ??
                (goal.targetMinutes && goal.targetMinutes > 0
                  ? (goal.loggedMinutes / goal.targetMinutes) * 100
                  : null);
              const barPercent =
                percent === null ? null : Math.min(100, Math.max(0, percent));

              return (
                <Card key={goal.id} style={styles.goalCard}>
                  <Pressable
                    onPress={() => router.push(`/goals/${goal.id}`)}
                    accessibilityRole="button"
                    style={styles.goalHeader}
                  >
                    <View style={styles.goalHeaderText}>
                      <Text
                        style={[
                          styles.goalTitle,
                          { color: colors.textPrimary },
                        ]}
                        numberOfLines={2}
                      >
                        {goal.title}
                      </Text>
                      <View style={styles.badgeRow}>
                        <GoalStatusBadge status={goal.status} />
                        <GoalPeriodBadge period={goal.period} />
                      </View>
                    </View>
                    <Ionicons
                      name={isRTL ? "chevron-back" : "chevron-forward"}
                      size={18}
                      color={colors.textMuted}
                    />
                  </Pressable>

                  <View style={styles.progressBlock}>
                    {barPercent !== null && goal.targetMinutes ? (
                      <>
                        <View style={styles.progressLabels}>
                          <Text
                            style={[
                              styles.metaText,
                              { color: colors.textSecondary },
                            ]}
                          >
                            {formatHours(goal.loggedMinutes)} /{" "}
                            {formatHours(goal.targetMinutes)}
                          </Text>
                          <Text
                            style={[
                              styles.percentText,
                              { color: colors.brand },
                            ]}
                          >
                            {formatPercent(percent)}
                          </Text>
                        </View>
                        <ProgressBar percent={barPercent} height={6} />
                      </>
                    ) : (
                      <Text
                        style={[
                          styles.metaText,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {formatHours(goal.loggedMinutes)} {t("tracked")} ·{" "}
                        {goal.milestoneSummary.completed}/
                        {goal.milestoneSummary.total} {t("milestones")}
                      </Text>
                    )}
                  </View>

                  {visibleMilestones.length > 0 ? (
                    <View
                      style={[
                        styles.milestonesWrap,
                        { borderTopColor: colors.border },
                      ]}
                    >
                      {visibleMilestones.map((milestone, index) => (
                        <View
                          key={milestone.id}
                          style={[
                            styles.milestoneItem,
                            index > 0 && {
                              borderTopWidth: 1,
                              borderTopColor: colors.border,
                            },
                          ]}
                        >
                          <View style={styles.milestoneRow}>
                            <Pressable
                              onPress={() =>
                                toggleMilestoneMutation.mutate(milestone)
                              }
                              disabled={toggleMilestoneMutation.isPending}
                              accessibilityRole="checkbox"
                              accessibilityState={{
                                checked: milestone.isCompleted,
                              }}
                              hitSlop={8}
                            >
                              <Ionicons
                                name={
                                  milestone.isCompleted
                                    ? "checkmark-circle"
                                    : "ellipse-outline"
                                }
                                size={22}
                                color={
                                  milestone.isCompleted
                                    ? colors.brand
                                    : milestone.isOverdue
                                      ? colors.crimson
                                      : colors.textMuted
                                }
                              />
                            </Pressable>
                            <View style={styles.milestoneText}>
                              <Text
                                style={[
                                  styles.milestoneTitle,
                                  {
                                    color: milestone.isCompleted
                                      ? colors.textMuted
                                      : colors.textPrimary,
                                    textDecorationLine: milestone.isCompleted
                                      ? "line-through"
                                      : "none",
                                  },
                                ]}
                              >
                                {milestone.title}
                              </Text>
                              <Text
                                style={[
                                  styles.metaText,
                                  { color: colors.textSecondary },
                                ]}
                              >
                                {milestone.dueDate
                                  ? formatDateOnly(milestone.dueDate)
                                  : t("No due date")}{" "}
                                · {milestone.taskSummary.completed}/
                                {milestone.taskSummary.total} {t("tasks")}
                              </Text>
                            </View>
                            {renderMilestoneStatusPill(milestone)}
                          </View>

                          {milestone.tasks.length > 0 ? (
                            <View style={styles.milestoneTasks}>
                              {milestone.tasks.map((task) => (
                                <Pressable
                                  key={task.id}
                                  onPress={() =>
                                    router.push(`/tasks/${task.id}`)
                                  }
                                  accessibilityRole="button"
                                  style={[
                                    styles.taskPillRow,
                                    { backgroundColor: colors.surfaceMuted },
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.taskPillTitle,
                                      { color: colors.textPrimary },
                                    ]}
                                    numberOfLines={1}
                                  >
                                    {task.title}
                                  </Text>
                                  <TaskStatusBadge status={task.status} />
                                </Pressable>
                              ))}
                            </View>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text
                      style={[
                        styles.emptyInline,
                        {
                          color: colors.textMuted,
                          borderTopColor: colors.border,
                        },
                      ]}
                    >
                      {t("No milestones match the selected filter.")}
                    </Text>
                  )}
                </Card>
              );
            })
          )
        ) : timelineGroups.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              {t("No milestones match the selected filter.")}
            </Text>
          </Card>
        ) : (
          timelineGroups.map((group) => (
            <View key={group.key} style={styles.timelineGroup}>
              <Text
                style={[styles.timelineMonth, { color: colors.textPrimary }]}
              >
                {formatMonthGroup(group.key, language)}
              </Text>
              {group.items.map((item) => (
                <View key={item.milestone.id} style={styles.timelineRow}>
                  <View style={styles.timelineAxis}>
                    <View
                      style={[
                        styles.timelineDot,
                        {
                          backgroundColor: item.milestone.isCompleted
                            ? colors.brand
                            : item.milestone.isOverdue
                              ? colors.crimson
                              : colors.warning,
                        },
                      ]}
                    />
                    <View
                      style={[
                        styles.timelineLine,
                        { backgroundColor: colors.border },
                      ]}
                    />
                  </View>
                  <Card style={styles.timelineCard}>
                    <View style={styles.milestoneRow}>
                      <Pressable
                        onPress={() =>
                          toggleMilestoneMutation.mutate(item.milestone)
                        }
                        disabled={toggleMilestoneMutation.isPending}
                        accessibilityRole="checkbox"
                        accessibilityState={{
                          checked: item.milestone.isCompleted,
                        }}
                        hitSlop={8}
                      >
                        <Ionicons
                          name={
                            item.milestone.isCompleted
                              ? "checkmark-circle"
                              : "ellipse-outline"
                          }
                          size={22}
                          color={
                            item.milestone.isCompleted
                              ? colors.brand
                              : item.milestone.isOverdue
                                ? colors.crimson
                                : colors.textMuted
                          }
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => router.push(`/goals/${item.goal.id}`)}
                        style={styles.milestoneText}
                      >
                        <Text
                          style={[
                            styles.milestoneTitle,
                            {
                              color: item.milestone.isCompleted
                                ? colors.textMuted
                                : colors.textPrimary,
                              textDecorationLine: item.milestone.isCompleted
                                ? "line-through"
                                : "none",
                            },
                          ]}
                        >
                          {item.milestone.title}
                        </Text>
                        <Text
                          style={[
                            styles.metaText,
                            { color: colors.textSecondary },
                          ]}
                          numberOfLines={1}
                        >
                          {item.goal.title} ·{" "}
                          {item.milestone.dueDate
                            ? formatDateOnly(item.milestone.dueDate)
                            : t("No due date")}
                        </Text>
                      </Pressable>
                      {renderMilestoneStatusPill(item.milestone)}
                    </View>
                  </Card>
                </View>
              ))}
            </View>
          ))
        )}
      </ScrollView>
    );
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t("Roadmap")}
        subtitle={t("Goals, milestones, and timeline")}
        right={
          <IconButton
            icon="add"
            tone="brand"
            accessibilityLabel={t("Create goal")}
            onPress={() => router.push("/goal-form")}
          />
        }
      />

      {renderBody()}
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
    gap: 14,
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statCard: {
    flexBasis: "46%",
    flexGrow: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "flex-start",
    gap: 2,
  },
  statValue: {
    fontSize: 20,
    fontWeight: "700",
  },
  statLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  segmented: {
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  segmentButton: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 8,
    alignItems: "center",
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
  filterRow: {
    gap: 8,
  },
  filterChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  goalCard: {
    gap: 12,
  },
  goalHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  goalHeaderText: {
    flex: 1,
    gap: 6,
  },
  goalTitle: {
    fontSize: 17,
    fontWeight: "700",
    lineHeight: 22,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  progressBlock: {
    gap: 6,
  },
  progressLabels: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  metaText: {
    fontSize: 12,
  },
  percentText: {
    fontSize: 12,
    fontWeight: "700",
  },
  milestonesWrap: {
    borderTopWidth: 1,
    paddingTop: 6,
  },
  milestoneItem: {
    paddingVertical: 10,
    gap: 8,
  },
  milestoneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  milestoneText: {
    flex: 1,
    gap: 2,
  },
  milestoneTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  milestoneTasks: {
    gap: 6,
    paddingStart: 32,
  },
  taskPillRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  taskPillTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: "500",
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: 20,
  },
  emptyText: {
    fontSize: 13,
    textAlign: "center",
  },
  emptyInline: {
    borderTopWidth: 1,
    paddingTop: 10,
    fontSize: 12,
    textAlign: "center",
  },
  timelineGroup: {
    gap: 8,
  },
  timelineMonth: {
    fontSize: 15,
    fontWeight: "700",
    marginTop: 4,
  },
  timelineRow: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: 10,
  },
  timelineAxis: {
    width: 14,
    alignItems: "center",
  },
  timelineDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 18,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    marginTop: 4,
  },
  timelineCard: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
});
