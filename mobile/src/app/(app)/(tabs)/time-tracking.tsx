import { useEffect, useMemo, useRef, useState } from "react";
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
import { useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer, ScreenHeader } from "../../../components/layout/Screen";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { IconButton } from "../../../components/ui/IconButton";
import { OptionPicker } from "../../../components/ui/OptionPicker";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { ErrorView, LoadingView } from "../../../components/ui/States";
import { TextField } from "../../../components/ui/TextField";
import { useI18n } from "../../../features/i18n/I18nContext";
import {
  elapsedSeconds,
  formatDateOnly,
  formatElapsed,
  formatMinutes,
  formatTime,
  isValidDateInputValue,
  shiftDateOnly,
  toDateInput,
  todayDateOnly,
} from "../../../lib/dates";
import { getApiErrorMessage } from "../../../services/api/client";
import { getGoals } from "../../../services/api/goals";
import { invalidateTimeRelated } from "../../../services/api/invalidation";
import { queryKeys } from "../../../services/api/queryKeys";
import { getTasks } from "../../../services/api/tasks";
import {
  createTimeEntry,
  deleteTimeEntry,
  getDailyActivity,
  getTimeEntries,
  updateTimeEntry,
} from "../../../services/api/timeEntries";
import { useAppTheme } from "../../../theme/ThemeContext";
import type {
  CreateTimeEntryPayload,
  Goal,
  Task,
  TimeEntry,
  UpdateTimeEntryPayload,
} from "../../../types/api";

const NO_GOAL = "__none__";
const NO_TASK = "__none__";
const POMODORO_FOCUS_SECONDS = 25 * 60;
const POMODORO_BREAK_SECONDS = 5 * 60;

interface TaskOption {
  id: string;
  title: string;
}

function taskMatchesGoal(task: Task, goalId: string): boolean {
  return task.goalId === goalId || task.goal?.id === goalId;
}

function flattenTaskOptionsForGoal(
  tasks: Task[],
  goalId: string,
): TaskOption[] {
  if (!goalId || goalId === NO_GOAL) return [];

  const options: TaskOption[] = [];

  for (const task of tasks) {
    if (taskMatchesGoal(task, goalId)) {
      options.push({ id: task.id, title: task.title });
    }

    for (const subtask of task.subtasks ?? []) {
      if (taskMatchesGoal(subtask, goalId)) {
        options.push({ id: subtask.id, title: `↳ ${subtask.title}` });
      }
    }
  }

  return options;
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function createSessionId(): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `pomodoro-${Date.now()}-${random}`;
}

function entryDateLabel(entry: TimeEntry): string {
  if (entry.activityDate) return formatDateOnly(entry.activityDate);
  return formatDateOnly(entry.startAt);
}

