import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer } from "../../../components/layout/Screen";
import { StackHeader } from "../../../components/layout/StackHeader";
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from "../../../components/ui/Badges";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { IconButton } from "../../../components/ui/IconButton";
import { ErrorView, LoadingView } from "../../../components/ui/States";
import {
  TASK_STATUS_OPTIONS,
} from "../../../lib/constants";
import {
  formatDateOnly,
  formatDateTime,
  formatMinutes,
  formatTime,
} from "../../../lib/dates";
import { getApiErrorMessage } from "../../../services/api/client";
import { invalidateTaskRelated } from "../../../services/api/invalidation";
import { queryKeys } from "../../../services/api/queryKeys";
import {
  deleteTask,
  getTask,
  updateTask,
} from "../../../services/api/tasks";
import { useAppTheme } from "../../../theme/ThemeContext";
import type { TaskStatus } from "../../../types/api";

export default function TaskDetailScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ id?: string }>();
  const taskId = typeof params.id === "string" ? params.id : "";

  const { data: task, isPending, isError, error, refetch, isFetching } =
    useQuery({
      queryKey: queryKeys.task(taskId),
      queryFn: () => getTask(taskId),
      enabled: Boolean(taskId),
    });

  const statusMutation = useMutation({
    mutationFn: (status: TaskStatus) => updateTask(taskId, { status }),
    onSuccess: () => invalidateTaskRelated(queryClient),
    onError: (mutationError) =>
      Alert.alert("Unable to update task", getApiErrorMessage(mutationError)),
  });

  const deleteMutation = useMutation({
    mutationFn: () => deleteTask(taskId),
    onSuccess: async () => {
      await invalidateTaskRelated(queryClient);
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace("/tasks");
      }
    },
    onError: (mutationError) =>
      Alert.alert("Unable to delete task", getApiErrorMessage(mutationError)),
  });

  const handleDelete = () => {
    if (!task) return;

    Alert.alert(
      "Delete task",
      `Delete "${task.title}"? Its subtasks and time entries will also be removed. This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteMutation.mutate(),
        },
      ],
    );
  };

  const renderContent = () => {
    if (isPending) {
      return <LoadingView label="Loading task..." />;
    }

    if (isError || !task) {
      return (
        <View style={styles.stateWrapper}>
          <ErrorView
            title="Unable to load task"
            message={getApiErrorMessage(error)}
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        </View>
      );
    }

    const timeEntries = task.timeEntries ?? [];
    const activeEntry = timeEntries.find((entry) => entry.endAt === null);
    const loggedMinutes = timeEntries.reduce(
      (total, entry) =>
        total + (entry.endAt !== null ? (entry.durationMinutes ?? 0) : 0),
      0,
    );
    const isDone = task.status === "DONE" || task.status === "CANCELLED";

    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.summaryCard}>
          <Text
            style={[
              styles.taskTitle,
              {
                color: colors.textPrimary,
                textDecorationLine: isDone ? "line-through" : "none",
              },
            ]}
          >
            {task.title}
          </Text>

          <View style={styles.badgeRow}>
            <TaskStatusBadge status={task.status} />
            <TaskPriorityBadge priority={task.priority} />
          </View>

          {task.description ? (
            <Text style={[styles.description, { color: colors.textSecondary }]}>
              {task.description}
            </Text>
          ) : (
            <Text style={[styles.noDescription, { color: colors.textMuted }]}>
              No description added.
            </Text>
          )}

          <View style={[styles.metaGrid, { borderTopColor: colors.border }]}>
            <View style={styles.metaItem}>
              <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                DUE DATE
              </Text>
              <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
                {formatDateOnly(task.dueDate, "Not set")}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                ESTIMATE
              </Text>
              <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
                {task.estimatedMinutes !== null
                  ? formatMinutes(task.estimatedMinutes)
                  : "Not set"}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                TRACKED
              </Text>
              <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
                {formatMinutes(loggedMinutes)}
                {activeEntry ? " + running" : ""}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                COMPLETED
              </Text>
              <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
                {task.completedAt
                  ? formatDateOnly(task.completedAt)
                  : "Not yet"}
              </Text>
            </View>
          </View>

          {task.goal || task.milestone || task.parent ? (
            <View style={[styles.linksBlock, { borderTopColor: colors.border }]}>
              {task.goal ? (
                <Pressable
                  onPress={() => router.push(`/goals/${task.goal!.id}`)}
                  accessibilityRole="button"
                  style={[
                    styles.linkRow,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name="flag-outline"
                    size={15}
                    color={colors.brand}
                  />
                  <Text
                    style={[styles.linkText, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {task.goal.title}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={15}
                    color={colors.textMuted}
                  />
                </Pressable>
              ) : null}

              {task.milestone ? (
                <View
                  style={[
                    styles.linkRow,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name="git-commit-outline"
                    size={15}
                    color={colors.textSecondary}
                  />
                  <Text
                    style={[styles.linkText, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    {task.milestone.title}
                  </Text>
                </View>
              ) : null}

              {task.parent ? (
                <Pressable
                  onPress={() => router.push(`/tasks/${task.parent!.id}`)}
                  accessibilityRole="button"
                  style={[
                    styles.linkRow,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name="git-branch-outline"
                    size={15}
                    color={colors.brand}
                  />
                  <Text
                    style={[styles.linkText, { color: colors.textPrimary }]}
                    numberOfLines={1}
                  >
                    Parent: {task.parent.title}
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={15}
                    color={colors.textMuted}
                  />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <Button
            label={deleteMutation.isPending ? "Deleting..." : "Delete task"}
            variant="dangerGhost"
            size="sm"
            onPress={handleDelete}
            loading={deleteMutation.isPending}
            disabled={deleteMutation.isPending}
            icon={
              <Ionicons
                name="trash-outline"
                size={16}
                color={colors.crimson}
              />
            }
          />
        </Card>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Update status
          </Text>
          <View style={styles.statusGrid}>
            {TASK_STATUS_OPTIONS.map((option) => {
              const active = task.status === option.value;

              return (
                <Pressable
                  key={option.value}
                  onPress={() => {
                    if (!active) statusMutation.mutate(option.value);
                  }}
                  disabled={statusMutation.isPending}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.statusChip,
                    {
                      backgroundColor: active
                        ? colors.brand
                        : colors.surface,
                      borderColor: active ? colors.brand : colors.border,
                      opacity:
                        statusMutation.isPending && !active ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusChipText,
                      {
                        color: active ? colors.onBrand : colors.textSecondary,
                      },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Subtasks
            </Text>
            {!task.parentId ? (
              <Button
                label="Add subtask"
                variant="secondary"
                size="sm"
                fullWidth={false}
                onPress={() => router.push(`/task-form?parentId=${task.id}`)}
                icon={
                  <Ionicons name="add" size={16} color={colors.textPrimary} />
                }
              />
            ) : null}
          </View>

          <Card style={styles.listCard}>
            {task.subtasks.length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                {task.parentId
                  ? "Subtasks cannot be nested further."
                  : "No subtasks yet. Break this task into smaller steps."}
              </Text>
            ) : (
              task.subtasks.map((subtask, index) => (
                <Pressable
                  key={subtask.id}
                  onPress={() => router.push(`/tasks/${subtask.id}`)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.subtaskRow,
                    index > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                    },
                    pressed && { backgroundColor: colors.surfaceHover },
                  ]}
                >
                  <Ionicons
                    name={
                      subtask.status === "DONE"
                        ? "checkmark-circle"
                        : "ellipse-outline"
                    }
                    size={20}
                    color={
                      subtask.status === "DONE"
                        ? colors.brand
                        : colors.textMuted
                    }
                  />
                  <View style={styles.subtaskText}>
                    <Text
                      style={[
                        styles.subtaskTitle,
                        {
                          color:
                            subtask.status === "DONE"
                              ? colors.textMuted
                              : colors.textPrimary,
                          textDecorationLine:
                            subtask.status === "DONE"
                              ? "line-through"
                              : "none",
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {subtask.title}
                    </Text>
                    <Text
                      style={[
                        styles.subtaskMeta,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {formatDateOnly(subtask.dueDate, "No due date")}
                    </Text>
                  </View>
                  <TaskPriorityBadge priority={subtask.priority} />
                </Pressable>
              ))
            )}
          </Card>
        </View>

        <View>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Time entries
            </Text>
            <Button
              label="Time tracking"
              variant="secondary"
              size="sm"
              fullWidth={false}
              onPress={() => router.push("/time-tracking")}
              icon={
                <Ionicons
                  name="time-outline"
                  size={15}
                  color={colors.textPrimary}
                />
              }
            />
          </View>

          <Card style={styles.listCard}>
            {timeEntries.length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                No time tracked on this task yet.
              </Text>
            ) : (
              timeEntries.map((entry, index) => (
                <View
                  key={entry.id}
                  style={[
                    styles.timeRow,
                    index > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.timeText}>
                    <Text
                      style={[styles.timeTitle, { color: colors.textPrimary }]}
                    >
                      {entry.endAt === null
                        ? "Timer running"
                        : formatMinutes(entry.durationMinutes ?? 0)}
                    </Text>
                    <Text
                      style={[styles.timeMeta, { color: colors.textSecondary }]}
                    >
                      {formatDateTime(entry.startAt)}
                      {entry.endAt ? ` – ${formatTime(entry.endAt)}` : ""}
                    </Text>
                    {entry.note ? (
                      <Text
                        style={[
                          styles.timeNote,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {entry.note}
                      </Text>
                    ) : null}
                  </View>
                </View>
              ))
            )}
          </Card>
        </View>
      </ScrollView>
    );
  };

  return (
    <ScreenContainer>
      <StackHeader
        title="Task details"
        subtitle={task ? task.title : undefined}
        right={
          task ? (
            <IconButton
              icon="pencil-outline"
              accessibilityLabel="Edit task"
              onPress={() => router.push(`/task-form?id=${task.id}`)}
            />
          ) : undefined
        }
      />

      {renderContent()}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  stateWrapper: {
    paddingHorizontal: 16,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 18,
  },
  summaryCard: {
    gap: 12,
  },
  taskTitle: {
    fontSize: 19,
    fontWeight: "700",
    lineHeight: 25,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  noDescription: {
    fontSize: 13,
    fontStyle: "italic",
  },
  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    borderTopWidth: 1,
    paddingTop: 12,
    rowGap: 12,
  },
  metaItem: {
    width: "50%",
    gap: 3,
    paddingRight: 8,
  },
  metaLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  metaValue: {
    fontSize: 13,
    fontWeight: "600",
  },
  linksBlock: {
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 8,
  },
  linkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  linkText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
  },
  statusGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  statusChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  statusChipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  listCard: {
    padding: 0,
    overflow: "hidden",
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  subtaskRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  subtaskText: {
    flex: 1,
    gap: 2,
  },
  subtaskTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  subtaskMeta: {
    fontSize: 12,
  },
  timeRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  timeText: {
    gap: 3,
  },
  timeTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  timeMeta: {
    fontSize: 12,
  },
  timeNote: {
    fontSize: 12,
    fontStyle: "italic",
  },
});
