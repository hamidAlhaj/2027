import { useState } from "react";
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
import { useI18n } from "../../../../features/i18n/I18nContext";
import {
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
import {
  TASK_STATUS_LABELS,
  TASK_STATUS_OPTIONS,
} from "../../../../lib/constants";
import { formatDateOnly, formatMinutes } from "../../../../lib/dates";
import { getApiErrorMessage } from "../../../../services/api/client";
import { queryKeys } from "../../../../services/api/queryKeys";
import { getTasks } from "../../../../services/api/tasks";
import { useAppTheme } from "../../../../theme/ThemeContext";
import type { Task, TaskStatus } from "../../../../types/api";

type StatusFilter = TaskStatus | "ALL";

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: "ALL", label: "All" },
  ...TASK_STATUS_OPTIONS,
];

function TaskCard({ task, onPress }: { task: Task; onPress: () => void }) {
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const subtaskCount = task._count?.subtasks ?? task.subtasks?.length ?? 0;
  const completedSubtasks = task.subtasks
    ? task.subtasks.filter((subtask) => subtask.status === "DONE").length
    : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open task ${task.title}`}
      style={({ pressed }) => [{ opacity: pressed ? 0.85 : 1 }]}
    >
      <Card style={styles.taskCard}>
        <View style={styles.taskTop}>
          <Text
            style={[
              styles.taskTitle,
              {
                color:
                  task.status === "CANCELLED"
                    ? colors.textMuted
                    : colors.textPrimary,
                textDecorationLine:
                  task.status === "DONE" || task.status === "CANCELLED"
                    ? "line-through"
                    : "none",
              },
            ]}
            numberOfLines={2}
          >
            {task.title}
          </Text>
          <Ionicons
            name="chevron-forward"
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
                        subtaskCount === 1 ? "subtask" : "subtasks"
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
                  {formatMinutes(task.estimatedMinutes)} estimate
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </Card>
    </Pressable>
  );
}

export default function TasksScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.tasksList(statusFilter),
    queryFn: () => getTasks(statusFilter === "ALL" ? undefined : statusFilter),
  });

  const stateContent = () => {
    if (isPending) {
      return <LoadingView label={t("Loading tasks...")} />;
    }

    if (isError) {
      return (
        <View style={styles.stateWrapper}>
          <ErrorView
            title={t("Unable to load tasks")}
            message={getApiErrorMessage(error)}
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        </View>
      );
    }

    if (data.length === 0) {
      return (
        <View style={styles.stateWrapper}>
          <EmptyView
            icon="checkbox-outline"
            title={
              statusFilter === "ALL"
                ? t("No tasks yet")
                : t("No {status} tasks", {
                    status: t(TASK_STATUS_LABELS[statusFilter]),
                  })
            }
            description={
              statusFilter === "ALL"
                ? t("Create a task to start planning what needs to get done.")
                : t("Try another status filter or create a new task.")
            }
            action={
              statusFilter === "ALL" ? (
                <IconButton
                  icon="add"
                  tone="brand"
                  accessibilityLabel={t("Create your first task")}
                  onPress={() => router.push("/task-form")}
                />
              ) : (
                <IconButton
                  icon="close"
                  accessibilityLabel={t("Clear status filter")}
                  onPress={() => setStatusFilter("ALL")}
                />
              )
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
            refreshing={isFetching}
            onRefresh={() => void refetch()}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        }
      >
        {data.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            onPress={() => router.push(`/tasks/${task.id}`)}
          />
        ))}
      </ScrollView>
    );
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t("Tasks")}
        subtitle={t("Plan, organise and complete your work")}
        right={
          <IconButton
            icon="add"
            tone="brand"
            accessibilityLabel={t("Create task")}
            onPress={() => router.push("/task-form")}
          />
        }
      />

      <View style={styles.filterWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {FILTERS.map((filter) => {
            const active = statusFilter === filter.value;

            return (
              <Pressable
                key={filter.value}
                onPress={() => setStatusFilter(filter.value)}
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
                  {t(filter.label)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.flex}>{stateContent()}</View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  stateWrapper: {
    paddingHorizontal: 16,
    paddingTop: 4,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 10,
  },
  filterWrapper: {
    paddingBottom: 10,
  },
  filterRow: {
    paddingHorizontal: 16,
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
  taskCard: {
    gap: 9,
    padding: 14,
  },
  taskTop: {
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
    paddingTop: 9,
    gap: 8,
  },
});
