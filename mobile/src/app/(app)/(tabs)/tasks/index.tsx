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
import {
  addDays,
  addMonths,
  addWeeks,
  endOfWeek,
  format,
  startOfWeek,
} from "date-fns";
import { ar, enUS } from "date-fns/locale";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer, ScreenHeader } from "../../../../components/layout/Screen";
import { RecurringTasksView } from "../../../../features/recurring/RecurringTasksView";
import CalendarScreen from "../calendar";
import {
  SimplePill,
  TaskPriorityBadge,
  TaskStatusBadge,
} from "../../../../components/ui/Badges";
import { Card } from "../../../../components/ui/Card";
import { IconButton } from "../../../../components/ui/IconButton";
import {
  EmptyView,
  ErrorView,
  LoadingView,
} from "../../../../components/ui/States";
import { useI18n } from "../../../../features/i18n/I18nContext";
import { isTaskCompleted } from "../../../../lib/constants";
import {
  formatDateOnly,
  formatMinutes,
  parseDateOnly,
  todayDateOnly,
} from "../../../../lib/dates";
import { getApiErrorMessage } from "../../../../services/api/client";
import { getGoals } from "../../../../services/api/goals";
import { invalidateTaskRelated } from "../../../../services/api/invalidation";
import { queryKeys } from "../../../../services/api/queryKeys";
import { getTasks, updateTask } from "../../../../services/api/tasks";
import { useAppTheme } from "../../../../theme/ThemeContext";
import type { Task, TaskPeriod } from "../../../../types/api";

type CompletionFilter = "ALL" | "ACTIVE" | "COMPLETED";

const PERIOD_OPTIONS: Array<{ value: TaskPeriod; label: string }> = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
];

const FILTERS: Array<{ value: CompletionFilter; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "ACTIVE", label: "Not completed" },
  { value: "COMPLETED", label: "Completed" },
];

function shiftAnchor(anchorDate: string, period: TaskPeriod, dir: -1 | 1) {
  const base = parseDateOnly(anchorDate) ?? new Date();
  const next =
    period === "daily"
      ? addDays(base, dir)
      : period === "weekly"
        ? addWeeks(base, dir)
        : addMonths(base, dir);
  return format(next, "yyyy-MM-dd");
}