export default function TimeTrackingScreen() {
  const { colors } = useAppTheme();
  const { t, isRTL } = useI18n();
  const router = useRouter();
  const queryClient = useQueryClient();

  const entriesQuery = useQuery({
    queryKey: queryKeys.timeEntries,
    queryFn: () => getTimeEntries(),
  });
  const goalsQuery = useQuery({
    queryKey: queryKeys.goals,
    queryFn: getGoals,
  });
  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks,
    queryFn: () => getTasks(),
  });

  const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data]);
  const goals = useMemo<Goal[]>(() => goalsQuery.data ?? [], [goalsQuery.data]);
  const tasks = useMemo<Task[]>(() => tasksQuery.data ?? [], [tasksQuery.data]);

  const activeEntry = entries.find((entry) => entry.endAt === null) ?? null;
  const activeEntryId = activeEntry?.id;
  const activeIsPomodoro = activeEntry?.source === "POMODORO";

  const [tab, setTab] = useState<"track" | "daily">("track");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [timerKind, setTimerKind] = useState<"standard" | "pomodoro">("standard");
  const [breakEndsAt, setBreakEndsAt] = useState<number | null>(null);
  const pomodoroSessionRef = useRef<string | null>(null);
  const completedPomodoroRef = useRef<string | null>(null);

  useEffect(() => {
    if (!activeEntryId && breakEndsAt === null) return;

    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeEntryId, breakEndsAt]);

  useEffect(() => {
    if (breakEndsAt !== null && nowMs >= breakEndsAt) {
      setBreakEndsAt(null);
    }
  }, [breakEndsAt, nowMs]);

  const inBreak = breakEndsAt !== null && breakEndsAt > nowMs;
  const breakRemainingSeconds = inBreak
    ? Math.ceil((breakEndsAt - nowMs) / 1000)
    : 0;

  // Timer / Pomodoro setup
  const [timerGoalId, setTimerGoalId] = useState(NO_GOAL);
  const [timerTaskId, setTimerTaskId] = useState(NO_TASK);
  const [timerGoalPickerOpen, setTimerGoalPickerOpen] = useState(false);
  const [timerTaskPickerOpen, setTimerTaskPickerOpen] = useState(false);
  const [timerError, setTimerError] = useState<string | null>(null);

  // Manual entry form
  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null);
  const [formGoalId, setFormGoalId] = useState(NO_GOAL);
  const [formTaskId, setFormTaskId] = useState(NO_TASK);
  const [formGoalPickerOpen, setFormGoalPickerOpen] = useState(false);
  const [formTaskPickerOpen, setFormTaskPickerOpen] = useState(false);
  const [formHours, setFormHours] = useState("0");
  const [formMinutes, setFormMinutes] = useState("30");
  const [formDate, setFormDate] = useState("");
  const [formNote, setFormNote] = useState("");
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Daily activity
  const [dailyDate, setDailyDate] = useState(() => todayDateOnly());
  const dailyQuery = useQuery({
    queryKey: queryKeys.dailyActivity(dailyDate),
    queryFn: () => getDailyActivity(dailyDate),
    enabled: tab === "daily",
  });

  const startTimerMutation = useMutation({
    mutationFn: (payload: {
      goalId: string;
      taskId: string | null;
      source: "TIMER" | "POMODORO";
      clientSessionId?: string;
    }) =>
      createTimeEntry({
        startAt: new Date().toISOString(),
        goalId: payload.goalId,
        taskId: payload.taskId,
        source: payload.source,
        ...(payload.clientSessionId
          ? { clientSessionId: payload.clientSessionId }
          : {}),
      }),
    onSuccess: async (_saved, variables) => {
      setTimerError(null);
      setNowMs(Date.now());
      if (variables.source === "POMODORO") {
        pomodoroSessionRef.current = null;
      }
      await invalidateTimeRelated(queryClient);
    },
    onError: async (error) => {
      setTimerError(getApiErrorMessage(error));
      await invalidateTimeRelated(queryClient);
    },
  });

  const stopMutation = useMutation({
    mutationFn: (variables: {
      entry: TimeEntry;
      endAt?: string;
      completedPomodoro?: boolean;
      breakAfterSeconds?: number;
    }) => {
      const minimumEnd = new Date(variables.entry.startAt).getTime() + 1000;
      const endAt =
        variables.endAt ??
        new Date(Math.max(Date.now(), minimumEnd)).toISOString();
      return updateTimeEntry(variables.entry.id, { endAt });
    },
    onSuccess: async (_data, variables) => {
      setTimerError(null);

      if (variables.completedPomodoro) {
        completedPomodoroRef.current = null;
        setBreakEndsAt(
          Date.now() + (variables.breakAfterSeconds ?? POMODORO_BREAK_SECONDS) * 1000,
        );
        setNowMs(Date.now());
        Alert.alert(t("Focus complete. Take a 5 minute break."));
      }

      await invalidateTimeRelated(queryClient);
    },
    onError: async (error) => {
      Alert.alert(t("Unable to stop timer"), getApiErrorMessage(error));
      await invalidateTimeRelated(queryClient);
    },
  });

  // Auto-save a Pomodoro focus session after 25 minutes, exactly once.
  useEffect(() => {
    if (!activeEntry || activeEntry.source !== "POMODORO") {
      if (!activeEntry) completedPomodoroRef.current = null;
      return;
    }

    const targetEndMs =
      new Date(activeEntry.startAt).getTime() + POMODORO_FOCUS_SECONDS * 1000;

    if (
      nowMs >= targetEndMs &&
      completedPomodoroRef.current !== activeEntry.id &&
      !stopMutation.isPending
    ) {
      completedPomodoroRef.current = activeEntry.id;
      stopMutation.mutate({
        entry: activeEntry,
        endAt: new Date(targetEndMs).toISOString(),
        completedPomodoro: true,
      });
    }
  }, [activeEntry, nowMs, stopMutation]);

  const saveMutation = useMutation({
    mutationFn: (variables: {
      entry: TimeEntry | null;
      createPayload?: CreateTimeEntryPayload;
      updatePayload?: UpdateTimeEntryPayload;
    }) => {
      if (variables.entry) {
        return updateTimeEntry(variables.entry.id, variables.updatePayload ?? {});
      }
      return createTimeEntry(variables.createPayload ?? {});
    },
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
      Alert.alert(t("Unable to delete entry"), getApiErrorMessage(error)),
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

  const goalPickerOptions = goals.map((goal) => ({
    label: goal.title,
    value: goal.id,
  }));

  const timerTaskOptions = useMemo(
    () => flattenTaskOptionsForGoal(tasks, timerGoalId),
    [tasks, timerGoalId],
  );
  const formTaskOptions = useMemo(
    () => flattenTaskOptionsForGoal(tasks, formGoalId),
    [tasks, formGoalId],
  );

  const timerTaskPickerOptions = [
    { label: t("No task (unassigned)"), value: NO_TASK },
    ...timerTaskOptions.map((task) => ({ label: task.title, value: task.id })),
  ];
  const formTaskPickerOptions = [
    { label: t("No task (unassigned)"), value: NO_TASK },
    ...formTaskOptions.map((task) => ({ label: task.title, value: task.id })),
  ];

  const selectedTimerGoal = goals.find((goal) => goal.id === timerGoalId);
  const selectedTimerTask = timerTaskOptions.find(
    (task) => task.id === timerTaskId,
  );
  const selectedFormGoal = goals.find((goal) => goal.id === formGoalId);
  const selectedFormTask = formTaskOptions.find(
    (task) => task.id === formTaskId,
  );

  const resetForm = () => {
    setFormGoalId(NO_GOAL);
    setFormTaskId(NO_TASK);
    setFormHours("0");
    setFormMinutes("30");
    setFormDate(todayDateOnly());
    setFormNote("");
    setFormErrors({});
    setFormError(null);
  };

  const openCreateEntry = () => {
    setEditingEntry(null);
    resetForm();
    if (goals.length === 1) {
      setFormGoalId(goals[0].id);
    }
    setFormOpen(true);
  };

  const openEditEntry = (entry: TimeEntry) => {
    const duration = Math.max(1, entry.durationMinutes ?? 30);
    setEditingEntry(entry);
    setFormGoalId(entry.goalId ?? entry.goal?.id ?? NO_GOAL);
    setFormTaskId(entry.taskId ?? NO_TASK);
    setFormHours(String(Math.floor(duration / 60)));
    setFormMinutes(String(duration % 60));
    setFormDate(
      entry.activityDate
        ? entry.activityDate.slice(0, 10)
        : toDateInput(new Date(entry.startAt)),
    );
    setFormNote(entry.note ?? "");
    setFormErrors({});
    setFormError(null);
    setFormOpen(true);
  };

  const handleConfirmDelete = (entry: TimeEntry) => {
    const target = entry.goal?.title ?? entry.task?.title;
    Alert.alert(
      t("Delete time entry"),
      target
        ? `${t("Delete this entry")}: "${target}"? ${t("This cannot be undone.")}`
        : `${t("Delete this entry")}? ${t("This cannot be undone.")}`,
      [
        { text: t("Cancel"), style: "cancel" },
        {
          text: t("Delete"),
          style: "destructive",
          onPress: () => deleteMutation.mutate(entry.id),
        },
      ],
    );
  };

  const handleSaveEntry = () => {
    const errors: Record<string, string> = {};
    const trimmedDate = formDate.trim();
    const hoursText = formHours.trim() === "" ? "0" : formHours.trim();
    const minutesText = formMinutes.trim() === "" ? "0" : formMinutes.trim();

    if (formGoalId === NO_GOAL) {
      errors.goal = t("Goal is required.");
    }

    if (!/^\d+$/.test(hoursText)) {
      errors.hours = t("Hours must be a whole number between 0 and 24.");
    }
    if (!/^\d+$/.test(minutesText)) {
      errors.minutes = t("Minutes must be a whole number between 0 and 59.");
    }

    const hours = Number(hoursText);
    const minutes = Number(minutesText);

    if (/^\d+$/.test(hoursText) && hours > 24) {
      errors.hours = t("Hours must be a whole number between 0 and 24.");
    }
    if (/^\d+$/.test(minutesText) && minutes > 59) {
      errors.minutes = t("Minutes must be a whole number between 0 and 59.");
    }

    const totalMinutes = hours * 60 + minutes;
    if (
      !errors.hours &&
      !errors.minutes &&
      (totalMinutes < 1 || totalMinutes > 1440)
    ) {
      errors.minutes = t("Duration must be between 1 minute and 24 hours.");
    }

    if (minutes > 59 && !errors.minutes) {
      errors.minutes = t("Minutes must be a whole number between 0 and 59.");
    }

    if (!isValidDateInputValue(trimmedDate)) {
      errors.date = t("Use the format YYYY-MM-DD.");
    }

    if (formNote.length > 5000) {
      errors.note = t("Description must be 5000 characters or fewer.");
    }

    setFormErrors(errors);
    setFormError(null);
    if (Object.keys(errors).length > 0) return;

    const goalId = formGoalId;
    const taskId = formTaskId === NO_TASK ? null : formTaskId;
    const note = formNote.trim() ? formNote.trim() : null;

    if (editingEntry) {
      saveMutation.mutate({
        entry: editingEntry,
        updatePayload: {
          goalId,
          taskId,
          durationMinutes: totalMinutes,
          activityDate: trimmedDate,
          note,
        },
      });
    } else {
      saveMutation.mutate({
        entry: null,
        createPayload: {
          goalId,
          taskId,
          durationMinutes: totalMinutes,
          activityDate: trimmedDate,
          note,
          source: "MANUAL",
        },
      });
    }
  };

  const handleStartTimer = (source: "TIMER" | "POMODORO") => {
    setTimerError(null);

    if (timerGoalId === NO_GOAL) {
      setTimerError(t("Please select a goal first."));
      return;
    }

    setNowMs(Date.now());

    if (source === "POMODORO") {
      if (!pomodoroSessionRef.current) {
        pomodoroSessionRef.current = createSessionId();
      }
      startTimerMutation.mutate({
        goalId: timerGoalId,
        taskId: timerTaskId === NO_TASK ? null : timerTaskId,
        source,
        clientSessionId: pomodoroSessionRef.current,
      });
      return;
    }

    startTimerMutation.mutate({
      goalId: timerGoalId,
      taskId: timerTaskId === NO_TASK ? null : timerTaskId,
      source,
    });
  };

  const renderTimerCard = () => {
    if (activeEntry) {
      const isPomodoroActive = activeIsPomodoro;
      const remainingPomodoro = Math.max(
        0,
        POMODORO_FOCUS_SECONDS - activeElapsed,
      );
      const pomodoroPercent =
        (activeElapsed / POMODORO_FOCUS_SECONDS) * 100;

      return (
        <Card
          style={[
            styles.timerCard,
            { backgroundColor: colors.brandSoft, borderColor: colors.brand },
          ]}
        >
          <View style={styles.timerRunningLabel}>
            <View style={[styles.liveDot, { backgroundColor: colors.brand }]} />
            <Text style={[styles.timerLabel, { color: colors.brand }]}>
              {isPomodoroActive
                ? t("Focus session").toUpperCase()
                : t("TIMER RUNNING")}
            </Text>
          </View>
          <Text
            style={[styles.timerTaskTitle, { color: colors.textPrimary }]}
            numberOfLines={2}
          >
            {activeEntry.goal?.title ??
              activeEntry.task?.title ??
              t("Unassigned time entry")}
          </Text>
          {activeEntry.task && activeEntry.goal ? (
            <Text
              style={[styles.timerMeta, { color: colors.textSecondary }]}
              numberOfLines={1}
            >
              {activeEntry.task.title}
            </Text>
          ) : null}
          <Text style={[styles.timerMeta, { color: colors.textSecondary }]}>
            {t("Started")} {formatDateOnly(activeEntry.startAt)} ·{" "}
            {formatTime(activeEntry.startAt)}
          </Text>

          {isPomodoroActive ? (
            <>
              <Text
                style={[styles.elapsed, { color: colors.textPrimary }]}
                accessibilityLabel={`${t("Focus remaining")} ${formatCountdown(
                  remainingPomodoro,
                )}`}
              >
                {formatCountdown(remainingPomodoro)}
              </Text>
              <ProgressBar percent={pomodoroPercent} height={6} />
              <Text
                style={[styles.timerHelp, { color: colors.textSecondary }]}
              >
                {t("Break time is never recorded as productive time.")}
              </Text>
            </>
          ) : (
            <Text
              style={[styles.elapsed, { color: colors.textPrimary }]}
              accessibilityLabel={`Elapsed time ${formatElapsed(
                activeEntry.startAt,
                nowMs,
              )}`}
            >
              {formatElapsed(activeEntry.startAt, nowMs)}
            </Text>
          )}

          <Button
            label={
              stopMutation.isPending
                ? t("Stopping...")
                : isPomodoroActive
                  ? t("Stop focus")
                  : t("Stop timer")
            }
            onPress={() => stopMutation.mutate({ entry: activeEntry })}
            loading={stopMutation.isPending}
            disabled={stopMutation.isPending}
            icon={
              <Ionicons name="stop" size={16} color={colors.onBrand} />
            }
          />
        </Card>
      );
    }

    if (inBreak) {
      return (
        <Card
          style={[
            styles.timerCard,
            { backgroundColor: colors.infoSoft, borderColor: colors.info },
          ]}
        >
          <View style={styles.timerRunningLabel}>
            <Ionicons name="cafe-outline" size={18} color={colors.info} />
            <Text style={[styles.timerLabel, { color: colors.info }]}>
              {t("Break").toUpperCase()}
            </Text>
          </View>
          <Text style={[styles.elapsed, { color: colors.textPrimary }]}>
            {formatCountdown(breakRemainingSeconds)}
          </Text>
          <Text style={[styles.timerHelp, { color: colors.textSecondary }]}>
            {t("Break time is never recorded as productive time.")}
          </Text>
          <Button
            label={t("Skip break")}
            variant="secondary"
            onPress={() => setBreakEndsAt(null)}
          />
        </Card>
      );
    }

    return (
      <Card style={styles.timerCard}>
        <View style={styles.timerHeaderRow}>
          <Ionicons name="timer-outline" size={20} color={colors.brand} />
          <Text style={[styles.timerTitle, { color: colors.textPrimary }]}>
            {t("Start a timer")}
          </Text>
        </View>
        <Text style={[styles.timerHelp, { color: colors.textSecondary }]}>
          {t(
            "Only one timer can run at a time. Elapsed time is calculated from the saved start time and updates live.",
          )}
        </Text>

        <View style={styles.timerKindRow}>
          {(["standard", "pomodoro"] as const).map((kind) => {
            const selected = timerKind === kind;
            return (
              <Pressable
                key={kind}
                onPress={() => {
                  setTimerKind(kind);
                  setTimerError(null);
                }}
                disabled={startTimerMutation.isPending}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.timerKindOption,
                  {
                    backgroundColor: selected
                      ? colors.brandSoft
                      : colors.surfaceMuted,
                    borderColor: selected ? colors.brand : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.timerKindText,
                    { color: selected ? colors.brand : colors.textSecondary },
                  ]}
                >
                  {kind === "standard"
                    ? t("Standard timer")
                    : t("Pomodoro 25/5")}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {timerKind === "pomodoro" ? (
          <Text style={[styles.timerHelp, { color: colors.textSecondary }]}>
            {t(
              "Pomodoro sessions are saved once to the selected goal. Breaks are never counted.",
            )}
          </Text>
        ) : null}

        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
            {t("Goal (required)")}
          </Text>
          <Button
            label={
              selectedTimerGoal ? selectedTimerGoal.title : t("Select goal")
            }
            variant="secondary"
            onPress={() => setTimerGoalPickerOpen(true)}
            disabled={startTimerMutation.isPending || goals.length === 0}
            icon={
              <Ionicons
                name="chevron-down"
                size={16}
                color={colors.textSecondary}
              />
            }
          />
        </View>

        <View style={styles.field}>
          <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
            {t("Task (optional)")}
          </Text>
          <Button
            label={
              selectedTimerTask
                ? selectedTimerTask.title
                : t("No task (unassigned)")
            }
            variant="secondary"
            onPress={() => setTimerTaskPickerOpen(true)}
            disabled={startTimerMutation.isPending || timerGoalId === NO_GOAL}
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
          label={
            startTimerMutation.isPending
              ? t("Starting...")
              : timerKind === "pomodoro"
                ? t("Start focus")
                : t("Start timer")
          }
          onPress={() => handleStartTimer(timerKind === "pomodoro" ? "POMODORO" : "TIMER")}
          loading={startTimerMutation.isPending}
          disabled={startTimerMutation.isPending}
          icon={
            <Ionicons name="play" size={16} color={colors.onBrand} />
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
      </Card>
    );
  };

  const renderTrackTab = () => {
    return (
      <>
        {goals.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Ionicons
              name="flag-outline"
              size={26}
              color={colors.textMuted}
            />
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
              {t("No goals yet")}
            </Text>
            <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
              {t(
                "No goals yet. Create a goal first to track time toward it.",
              )}
            </Text>
            <Button
              label={t("Create goal")}
              fullWidth={false}
              onPress={() => router.push("/goal-form")}
            />
          </Card>
        ) : (
          renderTimerCard()
        )}

        <View style={styles.summaryRow}>
          <Card style={styles.summaryCard}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
              {t("COMPLETED")}
            </Text>
            <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
              {formatMinutes(completedMinutes)}
            </Text>
            <Text style={[styles.summaryMeta, { color: colors.textSecondary }]}>
              {completedEntries.length}{" "}
              {completedEntries.length === 1 ? t("entry") : t("entries")}
            </Text>
          </Card>
          <Card style={styles.summaryCard}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
              {t("TOTAL TRACKED")}
            </Text>
            <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
              {formatMinutes(totalTracked)}
            </Text>
            <Text style={[styles.summaryMeta, { color: colors.textSecondary }]}>
              {activeEntry ? t("Includes running timer") : t("Logged time")}
            </Text>
          </Card>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("Time entries")}
          </Text>
          {entries.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Ionicons
                name="time-outline"
                size={26}
                color={colors.textMuted}
              />
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
                {t("No time tracked yet")}
              </Text>
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                {t(
                  "Start a timer above or add a manual entry to record work you already completed.",
                )}
              </Text>
            </Card>
          ) : (
            <Card style={styles.entriesCard}>
              {entries.map((entry, index) => {
                const isRunning = entry.endAt === null;
                const sourceLabel =
                  entry.source === "POMODORO"
                    ? t("Pomodoro")
                    : entry.source === "TIMER"
                      ? t("Timer")
                      : t("Manual");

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
                          {entry.goal?.title ?? t("No goal")}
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
                              {t("Running")}
                            </Text>
                          </View>
                        ) : null}
                      </View>

                      {entry.task ? (
                        <Text
                          style={[
                            styles.entryMeta,
                            { color: colors.textSecondary },
                          ]}
                          numberOfLines={1}
                        >
                          {entry.task.title}
                        </Text>
                      ) : null}

                      <Text
                        style={[
                          styles.entryMeta,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {sourceLabel} · {entryDateLabel(entry)}
                        {entry.endAt
                          ? ` · ${formatTime(entry.startAt)} – ${formatTime(
                              entry.endAt,
                            )}`
                          : ""}
                      </Text>

                      <Text
                        style={[
                          styles.entryDuration,
                          {
                            color: isRunning
                              ? colors.brand
                              : colors.textPrimary,
                          },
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
                      {!isRunning ? (
                        <Pressable
                          onPress={() => openEditEntry(entry)}
                          accessibilityRole="button"
                          accessibilityLabel={t("Edit time entry")}
                          hitSlop={6}
                          style={styles.entryAction}
                        >
                          <Ionicons
                            name="pencil-outline"
                            size={18}
                            color={colors.textSecondary}
                          />
                        </Pressable>
                      ) : null}
                      <Pressable
                        onPress={() => handleConfirmDelete(entry)}
                        accessibilityRole="button"
                        accessibilityLabel={t("Delete time entry")}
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
      </>
    );
  };

  const renderDailyTab = () => {
    if (dailyQuery.isPending) {
      return <LoadingView label={t("Loading time entries...")} />;
    }

    if (dailyQuery.isError) {
      return (
        <View style={styles.stateWrapper}>
          <ErrorView
            title={t("Unable to load time entries")}
            message={getApiErrorMessage(dailyQuery.error)}
            onRetry={() => void dailyQuery.refetch()}
            isRetrying={dailyQuery.isFetching}
          />
        </View>
      );
    }

    const activity = dailyQuery.data;
    const completedCount = activity.entries.filter(
      (entry) => !entry.isRunning,
    ).length;
    const maxGoalMinutes = Math.max(
      1,
      ...activity.byGoal.map((item) => item.totalMinutes),
    );

    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.dateCard}>
          <View style={styles.dateNavRow}>
            <IconButton
              icon={isRTL ? "chevron-forward" : "chevron-back"}
              accessibilityLabel={t("Previous day")}
              onPress={() => setDailyDate((current) => shiftDateOnly(current, -1))}
            />
            <View style={styles.dateCenter}>
              <Text style={[styles.dateLabel, { color: colors.textPrimary }]}>
                {formatDateOnly(activity.date)}
              </Text>
              <Text style={[styles.dateRaw, { color: colors.textSecondary }]}>
                {activity.date}
              </Text>
            </View>
            <IconButton
              icon={isRTL ? "chevron-back" : "chevron-forward"}
              accessibilityLabel={t("Next day")}
              onPress={() => setDailyDate((current) => shiftDateOnly(current, 1))}
            />
          </View>
          {dailyDate !== todayDateOnly() ? (
            <Button
              label={t("Today")}
              variant="secondary"
              size="sm"
              onPress={() => setDailyDate(todayDateOnly())}
            />
          ) : null}
        </Card>

        <View style={styles.summaryRow}>
          <Card style={styles.summaryCard}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
              {t("Productive time")}
            </Text>
            <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
              {formatMinutes(activity.totalMinutes)}
            </Text>
            <Text style={[styles.summaryMeta, { color: colors.textSecondary }]}>
              {t("Includes running timer")}
            </Text>
          </Card>
          <Card style={styles.summaryCard}>
            <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
              {t("Activities completed")}
            </Text>
            <Text style={[styles.summaryValue, { color: colors.textPrimary }]}>
              {completedCount}
            </Text>
            <Text style={[styles.summaryMeta, { color: colors.textSecondary }]}>
              {activity.entries.length}{" "}
              {activity.entries.length === 1 ? t("entry") : t("entries")}
            </Text>
          </Card>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("Time per goal")}
          </Text>
          <Card style={styles.goalBreakdownCard}>
            {activity.byGoal.length === 0 ? (
              <Text
                style={[styles.emptyInlineText, { color: colors.textSecondary }]}
              >
                {t("No activity recorded for this day.")}
              </Text>
            ) : (
              activity.byGoal.map((item, index) => (
                <View
                  key={item.goalId ?? "none"}
                  style={[
                    styles.goalBreakdownRow,
                    index > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.goalBreakdownHeader}>
                    <Text
                      style={[
                        styles.goalBreakdownTitle,
                        { color: colors.textPrimary },
                      ]}
                      numberOfLines={1}
                    >
                      {item.goalTitle ?? t("No goal")}
                    </Text>
                    <Text
                      style={[
                        styles.goalBreakdownValue,
                        { color: colors.textPrimary },
                      ]}
                    >
                      {formatMinutes(item.totalMinutes)}
                    </Text>
                  </View>
                  <ProgressBar
                    percent={(item.totalMinutes / maxGoalMinutes) * 100}
                    height={6}
                  />
                  <Text
                    style={[
                      styles.goalBreakdownMeta,
                      { color: colors.textSecondary },
                    ]}
                  >
                    {item.entryCount}{" "}
                    {item.entryCount === 1 ? t("entry") : t("entries")}
                  </Text>
                </View>
              ))
            )}
          </Card>
        </View>

        <View>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {t("All entries")}
          </Text>
          {activity.entries.length === 0 ? (
            <Card style={styles.emptyCard}>
              <Ionicons
                name="calendar-outline"
                size={26}
                color={colors.textMuted}
              />
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
                {t("No activity recorded for this day.")}
              </Text>
            </Card>
          ) : (
            <Card style={styles.entriesCard}>
              {activity.entries.map((entry, index) => (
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
                    <Text
                      style={[styles.entryTitle, { color: colors.textPrimary }]}
                      numberOfLines={1}
                    >
                      {entry.goal?.title ?? t("No goal")}
                    </Text>
                    {entry.task ? (
                      <Text
                        style={[
                          styles.entryMeta,
                          { color: colors.textSecondary },
                        ]}
                        numberOfLines={1}
                      >
                        {entry.task.title}
                      </Text>
                    ) : null}
                    <Text
                      style={[styles.entryMeta, { color: colors.textSecondary }]}
                    >
                      {entry.source === "POMODORO"
                        ? t("Pomodoro")
                        : entry.source === "TIMER"
                          ? t("Timer")
                          : t("Manual")}
                      {entry.isRunning
                        ? ` · ${t("Running")}`
                        : ` · ${formatMinutes(entry.minutes)}`}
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
                    {!entry.isRunning ? (
                      <Pressable
                        onPress={() => openEditEntry(entry)}
                        accessibilityRole="button"
                        accessibilityLabel={t("Edit time entry")}
                        hitSlop={6}
                        style={styles.entryAction}
                      >
                        <Ionicons
                          name="pencil-outline"
                          size={18}
                          color={colors.textSecondary}
                        />
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={() => handleConfirmDelete(entry)}
                      accessibilityRole="button"
                      accessibilityLabel={t("Delete time entry")}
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
              ))}
            </Card>
          )}
        </View>
      </ScrollView>
    );
  };

  const renderContent = () => {
    if (tab === "daily") {
      return renderDailyTab();
    }

    if (entriesQuery.isPending || goalsQuery.isPending) {
      return <LoadingView label={t("Loading time entries...")} />;
    }

    if (entriesQuery.isError) {
      return (
        <View style={styles.stateWrapper}>
          <ErrorView
            title={t("Unable to load time entries")}
            message={getApiErrorMessage(entriesQuery.error)}
            onRetry={() => void entriesQuery.refetch()}
            isRetrying={entriesQuery.isFetching}
          />
        </View>
      );
    }

    return (
      <ScrollView contentContainerStyle={styles.content}>
        {renderTrackTab()}
      </ScrollView>
    );
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t("Time Tracking")}
        subtitle={t("Live timers, manual entries and totals")}
        right={
          <IconButton
            icon="add"
            tone="brand"
            accessibilityLabel={t("Add Time")}
            onPress={openCreateEntry}
          />
        }
      />

      <View style={styles.tabRow}>
        {(["track", "daily"] as const).map((item) => {
          const selected = tab === item;
          return (
            <Pressable
              key={item}
              onPress={() => setTab(item)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[
                styles.tabOption,
                {
                  backgroundColor: selected
                    ? colors.brandSoft
                    : colors.surfaceMuted,
                  borderColor: selected ? colors.brand : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: selected ? colors.brand : colors.textSecondary },
                ]}
              >
                {item === "track" ? t("Time entries") : t("Daily activity")}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.flex}>{renderContent()}</View>

      <OptionPicker
        visible={timerGoalPickerOpen}
        title={t("Select goal for timer")}
        options={goalPickerOptions}
        selectedValue={timerGoalId}
        onSelect={(value) => {
          setTimerGoalId(value);
          setTimerTaskId(NO_TASK);
        }}
        onClose={() => setTimerGoalPickerOpen(false)}
      />

      <OptionPicker
        visible={timerTaskPickerOpen}
        title={t("Select task")}
        options={timerTaskPickerOptions}
        selectedValue={timerTaskId}
        onSelect={setTimerTaskId}
        onClose={() => setTimerTaskPickerOpen(false)}
      />

      <OptionPicker
        visible={formGoalPickerOpen}
        title={t("Select goal for manual time")}
        options={goalPickerOptions}
        selectedValue={formGoalId}
        onSelect={(value) => {
          setFormGoalId(value);
          setFormTaskId(NO_TASK);
        }}
        onClose={() => setFormGoalPickerOpen(false)}
      />

      <OptionPicker
        visible={formTaskPickerOpen}
        title={t("Select task (optional)")}
        options={formTaskPickerOptions}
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
                {editingEntry ? t("Edit time entry") : t("Add Time")}
              </Text>
              <Text
                style={[styles.modalSubtitle, { color: colors.textSecondary }]}
              >
                {editingEntry
                  ? t(
                      "Edit the goal, task, duration, date or description. Goal progress updates automatically.",
                    )
                  : t("Duration is saved immediately as actual tracked time.")}
              </Text>

              <View style={styles.field}>
                <Text
                  style={[styles.fieldLabel, { color: colors.textSecondary }]}
                >
                  {t("Goal (required)")}
                </Text>
                <Button
                  label={
                    selectedFormGoal
                      ? selectedFormGoal.title
                      : t("Select goal")
                  }
                  variant="secondary"
                  onPress={() => setFormGoalPickerOpen(true)}
                  disabled={saveMutation.isPending}
                  icon={
                    <Ionicons
                      name="chevron-down"
                      size={16}
                      color={colors.textSecondary}
                    />
                  }
                />
                {formErrors.goal ? (
                  <Text style={[styles.inlineError, { color: colors.crimson }]}>
                    {formErrors.goal}
                  </Text>
                ) : null}
              </View>

              <View style={styles.field}>
                <Text
                  style={[styles.fieldLabel, { color: colors.textSecondary }]}
                >
                  {t("Task (optional)")}
                </Text>
                <Button
                  label={
                    selectedFormTask
                      ? selectedFormTask.title
                      : t("No task (unassigned)")
                  }
                  variant="secondary"
                  onPress={() => setFormTaskPickerOpen(true)}
                  disabled={saveMutation.isPending || formGoalId === NO_GOAL}
                  icon={
                    <Ionicons
                      name="chevron-down"
                      size={16}
                      color={colors.textSecondary}
                    />
                  }
                />
              </View>

              <Text
                style={[styles.fieldLabel, { color: colors.textSecondary }]}
              >
                {t("Enter hours and minutes")}
              </Text>
              <View style={styles.timeRow}>
                <View style={styles.timeField}>
                  <TextField
                    label={t("Hours (0-24)")}
                    value={formHours}
                    onChangeText={setFormHours}
                    placeholder="0"
                    keyboardType="number-pad"
                    error={formErrors.hours}
                    editable={!saveMutation.isPending}
                  />
                </View>
                <View style={styles.timeField}>
                  <TextField
                    label={t("Minutes (0-59)")}
                    value={formMinutes}
                    onChangeText={setFormMinutes}
                    placeholder="30"
                    keyboardType="number-pad"
                    error={formErrors.minutes}
                    editable={!saveMutation.isPending}
                  />
                </View>
              </View>

              <TextField
                label={t("Activity date")}
                value={formDate}
                onChangeText={setFormDate}
                placeholder={t("YYYY-MM-DD")}
                autoCapitalize="none"
                error={formErrors.date}
                editable={!saveMutation.isPending}
                required
              />

              <TextField
                label={t("Description (optional)")}
                value={formNote}
                onChangeText={setFormNote}
                placeholder={t("Optional note about what you worked on")}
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
                  label={t("Cancel")}
                  variant="secondary"
                  onPress={() => setFormOpen(false)}
                  disabled={saveMutation.isPending}
                  style={styles.modalAction}
                />
                <Button
                  label={
                    saveMutation.isPending
                      ? t("Saving...")
                      : editingEntry
                        ? t("Save changes")
                        : t("Add entry")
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
  tabRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  tabOption: {
    flex: 1,
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 8,
  },
  tabText: {
    fontSize: 13,
    fontWeight: "700",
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
  timerKindRow: {
    flexDirection: "row",
    gap: 8,
  },
  timerKindOption: {
    flex: 1,
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 8,
  },
  timerKindText: {
    fontSize: 13,
    fontWeight: "700",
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
  dateCard: {
    gap: 10,
  },
  dateNavRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  dateCenter: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  dateLabel: {
    fontSize: 16,
    fontWeight: "700",
  },
  dateRaw: {
    fontSize: 12,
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
  emptyInlineText: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
    paddingVertical: 8,
  },
  goalBreakdownCard: {
    padding: 0,
  },
  goalBreakdownRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  goalBreakdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  goalBreakdownTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
  },
  goalBreakdownValue: {
    fontSize: 13,
    fontWeight: "700",
  },
  goalBreakdownMeta: {
    fontSize: 12,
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
