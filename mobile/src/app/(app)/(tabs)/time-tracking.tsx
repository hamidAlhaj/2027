import { useEffect, useMemo, useState } from "react";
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
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer, ScreenHeader } from "../../../components/layout/Screen";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { IconButton } from "../../../components/ui/IconButton";
import { OptionPicker } from "../../../components/ui/OptionPicker";
import { ErrorView, LoadingView } from "../../../components/ui/States";
import { TextField } from "../../../components/ui/TextField";
import {
  combineLocalDateTime,
  elapsedSeconds,
  formatDateOnly,
  formatElapsed,
  formatMinutes,
  formatTime,
  isValidDateInputValue,
  toDateInput,
  toDateTimeFormValues,
  toTimeInput,
} from "../../../lib/dates";
import { getApiErrorMessage } from "../../../services/api/client";
import { invalidateTimeRelated } from "../../../services/api/invalidation";
import { queryKeys } from "../../../services/api/queryKeys";
import { getTasks } from "../../../services/api/tasks";
import {
  createTimeEntry,
  deleteTimeEntry,
  getTimeEntries,
  updateTimeEntry,
} from "../../../services/api/timeEntries";
import { useAppTheme } from "../../../theme/ThemeContext";
import type { Task, TimeEntry } from "../../../types/api";

const NO_TASK = "__none__";

interface TaskOption {
  id: string;
  title: string;
}

function flattenTaskOptions(tasks: Task[]): TaskOption[] {
  const options: TaskOption[] = [];

  for (const task of tasks) {
    options.push({ id: task.id, title: task.title });
    for (const subtask of task.subtasks ?? []) {
      options.push({ id: subtask.id, title: `↳ ${subtask.title}` });
    }
  }

  return options;
}