function TaskCard({
  task,
  onPress,
  onToggle,
  toggling,
}: {
  task: Task;
  onPress: () => void;
  onToggle: () => void;
  toggling: boolean;
}) {
  const { colors } = useAppTheme();
  const { t, isRTL } = useI18n();
  const completed = isTaskCompleted(task.status);
  const subtaskCount = task._count?.subtasks ?? task.subtasks?.length ?? 0;
  const completedSubtasks = task.subtasks
    ? task.subtasks.filter((subtask) => isTaskCompleted(subtask.status)).length
    : null;

  return (
    <Card style={styles.taskCard}>
      <View style={styles.taskTop}>
        <Pressable
          onPress={onToggle}
          disabled={toggling}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: completed }}
          accessibilityLabel={
            completed ? t("Reopen task") : t("Mark as completed")
          }
          hitSlop={8}
          style={styles.checkHit}
        >
          <Ionicons
            name={completed ? "checkmark-circle" : "ellipse-outline"}
            size={24}
            color={completed ? colors.brand : colors.textMuted}
          />
        </Pressable>

        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${t("Open task")} ${task.title}`}
          style={({ pressed }) => [
            styles.taskContent,
            { opacity: pressed ? 0.75 : 1 },
          ]}
        >
          <View style={styles.taskTitleRow}>
            <Text
              style={[
                styles.taskTitle,
                {
                  color: completed ? colors.textMuted : colors.textPrimary,
                  textDecorationLine: completed ? "line-through" : "none",
                },
              ]}
              numberOfLines={2}
            >
              {task.title}
            </Text>
            <Ionicons
              name={isRTL ? "chevron-back" : "chevron-forward"}
              size={18}
              color={colors.textMuted}
            />
          </View>

          <View style={styles.badgeRow}>
            <TaskStatusBadge status={task.status} />
            <TaskPriorityBadge priority={task.priority} />
          </View>

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Ionicons
                name="calendar-outline"
                size={13}
                color={colors.textSecondary}
              />
              <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                {formatDateOnly(task.dueDate, t("No due date"))}
              </Text>
            </View>
            {task.goal ? (
              <View style={[styles.metaItem, styles.metaGrow]}>
                <Ionicons
                  name="flag-outline"
                  size={13}
                  color={colors.textSecondary}
                />
                <Text
                  style={[styles.metaText, { color: colors.textSecondary }]}
                  numberOfLines={1}
                >
                  {task.goal.title}
                </Text>
              </View>
            ) : null}
          </View>

          {subtaskCount > 0 || task.estimatedMinutes !== null ? (
            <View style={[styles.footerRow, { borderTopColor: colors.border }]}>
              {subtaskCount > 0 ? (
                <View style={styles.metaItem}>
                  <Ionicons
                    name="list-outline"
                    size={13}
                    color={colors.textSecondary}
                  />
                  <Text
                    style={[styles.metaText, { color: colors.textSecondary }]}
                  >
                    {completedSubtasks !== null
                      ? `${completedSubtasks}/${subtaskCount} ${t("subtasks")}`
                      : `${subtaskCount} ${
                          subtaskCount === 1 ? t("subtask") : t("subtasks")
                        }`}
                  </Text>
                </View>
              ) : (
                <View />
              )}
              {task.estimatedMinutes !== null ? (
                <View style={styles.metaItem}>
                  <Ionicons
                    name="hourglass-outline"
                    size={13}
                    color={colors.textSecondary}
                  />
                  <Text
                    style={[styles.metaText, { color: colors.textSecondary }]}
                  >
                    {formatMinutes(task.estimatedMinutes)} {t("estimate")}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </Pressable>
      </View>
    </Card>
  );
}

function TaskListRow({
  task,
  onPress,
  onToggle,
  toggling,
}: {
  task: Task;
  onPress: () => void;
  onToggle: () => void;
  toggling: boolean;
}) {
  const { colors } = useAppTheme();
  const { t, isRTL } = useI18n();
  const completed = isTaskCompleted(task.status);

  return (
    <Card style={styles.listRow}>
      <Pressable
        onPress={onToggle}
        disabled={toggling}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: completed }}
        accessibilityLabel={
          completed ? t("Reopen task") : t("Mark as completed")
        }
        hitSlop={8}
        style={styles.checkHit}
      >
        <Ionicons
          name={completed ? "checkmark-circle" : "ellipse-outline"}
          size={22}
          color={completed ? colors.brand : colors.textMuted}
        />
      </Pressable>

      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${t("Open task")} ${task.title}`}
        style={({ pressed }) => [
          styles.listContent,
          { opacity: pressed ? 0.75 : 1 },
        ]}
      >
        <Text
          style={[
            styles.listTitle,
            {
              color: completed ? colors.textMuted : colors.textPrimary,
              textDecorationLine: completed ? "line-through" : "none",
            },
          ]}
          numberOfLines={1}
        >
          {task.title}
        </Text>
        <View style={styles.listMetaRow}>
          <TaskPriorityBadge priority={task.priority} />
          <View style={styles.metaItem}>
            <Ionicons
              name="calendar-outline"
              size={12}
              color={colors.textSecondary}
            />
            <Text
              style={[styles.metaText, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {formatDateOnly(task.dueDate, t("No due date"))}
            </Text>
          </View>
          {task.goal ? (
            <View style={[styles.metaItem, styles.metaGrow]}>
              <Ionicons
                name="flag-outline"
                size={12}
                color={colors.textSecondary}
              />
              <Text
                style={[styles.metaText, { color: colors.textSecondary }]}
                numberOfLines={1}
              >
                {task.goal.title}
              </Text>
            </View>
          ) : null}
        </View>
      </Pressable>

      <Ionicons
        name={isRTL ? "chevron-back" : "chevron-forward"}
        size={16}
        color={colors.textMuted}
      />
    </Card>
  );
}

