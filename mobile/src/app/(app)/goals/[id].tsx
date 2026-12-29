import { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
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
  GoalStatusBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
} from "../../../components/ui/Badges";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { IconButton } from "../../../components/ui/IconButton";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { ErrorView, LoadingView } from "../../../components/ui/States";
import { TextField } from "../../../components/ui/TextField";
import { useI18n } from "../../../features/i18n/I18nContext";
import {
  formatDateOnly,
  formatMinutes,
  formatPercent,
  fromDateInputValue,
  isValidDateInputValue,
} from "../../../lib/dates";
import { getApiErrorMessage } from "../../../services/api/client";
import { deleteGoal, getGoal } from "../../../services/api/goals";
import { invalidateGoalRelated } from "../../../services/api/invalidation";
import {
  createMilestone,
  updateMilestone,
} from "../../../services/api/milestones";
import { queryKeys } from "../../../services/api/queryKeys";
import { useAppTheme } from "../../../theme/ThemeContext";
import type { Milestone, Task } from "../../../types/api";

export default function GoalDetailScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{ id?: string }>();
  const goalId = typeof params.id === "string" ? params.id : "";

  const [milestoneModalOpen, setMilestoneModalOpen] = useState(false);
  const [milestoneTitle, setMilestoneTitle] = useState("");
  const [milestoneDue, setMilestoneDue] = useState("");
  const [milestoneErrors, setMilestoneErrors] = useState<Record<string, string>>(
    {},
  );
  const [milestoneFormError, setMilestoneFormError] = useState<string | null>(
    null,
  );

  const { data: goal, isPending, isError, error, refetch, isFetching } =
    useQuery({
      queryKey: queryKeys.goal(goalId),
      queryFn: () => getGoal(goalId),
      enabled: Boolean(goalId),
    });

  const toggleMilestoneMutation = useMutation({
    mutationFn: (milestone: Milestone) =>
      updateMilestone(milestone.id, { isCompleted: !milestone.isCompleted }),
    onSuccess: () => invalidateGoalRelated(queryClient),
    onError: (mutationError) =>
      Alert.alert(
        "Unable to update milestone",
        getApiErrorMessage(mutationError),
      ),
  });

  const createMilestoneMutation = useMutation({
    mutationFn: (payload: { title: string; dueDate?: string }) =>
      createMilestone(goalId, payload),
    onSuccess: async () => {
      await invalidateGoalRelated(queryClient);
      setMilestoneModalOpen(false);
      setMilestoneTitle("");
      setMilestoneDue("");
      setMilestoneErrors({});
      setMilestoneFormError(null);
    },
    onError: (mutationError) =>
      setMilestoneFormError(getApiErrorMessage(mutationError)),
  });

  const deleteGoalMutation = useMutation({
    mutationFn: () => deleteGoal(goalId),
    onSuccess: async () => {
      await invalidateGoalRelated(queryClient);
      router.replace("/goals");
    },
    onError: (mutationError) =>
      Alert.alert("Unable to delete goal", getApiErrorMessage(mutationError)),
  });

  const handleConfirmDelete = () => {
    if (!goal) return;

    Alert.alert(
      "Delete goal",
      `Delete "${goal.title}"? Its milestones and linked task relationships will be removed. This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteGoalMutation.mutate(),
        },
      ],
    );
  };

  const handleAddMilestone = () => {
    const errors: Record<string, string> = {};
    const trimmedTitle = milestoneTitle.trim();
    const trimmedDue = milestoneDue.trim();

    if (trimmedTitle.length < 2) {
      errors.title = "Title must be at least 2 characters.";
    } else if (trimmedTitle.length > 150) {
      errors.title = "Title must be 150 characters or fewer.";
    }

    if (trimmedDue && !isValidDateInputValue(trimmedDue)) {
      errors.dueDate = "Use the format YYYY-MM-DD.";
    }

    setMilestoneErrors(errors);
    setMilestoneFormError(null);
    if (Object.keys(errors).length > 0) return;

    createMilestoneMutation.mutate({
      title: trimmedTitle,
      dueDate: fromDateInputValue(trimmedDue) ?? undefined,
    });
  };

  const renderContent = () => {
    if (isPending) {
      return <LoadingView label={t("Loading goal...")} />;
    }

    if (isError || !goal) {
      return (
        <View style={styles.stateWrapper}>
          <ErrorView
            title={t("Unable to load goal")}
            message={getApiErrorMessage(error)}
            onRetry={() => void refetch()}
            isRetrying={isFetching}
          />
        </View>
      );
    }

    const percent =
      goal.progressPercent ??
      (goal.targetMinutes && goal.targetMinutes > 0
        ? (goal.loggedMinutes / goal.targetMinutes) * 100
        : null);
    const barPercent =
      percent === null ? null : Math.min(100, Math.max(0, percent));

    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <GoalStatusBadge status={goal.status} />
            <Text style={[styles.goalId, { color: colors.textMuted }]}>
              {t("Updated")} {formatDateOnly(goal.updatedAt)}
            </Text>
          </View>

          {goal.description ? (
            <Text style={[styles.description, { color: colors.textSecondary }]}>
              {goal.description}
            </Text>
          ) : null}

          <View style={styles.dateGrid}>
            <View style={styles.dateItem}>
              <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                {t("START")}
              </Text>
              <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
                {formatDateOnly(goal.startDate, t("Not set"))}
              </Text>
            </View>
            <View style={styles.dateItem}>
              <Text style={[styles.metaLabel, { color: colors.textMuted }]}>
                {t("TARGET")}
              </Text>
              <Text style={[styles.metaValue, { color: colors.textPrimary }]}>
                {formatDateOnly(goal.targetDate, t("Not set"))}
              </Text>
            </View>
          </View>

          <View style={[styles.timeBlock, { borderTopColor: colors.border }]}>
            <View style={styles.timeHeader}>
              <Text style={[styles.timeTitle, { color: colors.textPrimary }]}>
                {t("Time progress")}
              </Text>
              {percent !== null ? (
                <Text style={[styles.percent, { color: colors.brand }]}>
                  {formatPercent(percent)}
                </Text>
              ) : null}
            </View>
            {barPercent !== null && goal.targetMinutes ? (
              <>
                <ProgressBar percent={barPercent} height={8} />
                <Text
                  style={[styles.timeDetail, { color: colors.textSecondary }]}
                >
                  {formatMinutes(goal.loggedMinutes)} {t("of")}{" "}
                  {formatMinutes(goal.targetMinutes)} {t("tracked")} ·{" "}
                  {formatMinutes(goal.remainingMinutes ?? 0)} {t("remaining")}
                </Text>
              </>
            ) : (
              <Text
                style={[styles.timeDetail, { color: colors.textSecondary }]}
              >
                {formatMinutes(goal.loggedMinutes)} {t("tracked")} ·{" "}
                {t("no time target set")}
              </Text>
            )}
          </View>

          <View style={styles.countRow}>
            <View
              style={[
                styles.countBox,
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <Text style={[styles.countValue, { color: colors.textPrimary }]}>
                {goal._count.milestones}
              </Text>
              <Text style={[styles.countLabel, { color: colors.textSecondary }]}>
                {t("Milestones")}
              </Text>
            </View>
            <View
              style={[
                styles.countBox,
                { backgroundColor: colors.surfaceMuted },
              ]}
            >
              <Text style={[styles.countValue, { color: colors.textPrimary }]}>
                {goal._count.tasks}
              </Text>
              <Text style={[styles.countLabel, { color: colors.textSecondary }]}>
                {t("Tasks")}
              </Text>
            </View>
          </View>

          <Button
            label={deleteGoalMutation.isPending ? "Deleting..." : "Delete goal"}
            variant="dangerGhost"
            size="sm"
            onPress={handleConfirmDelete}
            loading={deleteGoalMutation.isPending}
            disabled={deleteGoalMutation.isPending}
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
              {t("Milestones")}
            </Text>
            <Button
              label={t("Add milestone")}
              variant="secondary"
              size="sm"
              fullWidth={false}
              onPress={() => setMilestoneModalOpen(true)}
              icon={
                <Ionicons name="add" size={16} color={colors.textPrimary} />
              }
            />
          </View>
          <Card style={styles.listCard}>
            {goal.milestones.length === 0 ? (
              <Text
                style={[styles.emptyText, { color: colors.textSecondary }]}
              >
                No milestones yet. Break this goal into clear checkpoints.
              </Text>
            ) : (
              goal.milestones.map((milestone, index) => (
                <Pressable
                  key={milestone.id}
                  onPress={() => toggleMilestoneMutation.mutate(milestone)}
                  disabled={toggleMilestoneMutation.isPending}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: milestone.isCompleted }}
                  accessibilityLabel={`Toggle milestone ${milestone.title}`}
                  style={({ pressed }) => [
                    styles.milestoneRow,
                    index > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                    },
                    pressed && { backgroundColor: colors.surfaceHover },
                  ]}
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
                        : colors.textMuted
                    }
                  />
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
                        styles.milestoneMeta,
                        { color: colors.textSecondary },
                      ]}
                    >
                      {milestone.dueDate
                        ? `${t("Due")} ${formatDateOnly(milestone.dueDate)}`
                        : t("No due date")}
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={colors.textMuted}
                  />
                </Pressable>
              ))
            )}
          </Card>
        </View>

        <View>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {t("Tasks")}
            </Text>
            <Button
              label={t("Add task")}
              variant="secondary"
              size="sm"
              fullWidth={false}
              onPress={() => router.push(`/task-form?goalId=${goal.id}`)}
              icon={
                <Ionicons name="add" size={16} color={colors.textPrimary} />
              }
            />
          </View>
          <Card style={styles.listCard}>
            {goal.tasks.length === 0 ? (
              <Text
                style={[styles.emptyText, { color: colors.textSecondary }]}
              >
                No tasks linked to this goal yet.
              </Text>
            ) : (
              goal.tasks.map((task: Task, index) => (
                <Pressable
                  key={task.id}
                  onPress={() => router.push(`/tasks/${task.id}`)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.taskRow,
                    index > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                    },
                    pressed && { backgroundColor: colors.surfaceHover },
                  ]}
                >
                  <View style={styles.taskText}>
                    <Text
                      style={[
                        styles.taskTitle,
                        { color: colors.textPrimary },
                      ]}
                      numberOfLines={1}
                    >
                      {task.title}
                    </Text>
                    <Text
                      style={[styles.taskMeta, { color: colors.textSecondary }]}
                    >
                      {task.dueDate
                        ? `${t("Due")} ${formatDateOnly(task.dueDate)}`
                        : t("No due date")}
                    </Text>
                  </View>
                  <View style={styles.badgeRow}>
                    <TaskPriorityBadge priority={task.priority} />
                    <TaskStatusBadge status={task.status} />
                  </View>
                </Pressable>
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
        title={goal ? goal.title : "Goal"}
        subtitle={t("Goal details")}
        right={
          goal ? (
            <IconButton
              icon="pencil-outline"
              accessibilityLabel={t("Edit goal")}
              onPress={() => router.push(`/goal-form?id=${goal.id}`)}
            />
          ) : undefined
        }
      />

      {renderContent()}

      <Modal
        visible={milestoneModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!createMilestoneMutation.isPending) {
            setMilestoneModalOpen(false);
          }
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
              Add milestone
            </Text>
            <TextField
              label={t("Title")}
              value={milestoneTitle}
              onChangeText={setMilestoneTitle}
              placeholder={t("e.g. Finish first draft")}
              maxLength={150}
              error={milestoneErrors.title}
              editable={!createMilestoneMutation.isPending}
              required
            />
            <TextField
              label={t("Due date")}
              value={milestoneDue}
              onChangeText={setMilestoneDue}
              placeholder={t("Use the format YYYY-MM-DD.")}
              autoCapitalize="none"
              hint="Optional"
              error={milestoneErrors.dueDate}
              editable={!createMilestoneMutation.isPending}
            />
            {milestoneFormError ? (
              <View
                style={[
                  styles.errorBanner,
                  {
                    backgroundColor: colors.crimsonSoft,
                    borderColor: colors.crimson,
                  },
                ]}
                accessibilityRole="alert"
              >
                <Text
                  style={[styles.errorText, { color: colors.crimson }]}
                >
                  {milestoneFormError}
                </Text>
              </View>
            ) : null}
            <View style={styles.modalActions}>
              <Button
                label={t("Cancel")}
                variant="secondary"
                onPress={() => setMilestoneModalOpen(false)}
                disabled={createMilestoneMutation.isPending}
                style={styles.modalAction}
              />
              <Button
                label={
                  createMilestoneMutation.isPending ? "Adding..." : "Add"
                }
                onPress={handleAddMilestone}
                loading={createMilestoneMutation.isPending}
                disabled={createMilestoneMutation.isPending}
                style={styles.modalAction}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  summaryTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  goalId: {
    fontSize: 12,
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  dateGrid: {
    flexDirection: "row",
    gap: 12,
  },
  dateItem: {
    flex: 1,
    gap: 3,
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
  timeBlock: {
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 8,
  },
  timeHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  timeTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  percent: {
    fontSize: 13,
    fontWeight: "700",
  },
  timeDetail: {
    fontSize: 12,
    lineHeight: 18,
  },
  countRow: {
    flexDirection: "row",
    gap: 10,
  },
  countBox: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: "center",
    gap: 2,
  },
  countValue: {
    fontSize: 18,
    fontWeight: "700",
  },
  countLabel: {
    fontSize: 12,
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
  milestoneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  milestoneText: {
    flex: 1,
    gap: 2,
  },
  milestoneTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  milestoneMeta: {
    fontSize: 12,
  },
  taskRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  taskText: {
    flex: 1,
    gap: 2,
  },
  taskTitle: {
    fontSize: 14,
    fontWeight: "600",
  },
  taskMeta: {
    fontSize: 12,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  errorBanner: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "500",
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  modalAction: {
    flex: 1,
  },
});