export default function TimeTrackingScreen() {
  const { colors } = useAppTheme();
  const queryClient = useQueryClient();

  const entriesQuery = useQuery({
    queryKey: queryKeys.timeEntries,
    queryFn: getTimeEntries,
  });
  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks,
    queryFn: () => getTasks(),
  });

  const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data]);
  const taskOptions = useMemo(
    () => flattenTaskOptions(tasksQuery.data ?? []),
    [tasksQuery.data],
  );

  const activeEntry = entries.find((entry) => entry.endAt === null) ?? null;
  const activeEntryId = activeEntry?.id;

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!activeEntryId) return;

    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeEntryId]);

  const [timerTaskId, setTimerTaskId] = useState(NO_TASK);
  const [timerTaskPickerOpen, setTimerTaskPickerOpen] = useState(false);
  const [timerError, setTimerError] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null);
  const [formTaskId, setFormTaskId] = useState(NO_TASK);
  const [formTaskPickerOpen, setFormTaskPickerOpen] = useState(false);
  const [formDate, setFormDate] = useState("");
  const [formStart, setFormStart] = useState("");
  const [formEnd, setFormEnd] = useState("");
  const [formNote, setFormNote] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const startMutation = useMutation({
    mutationFn: () =>
      createTimeEntry({
        startAt: new Date().toISOString(),
        taskId: timerTaskId === NO_TASK ? null : timerTaskId,
      }),
    onSuccess: async () => {
      setTimerError(null);
      setTimerTaskId(NO_TASK);
      setNowMs(Date.now());
      await invalidateTimeRelated(queryClient);
    },
    onError: async (error) => {
      setTimerError(getApiErrorMessage(error));
      await invalidateTimeRelated(queryClient);
    },
  });

  const stopMutation = useMutation({
    mutationFn: (entry: TimeEntry) => {
      const minimumEnd = new Date(entry.startAt).getTime() + 1000;
      return updateTimeEntry(entry.id, {
        endAt: new Date(Math.max(Date.now(), minimumEnd)).toISOString(),
      });
    },
    onSuccess: async () => {
      setTimerError(null);
      await invalidateTimeRelated(queryClient);
    },
    onError: async (error) => {
      Alert.alert("Unable to stop timer", getApiErrorMessage(error));
      await invalidateTimeRelated(queryClient);
    },
  });

  const saveMutation = useMutation({
    mutationFn: (payload: {
      startAt: string;
      endAt: string | null;
      taskId: string | null;
      note: string | null;
    }) =>
      editingEntry
        ? updateTimeEntry(editingEntry.id, payload)
        : createTimeEntry({
            startAt: payload.startAt,
            endAt: payload.endAt ?? undefined,
            taskId: payload.taskId,
            note: payload.note,
          }),
    onSuccess: async () => {
      await invalidateTimeRelated(queryClient);
      setFormOpen(false);
      setEditingEntry(null);
    },
    onError: (error) => setFormError(getApiErrorMessage(error)),
  });

  const deleteMutation = useMutation({
    mutationFn: (entryId: string) => deleteTimeEntry(entryId),
    onSuccess: () => invalidateTimeRelated(queryClient),
    onError: (error) =>
      Alert.alert("Unable to delete entry", getApiErrorMessage(error)),
  });

  const completedEntries = entries.filter((entry) => entry.endAt !== null);
  const completedMinutes = completedEntries.reduce(
    (total, entry) => total + (entry.durationMinutes ?? 0),
    0,
  );
  const activeElapsed = activeEntry
    ? elapsedSeconds(activeEntry.startAt, nowMs)
    : 0;
  const activeMinutes = Math.floor(activeElapsed / 60);
  const totalTracked = completedMinutes + activeMinutes;

  const openCreateEntry = () => {
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    setEditingEntry(null);
    setFormTaskId(NO_TASK);
    setFormDate(toDateInput(now));
    setFormStart(toTimeInput(oneHourAgo));
    setFormEnd(toTimeInput(now));
    setFormNote("");
    setFormErrors({});
    setFormError(null);
    setFormOpen(true);
  };

  const openEditEntry = (entry: TimeEntry) => {
    const startValues = toDateTimeFormValues(entry.startAt);
    const endValues = entry.endAt ? toDateTimeFormValues(entry.endAt) : null;
    setEditingEntry(entry);
    setFormTaskId(entry.taskId ?? NO_TASK);
    setFormDate(startValues.date);
    setFormStart(startValues.time);
    setFormEnd(endValues?.time ?? "");
    setFormNote(entry.note ?? "");
    setFormErrors({});
    setFormError(null);
    setFormOpen(true);
  };

  const handleConfirmDelete = (entry: TimeEntry) => {
    Alert.alert(
      "Delete time entry",
      `Delete this ${entry.task ? `entry for "${entry.task.title}"` : "time entry"}? This cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => deleteMutation.mutate(entry.id),
        },
      ],
    );
  };

  const handleSaveEntry = () => {
    const errors: Record<string, string> = {};
    const trimmedDate = formDate.trim();
    const trimmedStart = formStart.trim();
    const trimmedEnd = formEnd.trim();
    const editingActive = Boolean(editingEntry && editingEntry.endAt === null);

    if (!isValidDateInputValue(trimmedDate)) {
      errors.date = "Use the format YYYY-MM-DD.";
    }

    const startDate = combineLocalDateTime(trimmedDate, trimmedStart);
    if (!startDate) {
      errors.start = "Use the format HH:mm (24-hour).";
    }

    let endDate: Date | null = null;
    if (trimmedEnd) {
      endDate = combineLocalDateTime(trimmedDate, trimmedEnd);
      if (!endDate) {
        errors.end = "Use the format HH:mm (24-hour).";
      }
    } else if (!editingActive) {
      errors.end = "End time is required.";
    }

    if (startDate && endDate && endDate.getTime() <= startDate.getTime()) {
      errors.end = "End time must be after start time.";
    }

    if (formNote.length > 5000) {
      errors.note = "Note must be 5000 characters or fewer.";
    }

    setFormErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0 || !startDate) return;

    saveMutation.mutate({
      startAt: startDate.toISOString(),
      endAt: endDate ? endDate.toISOString() : null,
      taskId: formTaskId === NO_TASK ? null : formTaskId,
      note: formNote.trim() ? formNote.trim() : null,
    });
  };

  const taskPickerOptions = [
    { label: "No task (unassigned)", value: NO_TASK },
    ...taskOptions.map((task) => ({ label: task.title, value: task.id })),
  ];

  const selectedTimerTask = taskOptions.find(
    (task) => task.id === timerTaskId,
  );
  const selectedFormTask = taskOptions.find((task) => task.id === formTaskId);

  const renderContent = () => {
    if (entriesQuery.isPending) {
      return <LoadingView label="Loading time entries..." />;
    }

    if (entriesQuery.isError) {
      return (
        <View style={styles.stateWrapper}>
          <ErrorView
            title="Unable to load time entries"
            message={getApiErrorMessage(entriesQuery.error)}
            onRetry={() => void entriesQuery.refetch()}
            isRetrying={entriesQuery.isFetching}
          />
        </View>
      );
    }

    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Card
          style={[
            styles.timerCard,
            activeEntry
              ? { backgroundColor: colors.brandSoft, borderColor: colors.brand }
              : undefined,
          ]}
        >
          {activeEntry ? (
            <>
              <View style={styles.timerRunningLabel}>
                <View
                  style={[styles.liveDot, { backgroundColor: colors.brand }]}
                />
                <Text style={[styles.timerLabel, { color: colors.brand }]}>
                  TIMER RUNNING
                </Text>
              </View>
              <Text
                style={[styles.timerTaskTitle, { color: colors.textPrimary }]}
                numberOfLines={2}
              >
                {activeEntry.task
                  ? activeEntry.task.title
                  : "Unassigned time entry"}
              </Text>
              <Text
                style={[styles.timerMeta, { color: colors.textSecondary }]}
              >
                Started {formatDateOnly(activeEntry.startAt)} at{" "}
                {formatTime(activeEntry.startAt)}
              </Text>
              <Text
                style={[styles.elapsed, { color: colors.textPrimary }]}
                accessibilityLabel={`Elapsed time ${formatElapsed(
                  activeEntry.startAt,
                  nowMs,
                )}`}
              >
                {formatElapsed(activeEntry.startAt, nowMs)}
              </Text>
              <Button
                label={stopMutation.isPending ? "Stopping..." : "Stop timer"}
                onPress={() => stopMutation.mutate(activeEntry)}
                loading={stopMutation.isPending}
                disabled={stopMutation.isPending}
                icon={
                  <Ionicons
                    name="stop"
                    size={16}
                    color={colors.onBrand}
                  />
                }
              />
            </>
          ) : (
            <>
              <View style={styles.timerHeaderRow}>
                <Ionicons name="timer-outline" size={20} color={colors.brand} />
                <Text
                  style={[styles.timerTitle, { color: colors.textPrimary }]}
                >
                  Start a timer
                </Text>
              </View>
              <Text style={[styles.timerHelp, { color: colors.textSecondary }]}>
                Only one timer can run at a time. Elapsed time is calculated
                from the saved start time and updates live.
              </Text>

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  Task (optional)
                </Text>
                <Button
                  label={
                    selectedTimerTask ? selectedTimerTask.title : "No task"
                  }
                  variant="secondary"
                  onPress={() => setTimerTaskPickerOpen(true)}
                  disabled={startMutation.isPending}
                  icon={
                    <Ionicons
                      name="chevron-down"
                      size={16}
                      color={colors.textSecondary}
                    />
                  }
                />
              </View>

              <Button
                label={startMutation.isPending ? "Starting..." : "Start timer"}
                onPress={() => {
                  setTimerError(null);
                  setNowMs(Date.now());
                  startMutation.mutate();
                }}
                loading={startMutation.isPending}
                disabled={startMutation.isPending}
                icon={
                  <Ionicons
                    name="play"
                    size={16}
                    color={colors.onBrand}
                  />
                }
              />
              {timerError ? (
                <Text
                  style={[styles.inlineError, { color: colors.crimson }]}
                  accessibilityRole="alert"
                >
                  {timerError}
                </Text>
              ) : null}
            </>
          )}
        </Card>

        <View style={styles.summaryRow}>
          <Card style={styles.summaryCard}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
              COMPLETED
            </Text>
            <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
              {formatMinutes(completedMinutes)}
            </Text>
            <Text style={[styles.summaryMeta, { color: colors.textSecondary }]}>
              {completedEntries.length}{" "}
              {completedEntries.length === 1 ? "entry" : "entries"}
            </Text>
          </Card>
          <Card style={styles.summaryCard}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
              TOTAL TRACKED
            </Text>
            <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
              {formatMinutes(totalTracked)}
            </Text>
            <Text style={[styles.summaryMeta, { color: colors.textSecondary }]}>
              {activeEntry ? "Includes running timer" : "Logged time"}
            </Text>
          </Card>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Time entries
          </Text>
          {entries.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Ionicons
                name="time-outline"
                size={26}
                color={colors.textMuted}
              />
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
                No time tracked yet
              </Text>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                Start a timer above or add a manual entry to record work you
                already completed.
              </Text>
            </Card>
          ) : (
            <Card style={styles.entriesCard}>
              {entries.map((entry, index) => {
                const isRunning = entry.endAt === null;
                const entryTaskTitle = entry.task
                  ? entry.task.title
                  : "Unassigned";

                return (
                  <View
                    key={entry.id}
                    style={[
                      styles.entryRow,
                      index > 0 && {
                        borderTopWidth: 1,
                        borderTopColor: colors.border,
                      },
                    ]}
                  >
                    <View style={styles.entryMain}>
                      <View style={styles.entryTitleRow}>
                        <Text
                          style={[
                            styles.entryTitle,
                            { color: colors.textPrimary },
                          ]}
                          numberOfLines={1}
                        >
                          {entryTaskTitle}
                        </Text>
                        {isRunning ? (
                          <View
                            style={[
                              styles.runningPill,
                              { backgroundColor: colors.brandSoft },
                            ]}
                          >
                            <Text
                              style={[
                                styles.runningPillText,
                                { color: colors.brand },
                              ]}
                            >
                              Running
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      <Text
                        style={[
                          styles.entryMeta,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {formatDateOnly(entry.startAt)} ·{" "}
                        {formatTime(entry.startAt)}
                        {entry.endAt ? ` – ${formatTime(entry.endAt)}` : ""}
                      </Text>

                      <Text
                        style={[
                          styles.entryDuration,
                          { color: isRunning ? colors.brand : colors.textPrimary },
                        ]}
                      >
                        {isRunning
                          ? formatElapsed(entry.startAt, nowMs)
                          : formatMinutes(entry.durationMinutes ?? 0)}
                      </Text>

                      {entry.note ? (
                        <Text
                          style={[
                            styles.entryNote,
                            { color: colors.textSecondary },
                          ]}
                        >
                          {entry.note}
                        </Text>
                      ) : null}
                    </View>

                    <View style={styles.entryActions}>
                      <Pressable
                        onPress={() => openEditEntry(entry)}
                        accessibilityRole="button"
                        accessibilityLabel="Edit time entry"
                        hitSlop={6}
                        style={styles.entryAction}
                      >
                        <Ionicons
                          name="pencil-outline"
                          size={18}
                          color={colors.textSecondary}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => handleConfirmDelete(entry)}
                        accessibilityRole="button"
                        accessibilityLabel="Delete time entry"
                        hitSlop={6}
                        style={styles.entryAction}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={18}
                          color={colors.crimson}
                        />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </Card>
          )}
        </View>
      </ScrollView>
    );
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title="Time Tracking"
        subtitle="Live timers, manual entries and totals"
        right={
          <IconButton
            icon="add"
            tone="brand"
            accessibilityLabel="Add manual time entry"
            onPress={openCreateEntry}
          />
        }
      />

      <View style={styles.flex}>{renderContent()}</View>

      <OptionPicker
        visible={timerTaskPickerOpen}
        title="Select task for timer"
        options={taskPickerOptions}
        selectedValue={timerTaskId}
        onSelect={setTimerTaskId}
        onClose={() => setTimerTaskPickerOpen(false)}
      />

      <OptionPicker
        visible={formTaskPickerOpen}
        title="Select task"
        options={taskPickerOptions}
        selectedValue={formTaskId}
        onSelect={setFormTaskId}
        onClose={() => setFormTaskPickerOpen(false)}
      />

      <Modal
        visible={formOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!saveMutation.isPending) setFormOpen(false);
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
            <ScrollView
              contentContainerStyle={styles.modalContent}
              keyboardShouldPersistTaps="handled"
            >
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>
                {editingEntry ? "Edit time entry" : "Add manual time entry"}
              </Text>
              <Text
                style={[styles.modalSubtitle, { color: colors.textSecondary }]}
              >
                {editingEntry && editingEntry.endAt === null
                  ? "Leave end blank to keep the timer running, or set an end time to stop it."
                  : "Duration is calculated from the start and end times."}
              </Text>

              <View style={styles.field}>
                <Text
                  style={[styles.fieldLabel, { color: colors.textSecondary }]}
                >
                  Task
                </Text>
                <Button
                  label={
                    selectedFormTask
                      ? selectedFormTask.title
                      : "No task (unassigned)"
                  }
                  variant="secondary"
                  onPress={() => setFormTaskPickerOpen(true)}
                  disabled={saveMutation.isPending}
                  icon={
                    <Ionicons
                      name="chevron-down"
                      size={16}
                      color={colors.textSecondary}
                    />
                  }
                />
              </View>

              <TextField
                label="Date"
                value={formDate}
                onChangeText={setFormDate}
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
                error={formErrors.date}
                editable={!saveMutation.isPending}
                required
              />

              <View style={styles.timeRow}>
                <View style={styles.timeField}>
                  <TextField
                    label="Start (HH:mm)"
                    value={formStart}
                    onChangeText={setFormStart}
                    placeholder="09:00"
                    keyboardType="numbers-and-punctuation"
                    error={formErrors.start}
                    editable={!saveMutation.isPending}
                    required
                  />
                </View>
                <View style={styles.timeField}>
                  <TextField
                    label="End (HH:mm)"
                    value={formEnd}
                    onChangeText={setFormEnd}
                    placeholder="10:00"
                    keyboardType="numbers-and-punctuation"
                    error={formErrors.end}
                    editable={!saveMutation.isPending}
                    required={!(editingEntry && editingEntry.endAt === null)}
                  />
                </View>
              </View>

              <TextField
                label="Note"
                value={formNote}
                onChangeText={setFormNote}
                placeholder="Optional note about what you worked on"
                multiline
                error={formErrors.note}
                editable={!saveMutation.isPending}
              />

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
                  <Text style={[styles.errorText, { color: colors.crimson }]}>
                    {formError}
                  </Text>
                </View>
              ) : null}

              <View style={styles.modalActions}>
                <Button
                  label="Cancel"
                  variant="secondary"
                  onPress={() => setFormOpen(false)}
                  disabled={saveMutation.isPending}
                  style={styles.modalAction}
                />
                <Button
                  label={
                    saveMutation.isPending
                      ? "Saving..."
                      : editingEntry
                        ? "Save changes"
                        : "Add entry"
                  }
                  onPress={handleSaveEntry}
                  loading={saveMutation.isPending}
                  disabled={saveMutation.isPending}
                  style={styles.modalAction}
                />
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  stateWrapper: {
    paddingHorizontal: 16,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 16,
  },
  timerCard: {
    gap: 12,
  },
  timerRunningLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  liveDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  timerLabel: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  timerTaskTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  timerMeta: {
    fontSize: 12,
  },
  elapsed: {
    fontSize: 38,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  timerHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  timerTitle: {
    fontSize: 17,
    fontWeight: "700",
  },
  timerHelp: {
    fontSize: 13,
    lineHeight: 19,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  inlineError: {
    fontSize: 13,
    fontWeight: "500",
  },
  summaryRow: {
    flexDirection: "row",
    gap: 12,
  },
  summaryCard: {
    flex: 1,
    gap: 3,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  summaryValue: {
    fontSize: 21,
    fontWeight: "700",
  },
  summaryMeta: {
    fontSize: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  emptyCard: {
    alignItems: "center",
    paddingVertical: 26,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  entriesCard: {
    padding: 0,
    overflow: "hidden",
  },
  entryRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  entryMain: {
    flex: 1,
    gap: 3,
  },
  entryTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  entryTitle: {
    flexShrink: 1,
    fontSize: 14,
    fontWeight: "700",
  },
  runningPill: {
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  runningPillText: {
    fontSize: 10,
    fontWeight: "700",
  },
  entryMeta: {
    fontSize: 12,
  },
  entryDuration: {
    fontSize: 14,
    fontWeight: "700",
  },
  entryNote: {
    fontSize: 12,
    fontStyle: "italic",
  },
  entryActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  entryAction: {
    padding: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: 16,
    maxHeight: "88%",
    overflow: "hidden",
  },
  modalContent: {
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  modalSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: -4,
  },
  timeRow: {
    flexDirection: "row",
    gap: 12,
  },
  timeField: {
    flex: 1,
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