export default function TasksScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t, language, isRTL } = useI18n();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ goalId?: string; view?: string }>();
  const goalIdFilter =
    typeof params.goalId === "string" && params.goalId ? params.goalId : "";
  const [pageView, setPageView] = useState<"tasks" | "calendar" | "recurring">(
    params.view === "calendar"
      ? "calendar"
      : params.view === "recurring"
        ? "recurring"
        : "tasks",
  );

  const [period, setPeriod] = useState<TaskPeriod>("daily");
  const [anchorDate, setAnchorDate] = useState<string>(() => todayDateOnly());
  const [viewMode, setViewMode] = useState<"board" | "list">("board");
  const [completionFilter, setCompletionFilter] =
    useState<CompletionFilter>("ALL");

  const tzOffsetMinutes = useMemo(() => new Date().getTimezoneOffset(), []);
  const dateLocale = language === "ar" ? ar : enUS;

  const goalsQuery = useQuery({
    queryKey: queryKeys.goals,
    queryFn: getGoals,
    enabled: Boolean(goalIdFilter),
  });

  const filteredGoalTitle = useMemo(() => {
    if (!goalIdFilter) return null;
    return (
      goalsQuery.data?.find((goal) => goal.id === goalIdFilter)?.title ?? null
    );
  }, [goalIdFilter, goalsQuery.data]);

  const tasksQuery = useQuery({
    queryKey: [
      ...queryKeys.tasksPeriod(period, anchorDate),
      goalIdFilter || "all-goals",
    ],
    queryFn: () =>
      getTasks({
        period,
        date: anchorDate,
        tzOffsetMinutes,
        goalId: goalIdFilter || undefined,
      }),
  });

  const toggleMutation = useMutation({
    mutationFn: (task: Task) =>
      updateTask(task.id, {
        status: isTaskCompleted(task.status) ? "TODO" : "DONE",
      }),
    onSuccess: () => invalidateTaskRelated(queryClient),
    onError: (mutationError) =>
      Alert.alert(
        t("Unable to update task"),
        getApiErrorMessage(mutationError),
      ),
  });

  const periodLabel = useMemo(() => {
    const base = parseDateOnly(anchorDate) ?? new Date();
    if (period === "daily") {
      return format(base, "EEE, MMM d, yyyy", { locale: dateLocale });
    }
    if (period === "weekly") {
      const start = startOfWeek(base, { weekStartsOn: 1 });
      const end = endOfWeek(base, { weekStartsOn: 1 });
      return `${format(start, "MMM d", { locale: dateLocale })} – ${format(
        end,
        "MMM d, yyyy",
        { locale: dateLocale },
      )}`;
    }
    return format(base, "MMMM yyyy", { locale: dateLocale });
  }, [anchorDate, period, dateLocale]);

  const filteredTasks = useMemo(() => {
    const list = tasksQuery.data ?? [];
    if (completionFilter === "COMPLETED") {
      return list.filter((task) => isTaskCompleted(task.status));
    }
    if (completionFilter === "ACTIVE") {
      return list.filter((task) => !isTaskCompleted(task.status));
    }
    return list;
  }, [tasksQuery.data, completionFilter]);

  const counts = useMemo(() => {
    const list = tasksQuery.data ?? [];
    const completed = list.filter((task) => isTaskCompleted(task.status)).length;
    return {
      all: list.length,
      completed,
      active: list.length - completed,
    };
  }, [tasksQuery.data]);

  const isToday = anchorDate === todayDateOnly();

  const stateContent = () => {
    if (tasksQuery.isPending) {
      return <LoadingView label={t("Loading tasks...")} />;
    }

    if (tasksQuery.isError) {
      return (
        <View style={styles.stateWrapper}>
          <ErrorView
            title={t("Unable to load tasks")}
            message={getApiErrorMessage(tasksQuery.error)}
            onRetry={() => void tasksQuery.refetch()}
            isRetrying={tasksQuery.isFetching}
          />
        </View>
      );
    }

    if (filteredTasks.length === 0) {
      return (
        <View style={styles.stateWrapper}>
          <EmptyView
            icon="checkbox-outline"
            title={
              completionFilter === "ALL"
                ? t("No tasks in this period")
                : completionFilter === "COMPLETED"
                  ? t("No completed tasks")
                  : t("All tasks completed")
            }
            description={
              completionFilter === "ALL"
                ? t("Add a task for this period or navigate to another date.")
                : t("Try another filter or create a new task.")
            }
            action={
              completionFilter === "ALL" ? (
                <IconButton
                  icon="add"
                  tone="brand"
                  accessibilityLabel={t("Create your first task")}
                  onPress={() =>
                    router.push(
                      goalIdFilter
                        ? `/task-form?goalId=${goalIdFilter}&dueDate=${anchorDate}`
                        : `/task-form?dueDate=${anchorDate}`,
                    )
                  }
                />
              ) : (
                <IconButton
                  icon="close"
                  accessibilityLabel={t("Clear filter")}
                  onPress={() => setCompletionFilter("ALL")}
                />
              )
            }
          />
        </View>
      );
    }

    const buckets: Array<{
      key: "ACTIVE" | "COMPLETED";
      tasks: Task[];
    }> = [
      {
        key: "ACTIVE",
        tasks: filteredTasks.filter(
          (task) => !isTaskCompleted(task.status),
        ),
      },
      {
        key: "COMPLETED",
        tasks: filteredTasks.filter((task) =>
          isTaskCompleted(task.status),
        ),
      },
    ];

    return (
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={tasksQuery.isFetching}
            onRefresh={() => void tasksQuery.refetch()}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        }
      >
        {buckets.map((bucket) => {
          const isCompletedBucket = bucket.key === "COMPLETED";
          const bucketLabel = isCompletedBucket
            ? t("Completed")
            : t("Not completed");
          return (
            <View
              key={bucket.key}
              accessibilityLabel={`${bucketLabel} ${t("tasks")}`}
              style={[
                styles.bucket,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                },
              ]}
            >
              <View style={styles.bucketHeader}>
                <SimplePill
                  label={isCompletedBucket ? "Completed" : "Not completed"}
                  tone={isCompletedBucket ? "brand" : "neutral"}
                />
                <Text
                  style={[styles.bucketCount, { color: colors.textMuted }]}
                >
                  {bucket.tasks.length}
                </Text>
              </View>

              {bucket.tasks.length === 0 ? (
                <Text
                  style={[
                    styles.bucketEmpty,
                    {
                      color: colors.textMuted,
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  {t(
                    viewMode === "board"
                      ? "No tasks here. Drop a task or toggle completion."
                      : "No tasks in this status.",
                  )}
                </Text>
              ) : (
                <View style={styles.bucketTasks}>
                  {bucket.tasks.map((task) =>
                    viewMode === "board" ? (
                      <TaskCard
                        key={task.id}
                        task={task}
                        onPress={() => router.push(`/tasks/${task.id}`)}
                        onToggle={() => toggleMutation.mutate(task)}
                        toggling={
                          toggleMutation.isPending &&
                          toggleMutation.variables?.id === task.id
                        }
                      />
                    ) : (
                      <TaskListRow
                        key={task.id}
                        task={task}
                        onPress={() => router.push(`/tasks/${task.id}`)}
                        onToggle={() => toggleMutation.mutate(task)}
                        toggling={
                          toggleMutation.isPending &&
                          toggleMutation.variables?.id === task.id
                        }
                      />
                    ),
                  )}
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    );
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t("Tasks")}
        subtitle={t("Daily, weekly, and monthly planning")}
        right={
          pageView === "tasks" ? (
            <IconButton
              icon="add"
              tone="brand"
              accessibilityLabel={t("Create task")}
              onPress={() =>
                router.push(
                  goalIdFilter
                    ? `/task-form?goalId=${goalIdFilter}&dueDate=${anchorDate}`
                    : `/task-form?dueDate=${anchorDate}`,
                )
              }
            />
          ) : undefined
        }
      />

      <View style={styles.viewSwitchWrap}>
        <View
          style={[
            styles.segmented,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}
        >
          {(
            [
              { value: "tasks", label: "Tasks" },
              { value: "calendar", label: "Calendar" },
              { value: "recurring", label: "Recurring" },
            ] as const
          ).map((option) => {
            const active = pageView === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setPageView(option.value)}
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
                  {t(option.label)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {pageView === "calendar" ? (
        <View style={styles.flex}>
          <CalendarScreen embedded />
        </View>
      ) : pageView === "recurring" ? (
        <View style={styles.flex}>
          <RecurringTasksView />
        </View>
      ) : (
        <>
      {goalIdFilter ? (
        <View style={styles.goalBannerWrap}>
          <View
            style={[
              styles.goalBanner,
              {
                backgroundColor: colors.brandSoft,
                borderColor: colors.brand,
              },
            ]}
          >
            <Ionicons name="flag-outline" size={14} color={colors.brand} />
            <Text
              style={[styles.goalBannerText, { color: colors.textPrimary }]}
              numberOfLines={1}
            >
              {t("Goal")}: {filteredGoalTitle ?? t("Selected goal")}
            </Text>
            <Pressable
              onPress={() => router.replace("/tasks")}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t("Clear goal filter")}
            >
              <Ionicons name="close" size={16} color={colors.textSecondary} />
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={styles.controls}>
        <View
          accessibilityLabel={t("Task view")}
          style={[
            styles.segmented,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}
        >
          {(
            [
              { value: "board", label: "Board", icon: "grid-outline" },
              { value: "list", label: "List", icon: "list-outline" },
            ] as const
          ).map((option) => {
            const active = viewMode === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setViewMode(option.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={[
                  styles.segmentButton,
                  active && { backgroundColor: colors.surface },
                ]}
              >
                <Ionicons
                  name={option.icon}
                  size={14}
                  color={active ? colors.brand : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.segmentLabel,
                    { color: active ? colors.brand : colors.textSecondary },
                  ]}
                >
                  {t(option.label)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View
          style={[
            styles.segmented,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}
        >
          {PERIOD_OPTIONS.map((option) => {
            const active = period === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setPeriod(option.value)}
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
                  {t(option.label)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View
          style={[
            styles.stepper,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <IconButton
            icon={isRTL ? "chevron-forward" : "chevron-back"}
            accessibilityLabel={t("Previous period")}
            onPress={() =>
              setAnchorDate((prev) => shiftAnchor(prev, period, -1))
            }
          />
          <Pressable
            onPress={() => setAnchorDate(todayDateOnly())}
            style={styles.stepperCenter}
            accessibilityRole="button"
            accessibilityLabel={t("Jump to today")}
          >
            <Text
              style={[styles.stepperLabel, { color: colors.textPrimary }]}
              numberOfLines={1}
            >
              {periodLabel}
            </Text>
            {!isToday ? (
              <Text style={[styles.todayHint, { color: colors.brand }]}>
                {t("Tap for today")}
              </Text>
            ) : null}
          </Pressable>
          <IconButton
            icon={isRTL ? "chevron-back" : "chevron-forward"}
            accessibilityLabel={t("Next period")}
            onPress={() =>
              setAnchorDate((prev) => shiftAnchor(prev, period, 1))
            }
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTERS.map((filter) => {
            const active = completionFilter === filter.value;
            const count =
              filter.value === "ALL"
                ? counts.all
                : filter.value === "COMPLETED"
                  ? counts.completed
                  : counts.active;

            return (
              <Pressable
                key={filter.value}
                onPress={() => setCompletionFilter(filter.value)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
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
                  {t(filter.label)} ({count})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.flex}>{stateContent()}</View>
        </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  viewSwitchWrap: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  goalBannerWrap: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  goalBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  goalBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
  controls: {
    paddingHorizontal: 16,
    gap: 10,
    paddingBottom: 10,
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
    paddingVertical: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 5,
    gap: 8,
  },
  stepperCenter: {
    flex: 1,
    alignItems: "center",
    gap: 1,
  },
  stepperLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
  todayHint: {
    fontSize: 11,
    fontWeight: "600",
  },
  filterRow: {
    gap: 8,
  },
  filterChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  stateWrapper: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 12,
  },
  bucket: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    gap: 10,
  },
  bucketHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingHorizontal: 2,
  },
  bucketCount: {
    fontSize: 12,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  bucketTasks: {
    gap: 8,
  },
  bucketEmpty: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 16,
    textAlign: "center",
    fontSize: 12,
    lineHeight: 17,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 11,
  },
  listContent: {
    flex: 1,
    gap: 6,
  },
  listTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  listMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  taskCard: {
    padding: 13,
  },
  taskTop: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  checkHit: {
    paddingTop: 1,
  },
  taskContent: {
    flex: 1,
    gap: 8,
  },
  taskTitleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  taskTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 21,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexShrink: 1,
  },
  metaGrow: {
    flexShrink: 1,
  },
  metaText: {
    fontSize: 12,
    flexShrink: 1,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    paddingTop: 8,
    gap: 8,
  },
});
