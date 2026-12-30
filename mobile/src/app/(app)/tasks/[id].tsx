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
import { useI18n } from "../../../features/i18n/I18nContext";
import { isTaskCompleted } from "../../../lib/constants";
import {
  formatDateOnly,
  formatDateTime,
  formatMinutes,
  formatTime,
} from "../../../lib/dates";
import { isTimeEntryPaused } from "../../../lib/timerAccounting";
import { getApiErrorMessage } from "../../../services/api/client";
import { invalidateTaskRelated } from "../../../services/api/invalidation";
import { queryKeys } from "../../../services/api/queryKeys";
import {
  deleteTask,
  getTask,
  updateTask,
} from "../../../services/api/tasks";
import { useAppTheme } from "../../../theme/ThemeContext";
import type { Task, TaskStatus } from "../../../types/api";

export default function TaskDetailScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t, isRTL } = useI18n();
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
    mutationFn: (payload: { id: string; status: TaskStatus }) =>
      updateTask(payload.id, { status: payload.status }),
    onSuccess: () => invalidateTaskRelated(queryClient),
    onError: (mutationError) =>
      Alert.alert(
        t("Unable to update task"),
        getApiErrorMessage(mutationError),
      ),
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
      Alert.alert(
        t("Unable to delete task"),
        getApiErrorMessage(mutationError),
      ),
  });

  const handleDelete = () => {
    if (!task) return;

    Alert.alert(
      t("Delete task"),
      t(
        'Delete "{title}"? Its subtasks and time entries will also be removed. This cannot be undone.',
        { title: task.title },
      ),
      [
        { text: t("Cancel"), style: "cancel" },
        {
          text: t("Delete"),
          style: "destructive",
          onPress: () => deleteMutation.mutate(),
        },
      ],
    );
  };

  const renderContent = () => {
    if (isPending) {
      return <LoadingView label={t("Loading task...")} />;
    }

    if (isError || !task) {
      return (
        <View style={styles.stateWrapper}>
          <ErrorView
            title={t("Unable to load task")}
            message={getApiErrorMessage(error)}
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        </View>
      );
    }

    const timeEntries = task.timeEntries ?? [];
    const activeEntry = timeEntries.find((entry) => entry.endAt === null);
    const activePaused = activeEntry ? isTimeEntryPaused(activeEntry) : false;
    const loggedMinutes = timeEntries.reduce(
      (total, entry) =>
        total + (entry.endAt !== null ? (entry.durationMinutes ?? 0) : 0),
      0,
    );
    const isDone = isTaskCompleted(task.status);

    const trackTimeHref = task.goalId
      ? `/time-tracking?goalId=${task.goalId}&taskId=${task.id}`
      : `/time-tracking?taskId=${task.id}`;

    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.summaryCard}>
          <Text
            style={[
              styles.taskTitle,
              {
                color: isDone ? colors.textMuted : colors.textPrimary,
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
              {t("No description added.")}
            </Text>
          )}

          <View style={[styles.metaGrid, { borderTopColor: colors.border }]}>
            <View style={styles.metaItem}>
              <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                {t("DUE DATE")}
              </Text>
              <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
                {formatDateOnly(task.dueDate, t("Not set"))}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                {t("ESTIMATE")}
              </Text>
              <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
                {task.estimatedMinutes !== null
                  ? formatMinutes(task.estimatedMinutes)
                  : t("Not set")}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                {t("TRACKED")}
              </Text>
              <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
                {formatMinutes(loggedMinutes)}
                {activeEntry
                  ? ` + ${activePaused ? t("paused") : t("running")}`
                  : ""}
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                {t("COMPLETED")}
              </Text>
              <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
                {task.completedAt
                  ? formatDateOnly(task.completedAt)
                  : t("Not yet")}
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
                    name={isRTL ? "chevron-back" : "chevron-forward"}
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
                    {t("Parent")}: {task.parent.title}
                  </Text>
                  <Ionicons
                    name={isRTL ? "chevron-back" : "chevron-forward"}
                    size={15}
                    color={colors.textMuted}
                  />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <View style={styles.actionsRow}>
            <Button
              label={isDone ? t("Reopen task") : t("Mark as completed")}
              variant={isDone ? "secondary" : "primary"}
              size="sm"
              loading={
                statusMutation.isPending &&
                statusMutation.variables?.id === task.id
              }
              disabled={statusMutation.isPending}
              onPress={() =>
                statusMutation.mutate({
                  id: task.id,
                  status: isDone ? "TODO" : "DONE",
                })
              }
              style={styles.actionFlex}
              icon={
                <Ionicons
                  name={isDone ? "refresh-outline" : "checkmark-circle-outline"}
                  size={16}
                  color={isDone ? colors.textPrimary : colors.onBrand}
                />
              }
            />
            <Button
              label={t("Track time")}
              variant="secondary"
              size="sm"
              onPress={() => router.push(trackTimeHref)}
              style={styles.actionFlex}
              icon={
                <Ionicons
                  name="time-outline"
                  size={16}
                  color={colors.textPrimary}
                />
              }
            />
          </View>

          <Button
            label={deleteMutation.isPending ? t("Deleting...") : t("Delete task")}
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
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("Subtasks")}
            </Text>
            {!task.parentId ? (
              <Button
                label={t("Add subtask")}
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
                  ? t("Subtasks cannot be nested further.")
                  : t("No subtasks yet. Break this task into smaller steps.")}
              </Text>
            ) : (
              task.subtasks.map((subtask: Task, index) => {
                const subDone = isTaskCompleted(subtask.status);
                return (
                  <View
                    key={subtask.id}
                    style={[
                      styles.subtaskRow,
                      index > 0 && {
                        borderTopWidth: 1,
                        borderTopColor: colors.border,
                      },
                    ]}
                  >
                    <Pressable
                      onPress={() =>
                        statusMutation.mutate({
                          id: subtask.id,
                          status: subDone ? "TODO" : "DONE",
                        })
                      }
                      disabled={statusMutation.isPending}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: subDone }}
                      hitSlop={8}
                    >
                      <Ionicons
                        name={subDone ? "checkmark-circle" : "ellipse-outline"}
                        size={22}
                        color={subDone ? colors.brand : colors.textMuted}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => router.push(`/tasks/${subtask.id}`)}
                      accessibilityRole="button"
                      style={styles.subtaskText}
                    >
                      <Text
                        style={[
                          styles.subtaskTitle,
                          {
                            color: subDone
                              ? colors.textMuted
                              : colors.textPrimary,
                            textDecorationLine: subDone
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
                        {formatDateOnly(subtask.dueDate, t("No due date"))}
                      </Text>
                    </Pressable>
                    <TaskPriorityBadge priority={subtask.priority} />
                  </View>
                );
              })
            )}
          </Card>
        </View>

        <View>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("Time entries")}
            </Text>
            <Button
              label={t("Open timer")}
              variant="secondary"
              size="sm"
              fullWidth={false}
              onPress={() => router.push(trackTimeHref)}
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
                {t("No time tracked on this task yet.")}
              </Text>
            ) : (
              timeEntries.map((entry, index) => {
                const isRunning = entry.endAt === null;
                const paused = isRunning && isTimeEntryPaused(entry);
                return (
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
                        style={[
                          styles.timeTitle,
                          { color: colors.textPrimary },
                        ]}
                      >
                        {isRunning
                          ? paused
                            ? t("Timer paused")
                            : t("Timer running")
                          : formatMinutes(entry.durationMinutes ?? 0)}
                      </Text>
                      <Text
                        style={[
                          styles.timeMeta,
                          { color: colors.textSecondary },
                        ]}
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
                );
              })
            )}
          </Card>
        </View>
      </ScrollView>
    );
  };

  return (
    <ScreenContainer>
      <StackHeader
        title={t("Task details")}
        subtitle={task ? task.title : undefined}
        right={
          task ? (
            <IconButton
              icon="pencil-outline"
              accessibilityLabel={t("Edit task")}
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
  actionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  actionFlex: {
    flex: 1,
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
