import { useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer } from "../../components/layout/Screen";
import { StackHeader } from "../../components/layout/StackHeader";
import { Button } from "../../components/ui/Button";
import { OptionPicker } from "../../components/ui/OptionPicker";
import { TextField } from "../../components/ui/TextField";
import { useI18n } from "../../features/i18n/I18nContext";
import {
  isTaskCompleted,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
} from "../../lib/constants";
import {
  fromDateInputValue,
  isValidDateInputValue,
  toDateInputValue,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { getGoal, getGoals } from "../../services/api/goals";
import { invalidateTaskRelated } from "../../services/api/invalidation";
import { queryKeys } from "../../services/api/queryKeys";
import {
  createTask,
  getTask,
  getTasks,
  updateTask,
} from "../../services/api/tasks";
import { useAppTheme } from "../../theme/ThemeContext";
import type {
  TaskPayload,
  TaskPriority,
  TaskStatus,
} from "../../types/api";

const NO_SELECTION = "__none__";

type PickerKind = "status" | "priority" | "goal" | "milestone" | "parent";

export default function TaskFormScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    id?: string;
    parentId?: string;
    goalId?: string;
    dueDate?: string;
  }>();
  const taskId = typeof params.id === "string" ? params.id : undefined;
  const presetParentId =
    typeof params.parentId === "string" ? params.parentId : undefined;
  const presetGoalId =
    typeof params.goalId === "string" ? params.goalId : undefined;
  const presetDueDate =
    typeof params.dueDate === "string" && isValidDateInputValue(params.dueDate)
      ? params.dueDate
      : "";
  const editing = Boolean(taskId);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>("TODO");
  const [priority, setPriority] = useState<TaskPriority>("MEDIUM");
  const [dueDate, setDueDate] = useState(presetDueDate);
  const [estimatedMinutes, setEstimatedMinutes] = useState("");
  const [goalId, setGoalId] = useState(presetGoalId ?? "");
  const [milestoneId, setMilestoneId] = useState("");
  const [parentId, setParentId] = useState(presetParentId ?? "");
  const [activePicker, setActivePicker] = useState<PickerKind | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const hydratedRef = useRef(false);

  const taskQuery = useQuery({
    queryKey: queryKeys.task(taskId ?? ""),
    queryFn: () => getTask(taskId!),
    enabled: Boolean(taskId),
  });

  const goalsQuery = useQuery({
    queryKey: queryKeys.goals,
    queryFn: getGoals,
    enabled: !presetParentId || editing,
  });

  const topLevelTasksQuery = useQuery({
    queryKey: queryKeys.tasksList("ALL"),
    queryFn: () => getTasks(),
    enabled: !presetParentId,
  });

  const selectedGoalQuery = useQuery({
    queryKey: queryKeys.goal(goalId || "none"),
    queryFn: () => getGoal(goalId),
    enabled: Boolean(goalId),
  });

  const parentTaskQuery = useQuery({
    queryKey: queryKeys.task(parentId || "none"),
    queryFn: () => getTask(parentId),
    enabled: Boolean(presetParentId) && !editing,
  });

  useEffect(() => {
    if (!taskQuery.data || hydratedRef.current) return;

    const task = taskQuery.data;
    hydratedRef.current = true;
    setTitle(task.title);
    setDescription(task.description ?? "");
    // Map legacy IN_PROGRESS / CANCELLED statuses into the 2 visible states.
    setStatus(isTaskCompleted(task.status) ? "DONE" : "TODO");
    setPriority(task.priority);
    setDueDate(toDateInputValue(task.dueDate));
    setEstimatedMinutes(
      task.estimatedMinutes !== null ? String(task.estimatedMinutes) : "",
    );
    setGoalId(task.goalId ?? "");
    setMilestoneId(task.milestoneId ?? "");
    setParentId(task.parentId ?? "");
  }, [taskQuery.data]);

  const editingSubtask = Boolean(editing && taskQuery.data?.parentId);
  const isSubtaskCreate = Boolean(presetParentId) && !editing;
  const lockParent = isSubtaskCreate || editingSubtask;
  const hideGoalSection = isSubtaskCreate;

  const goals = goalsQuery.data ?? [];
  const milestones = selectedGoalQuery.data?.milestones ?? [];
  const parentOptions = useMemo(
    () =>
      (topLevelTasksQuery.data ?? []).filter(
        (task) => task.id !== taskId && task.parentId === null,
      ),
    [topLevelTasksQuery.data, taskId],
  );

  const mutation = useMutation({
    mutationFn: (payload: TaskPayload) =>
      taskId ? updateTask(taskId, payload) : createTask(payload),
    onSuccess: async (saved) => {
      await invalidateTaskRelated(queryClient);

      if (taskId) {
        router.back();
      } else {
        router.replace(`/tasks/${saved.id}`);
      }
    },
    onError: (error) => setFormError(getApiErrorMessage(error)),
  });

  const handleGoalChange = (nextGoalId: string) => {
    setGoalId(nextGoalId);
    setMilestoneId("");
  };

  const handleSubmit = () => {
    setFormError(null);

    const errors: Record<string, string> = {};
    const trimmedTitle = title.trim();

    if (trimmedTitle.length < 2) {
      errors.title = t("Title must be at least 2 characters.");
    } else if (trimmedTitle.length > 200) {
      errors.title = t("Title must be 200 characters or fewer.");
    }

    if (description.trim().length > 5000) {
      errors.description = t("Description must be 5000 characters or fewer.");
    }

    const trimmedDue = dueDate.trim();
    if (trimmedDue && !isValidDateInputValue(trimmedDue)) {
      errors.dueDate = t("Use the format YYYY-MM-DD.");
    }

    let parsedEstimate: number | null = null;
    if (estimatedMinutes.trim() !== "") {
      const value = Number(estimatedMinutes);
      if (!Number.isInteger(value) || value < 0 || value > 100_000) {
        errors.estimatedMinutes = t(
          "Estimate must be a whole number of minutes (0 or more).",
        );
      } else {
        parsedEstimate = value;
      }
    }

    if (goalId && milestoneId && selectedGoalQuery.isSuccess) {
      const found = milestones.some(
        (milestone) => milestone.id === milestoneId,
      );
      if (!found) {
        errors.milestone = t(
          "Select a milestone belonging to the chosen goal.",
        );
      }
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const dueValue = fromDateInputValue(trimmedDue);
    const effectiveParentId = parentId || null;

    if (taskId) {
      mutation.mutate({
        title: trimmedTitle,
        description: description.trim() ? description.trim() : null,
        status,
        priority,
        dueDate: dueValue,
        estimatedMinutes: parsedEstimate,
        ...(hideGoalSection
          ? {}
          : {
              goalId: goalId || null,
              milestoneId: goalId ? milestoneId || null : null,
            }),
        ...(!lockParent ? { parentId: effectiveParentId } : {}),
      });
    } else {
      mutation.mutate({
        title: trimmedTitle,
        description: description.trim() ? description.trim() : undefined,
        status,
        priority,
        dueDate: dueValue ?? undefined,
        estimatedMinutes: parsedEstimate ?? undefined,
        ...(hideGoalSection
          ? {}
          : {
              goalId: goalId || undefined,
              milestoneId: goalId && milestoneId ? milestoneId : undefined,
            }),
        parentId: effectiveParentId ?? undefined,
      });
    }
  };

  const statusLabel =
    TASK_STATUS_OPTIONS.find((option) => option.value === status)?.label ??
    "Not completed";
  const priorityLabel =
    TASK_PRIORITY_OPTIONS.find((option) => option.value === priority)?.label ??
    priority;
  const selectedGoal = goals.find((goal) => goal.id === goalId);
  const selectedMilestone = milestones.find(
    (milestone) => milestone.id === milestoneId,
  );
  const selectedParent = parentOptions.find((task) => task.id === parentId);

  const pickerConfig = (() => {
    if (activePicker === "status") {
      return {
        title: t("Task status"),
        options: TASK_STATUS_OPTIONS.map((option) => ({
          ...option,
          label: t(option.label),
        })),
        selectedValue: status,
        onSelect: (value: string) => setStatus(value as TaskStatus),
      };
    }
    if (activePicker === "priority") {
      return {
        title: t("Task priority"),
        options: TASK_PRIORITY_OPTIONS.map((option) => ({
          ...option,
          label: t(option.label),
        })),
        selectedValue: priority,
        onSelect: (value: string) => setPriority(value as TaskPriority),
      };
    }
    if (activePicker === "goal") {
      return {
        title: t("Goal"),
        options: [
          { label: t("No goal"), value: NO_SELECTION },
          ...goals.map((goal) => ({ label: goal.title, value: goal.id })),
        ],
        selectedValue: goalId || NO_SELECTION,
        onSelect: (value: string) =>
          handleGoalChange(value === NO_SELECTION ? "" : value),
      };
    }
    if (activePicker === "milestone") {
      return {
        title: t("Milestone"),
        options: [
          { label: t("No milestone"), value: NO_SELECTION },
          ...milestones.map((milestone) => ({
            label: milestone.title,
            value: milestone.id,
          })),
        ],
        selectedValue: milestoneId || NO_SELECTION,
        onSelect: (value: string) =>
          setMilestoneId(value === NO_SELECTION ? "" : value),
        emptyLabel: goalId
          ? t("This goal has no milestones yet.")
          : t("Select a goal first."),
      };
    }
    return {
      title: t("Parent task"),
      options: [
        { label: t("None (top-level task)"), value: NO_SELECTION },
        ...parentOptions.map((task) => ({
          label: task.title,
          value: task.id,
        })),
      ],
      selectedValue: parentId || NO_SELECTION,
      onSelect: (value: string) =>
        setParentId(value === NO_SELECTION ? "" : value),
    };
  })();

  const formTitle = taskId
    ? editingSubtask
      ? t("Edit subtask")
      : t("Edit task")
    : isSubtaskCreate
      ? t("New subtask")
      : t("New task");

  return (
    <ScreenContainer>
      <StackHeader
        title={formTitle}
        subtitle={
          isSubtaskCreate && parentTaskQuery.data
            ? `${t("Under")} "${parentTaskQuery.data.title}"`
            : t("Set details, schedule and estimate")
        }
      />

      {editing && taskQuery.isPending ? (
        <View style={styles.center}>
          <Text style={{ color: colors.textSecondary }}>
            {t("Loading task...")}
          </Text>
        </View>
      ) : editing && taskQuery.isError ? (
        <View style={styles.stateWrapper}>
          <Text style={[styles.loadError, { color: colors.crimson }]}>
            {getApiErrorMessage(taskQuery.error)}
          </Text>
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {isSubtaskCreate ? (
              <View
                style={[
                  styles.contextBox,
                  {
                    backgroundColor: colors.brandSoft,
                    borderColor: colors.brand,
                  },
                ]}
              >
                <Ionicons
                  name="git-branch-outline"
                  size={16}
                  color={colors.brand}
                />
                <Text
                  style={[styles.contextText, { color: colors.textPrimary }]}
                >
                  {t("This task will be created as a subtask")}
                  {parentTaskQuery.data
                    ? ` ${t("of")} "${parentTaskQuery.data.title}"`
                    : ""}
                  .
                </Text>
              </View>
            ) : null}

            <TextField
              label={t("Title")}
              value={title}
              onChangeText={setTitle}
              placeholder={t("e.g. Draft project outline")}
              maxLength={200}
              error={fieldErrors.title}
              editable={!mutation.isPending}
              required
            />

            <TextField
              label={t("Description")}
              value={description}
              onChangeText={setDescription}
              placeholder={t("Optional details or next steps")}
              multiline
              error={fieldErrors.description}
              editable={!mutation.isPending}
            />

            <View style={styles.row}>
              <View style={styles.rowItem}>
                <Text style={[styles.pickerLabel, { color: colors.textPrimary }]}>
                  {t("Status")}
                </Text>
                <Button
                  label={t(statusLabel)}
                  variant="secondary"
                  onPress={() => setActivePicker("status")}
                  disabled={mutation.isPending}
                  icon={
                    <Ionicons
                      name="chevron-down"
                      size={16}
                      color={colors.textSecondary}
                    />
                  }
                />
              </View>
              <View style={styles.rowItem}>
                <Text style={[styles.pickerLabel, { color: colors.textPrimary }]}>
                  {t("Priority")}
                </Text>
                <Button
                  label={t(priorityLabel)}
                  variant="secondary"
                  onPress={() => setActivePicker("priority")}
                  disabled={mutation.isPending}
                  icon={
                    <Ionicons
                      name="chevron-down"
                      size={16}
                      color={colors.textSecondary}
                    />
                  }
                />
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.rowItem}>
                <TextField
                  label={t("Due date")}
                  value={dueDate}
                  onChangeText={setDueDate}
                  placeholder="YYYY-MM-DD"
                  autoCapitalize="none"
                  error={fieldErrors.dueDate}
                  editable={!mutation.isPending}
                />
              </View>
              <View style={styles.rowItem}>
                <TextField
                  label={t("Estimate (min)")}
                  value={estimatedMinutes}
                  onChangeText={setEstimatedMinutes}
                  placeholder={t("e.g. 60")}
                  keyboardType="number-pad"
                  error={fieldErrors.estimatedMinutes}
                  editable={!mutation.isPending}
                />
              </View>
            </View>

            {!hideGoalSection ? (
              <>
                <View style={styles.field}>
                  <Text
                    style={[styles.pickerLabel, { color: colors.textPrimary }]}
                  >
                    {t("Goal")}
                  </Text>
                  <Button
                    label={
                      selectedGoal
                        ? selectedGoal.title
                        : goalId
                          ? t("Loading goal...")
                          : t("No goal")
                    }
                    variant="secondary"
                    onPress={() => setActivePicker("goal")}
                    disabled={mutation.isPending}
                    icon={
                      <Ionicons
                        name="flag-outline"
                        size={16}
                        color={colors.textSecondary}
                      />
                    }
                  />
                </View>

                <View style={styles.field}>
                  <Text
                    style={[styles.pickerLabel, { color: colors.textPrimary }]}
                  >
                    {t("Milestone")}
                  </Text>
                  <Button
                    label={
                      selectedMilestone
                        ? selectedMilestone.title
                        : selectedGoalQuery.isPending && goalId
                          ? t("Loading milestones...")
                          : t("No milestone")
                    }
                    variant="secondary"
                    onPress={() => setActivePicker("milestone")}
                    disabled={mutation.isPending || !goalId}
                    icon={
                      <Ionicons
                        name="git-commit-outline"
                        size={16}
                        color={colors.textSecondary}
                      />
                    }
                  />
                  {fieldErrors.milestone ? (
                    <Text
                      style={[styles.inlineError, { color: colors.crimson }]}
                    >
                      {fieldErrors.milestone}
                    </Text>
                  ) : !goalId ? (
                    <Text style={[styles.hint, { color: colors.textMuted }]}>
                      {t("Select a goal first to choose a milestone.")}
                    </Text>
                  ) : null}
                </View>
              </>
            ) : null}

            {!lockParent ? (
              <View style={styles.field}>
                <Text
                  style={[styles.pickerLabel, { color: colors.textPrimary }]}
                >
                  {t("Parent task")}
                </Text>
                <Button
                  label={
                    selectedParent
                      ? selectedParent.title
                      : parentId
                        ? t("Loading task...")
                        : t("None (top-level task)")
                  }
                  variant="secondary"
                  onPress={() => setActivePicker("parent")}
                  disabled={mutation.isPending}
                  icon={
                    <Ionicons
                      name="git-branch-outline"
                      size={16}
                      color={colors.textSecondary}
                    />
                  }
                />
                <Text style={[styles.hint, { color: colors.textMuted }]}>
                  {t(
                    "Leave as top-level task, or choose a parent to make this a subtask.",
                  )}
                </Text>
              </View>
            ) : null}

            {formError ? (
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
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color={colors.crimson}
                />
                <Text style={[styles.errorText, { color: colors.crimson }]}>
                  {formError}
                </Text>
              </View>
            ) : null}

            <Button
              label={
                mutation.isPending
                  ? t("Saving...")
                  : taskId
                    ? t("Save changes")
                    : isSubtaskCreate
                      ? t("Add subtask")
                      : t("Create task")
              }
              onPress={handleSubmit}
              loading={mutation.isPending}
              disabled={mutation.isPending}
              style={styles.submit}
            />
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      <OptionPicker
        visible={activePicker !== null}
        title={pickerConfig.title}
        options={pickerConfig.options}
        selectedValue={pickerConfig.selectedValue}
        onSelect={pickerConfig.onSelect}
        onClose={() => setActivePicker(null)}
        emptyLabel={
          "emptyLabel" in pickerConfig
            ? pickerConfig.emptyLabel
            : t("No options available")
        }
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stateWrapper: {
    paddingHorizontal: 16,
  },
  loadError: {
    fontSize: 14,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 40,
    gap: 14,
  },
  contextBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  contextText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  row: {
    flexDirection: "row",
    gap: 12,
  },
  rowItem: {
    flex: 1,
  },
  field: {
    gap: 6,
  },
  pickerLabel: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 6,
  },
  hint: {
    fontSize: 12,
  },
  inlineError: {
    fontSize: 12,
    fontWeight: "500",
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
    lineHeight: 18,
  },
  submit: {
    marginTop: 6,
  },
});
