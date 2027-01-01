import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  AppState,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenContainer, ScreenHeader } from "../../../components/layout/Screen";
import { SimplePill } from "../../../components/ui/Badges";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { IconButton } from "../../../components/ui/IconButton";
import { OptionPicker } from "../../../components/ui/OptionPicker";
import { ProgressBar } from "../../../components/ui/ProgressBar";
import { ErrorView, LoadingView } from "../../../components/ui/States";
import { TextField } from "../../../components/ui/TextField";
import { useI18n } from "../../../features/i18n/I18nContext";
import {
  Hourglass,
  type HourglassTimerMode,
  type HourglassTimerState,
} from "../../../features/time-tracking/Hourglass";
import {
  formatCountdownSeconds,
  formatDateOnly,
  formatDurationSeconds,
  formatHours,
  formatMinutes,
  formatTime,
  isValidDateInputValue,
  shiftDateOnly,
  toDateInput,
  todayDateOnly,
} from "../../../lib/dates";
import {
  computeActiveTimerSnapshot,
  DEFAULT_COUNTDOWN_MINUTES,
  isTimeEntryPaused,
  POMODORO_BREAK_SECONDS,
  POMODORO_FOCUS_SECONDS,
  type TimerDisplayMode,
} from "../../../lib/timerAccounting";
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
  pauseTimeEntry,
  resumeTimeEntry,
  stopTimeEntry,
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
const COUNTDOWN_PRESETS = [15, 25, 45, 60];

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

function createSessionId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${random}`;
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
  const params = useLocalSearchParams<{ goalId?: string; taskId?: string }>();

  // Poll the shared server timer state so start/pause/resume/stop actions made
  // on another device appear here within a few seconds.
  const TIMER_SYNC_INTERVAL_MS = 4_000;

  const entriesQuery = useQuery({
    queryKey: queryKeys.timeEntries,
    queryFn: () => getTimeEntries(),
    refetchInterval: TIMER_SYNC_INTERVAL_MS,
  });
  const goalsQuery = useQuery({
    queryKey: queryKeys.goals,
    queryFn: getGoals,
    refetchInterval: TIMER_SYNC_INTERVAL_MS,
  });
  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks,
    queryFn: () => getTasks(),
    refetchInterval: 10_000,
  });

  const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data]);
  const goals = useMemo<Goal[]>(() => goalsQuery.data ?? [], [goalsQuery.data]);
  const tasks = useMemo<Task[]>(() => tasksQuery.data ?? [], [tasksQuery.data]);

  const activeEntry = entries.find((entry) => entry.endAt === null) ?? null;
  const activeEntryId = activeEntry?.id;
  const activePaused = activeEntry ? isTimeEntryPaused(activeEntry) : false;

  const [tab, setTab] = useState<"track" | "daily">("track");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [timerMode, setTimerMode] = useState<TimerDisplayMode>("pomodoro");
  const [countdownMinutesText, setCountdownMinutesText] = useState(
    String(DEFAULT_COUNTDOWN_MINUTES),
  );
  const [breakEndsAt, setBreakEndsAt] = useState<number | null>(null);
  const [completedBanner, setCompletedBanner] = useState(false);
  const clientSessionRef = useRef<string | null>(null);
  const autoCompletedRef = useRef<string | null>(null);
  const appliedParamsRef = useRef<string>("");

  // Sync timer clock and server state whenever the app returns to foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        setNowMs(Date.now());
        void invalidateTimeRelated(queryClient);
      }
    });
    return () => subscription.remove();
  }, [queryClient]);

  // Tick once per second strictly while running or during a break.
  useEffect(() => {
    const shouldTick = (activeEntryId && !activePaused) || breakEndsAt !== null;
    if (!shouldTick) return;

    const interval = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [activeEntryId, activePaused, breakEndsAt]);

  useEffect(() => {
    if (breakEndsAt !== null && nowMs >= breakEndsAt) {
      setBreakEndsAt(null);
    }
  }, [breakEndsAt, nowMs]);

  const inBreak = breakEndsAt !== null && breakEndsAt > nowMs;
  const breakRemainingExact = inBreak ? (breakEndsAt - nowMs) / 1000 : 0;
  const breakRemainingSeconds = inBreak
    ? Math.ceil(breakRemainingExact)
    : 0;

  // Timer setup
  const [timerGoalId, setTimerGoalId] = useState(NO_GOAL);
  const [timerTaskId, setTimerTaskId] = useState(NO_TASK);
  const [timerGoalPickerOpen, setTimerGoalPickerOpen] = useState(false);
  const [timerTaskPickerOpen, setTimerTaskPickerOpen] = useState(false);
  const [timerError, setTimerError] = useState<string | null>(null);

  // Apply deep-link params (e.g. from Goal Details / Task Details) once per param combo.
  useEffect(() => {
    const pGoal = typeof params.goalId === "string" ? params.goalId : "";
    const pTask = typeof params.taskId === "string" ? params.taskId : "";
    const key = `${pGoal}|${pTask}`;
    if (!pGoal && !pTask) return;
    if (appliedParamsRef.current === key) return;

    if (pGoal && goals.some((g) => g.id === pGoal)) {
      setTimerGoalId(pGoal);
      if (pTask && tasks.some((item) => item.id === pTask)) {
        setTimerTaskId(pTask);
      } else {
        setTimerTaskId(NO_TASK);
      }
      appliedParamsRef.current = key;
    } else if (!pGoal && pTask) {
      const matched = tasks.find((item) => item.id === pTask);
      if (matched) {
        if (matched.goalId) setTimerGoalId(matched.goalId);
        setTimerTaskId(matched.id);
        appliedParamsRef.current = key;
      }
    }
  }, [params.goalId, params.taskId, goals, tasks]);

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
    refetchInterval: TIMER_SYNC_INTERVAL_MS,
  });

  const startTimerMutation = useMutation({
    mutationFn: (payload: {
      goalId: string;
      taskId: string | null;
      source: "TIMER" | "POMODORO";
      plannedSeconds?: number;
      clientSessionId: string;
    }) =>
      createTimeEntry({
        startAt: new Date().toISOString(),
        goalId: payload.goalId,
        taskId: payload.taskId,
        source: payload.source,
        plannedSeconds: payload.plannedSeconds,
        clientSessionId: payload.clientSessionId,
      }),
    onSuccess: async () => {
      setTimerError(null);
      setCompletedBanner(false);
      setBreakEndsAt(null);
      setNowMs(Date.now());
      clientSessionRef.current = null;
      await invalidateTimeRelated(queryClient);
    },
    onError: async (error) => {
      setTimerError(getApiErrorMessage(error));
      await invalidateTimeRelated(queryClient);
    },
  });

  const pauseMutation = useMutation({
    mutationFn: (id: string) => pauseTimeEntry(id),
    onSuccess: async () => {
      setTimerError(null);
      setNowMs(Date.now());
      await invalidateTimeRelated(queryClient);
    },
    onError: async (error) => {
      Alert.alert(t("Unable to pause timer"), getApiErrorMessage(error));
      await invalidateTimeRelated(queryClient);
    },
  });

  const resumeMutation = useMutation({
    mutationFn: (id: string) => resumeTimeEntry(id),
    onSuccess: async () => {
      setTimerError(null);
      setNowMs(Date.now());
      await invalidateTimeRelated(queryClient);
    },
    onError: async (error) => {
      Alert.alert(t("Unable to resume timer"), getApiErrorMessage(error));
      await invalidateTimeRelated(queryClient);
    },
  });

  const stopMutation = useMutation({
    mutationFn: (variables: {
      entry: TimeEntry;
      completedPomodoro?: boolean;
      completedCountdown?: boolean;
    }) => stopTimeEntry(variables.entry.id),
    onSuccess: async (_data, variables) => {
      setTimerError(null);
      autoCompletedRef.current = null;
      setNowMs(Date.now());
      setCompletedBanner(
        Boolean(variables.completedPomodoro || variables.completedCountdown),
      );

      if (variables.completedPomodoro) {
        setBreakEndsAt(Date.now() + POMODORO_BREAK_SECONDS * 1000);
        Alert.alert(t("Focus complete. Take a 5 minute break."));
      } else if (variables.completedCountdown) {
        Alert.alert(t("Countdown finished and saved."));
      }

      await invalidateTimeRelated(queryClient);
    },
    onError: async (error) => {
      Alert.alert(t("Unable to stop timer"), getApiErrorMessage(error));
      await invalidateTimeRelated(queryClient);
    },
  });

  const activeSnapshot = activeEntry
    ? computeActiveTimerSnapshot(activeEntry, nowMs)
    : null;

  const parsedCountdownMinutes = useMemo(() => {
    const value = Number(countdownMinutesText.trim());
    if (!Number.isFinite(value) || value < 1) return DEFAULT_COUNTDOWN_MINUTES;
    return Math.max(1, Math.min(1440, Math.floor(value)));
  }, [countdownMinutesText]);

  // Hourglass props are derived strictly from the server-authoritative timer
  // snapshot (or the local-only Pomodoro break), never from a second clock.
  let hourglassState: HourglassTimerState = "idle";
  let hourglassMode: HourglassTimerMode = timerMode;
  let hourglassTotalSeconds =
    timerMode === "pomodoro"
      ? POMODORO_FOCUS_SECONDS
      : timerMode === "countdown"
        ? parsedCountdownMinutes * 60
        : 0;
  let hourglassRemainingSeconds = hourglassTotalSeconds;
  let hourglassProgress = 0;

  if (activeEntry && activeSnapshot) {
    hourglassMode = activeSnapshot.mode;
    hourglassTotalSeconds = activeSnapshot.totalSeconds;
    hourglassState = activeSnapshot.isPaused ? "paused" : "running";
    hourglassRemainingSeconds = activeSnapshot.remainingSeconds;
    hourglassProgress = activeSnapshot.progress;
  } else if (inBreak) {
    hourglassMode = "pomodoro";
    hourglassState = "break";
    hourglassTotalSeconds = POMODORO_BREAK_SECONDS;
    hourglassRemainingSeconds = breakRemainingSeconds;
    hourglassProgress = Math.min(
      1,
      Math.max(
        0,
        (POMODORO_BREAK_SECONDS - breakRemainingExact) / POMODORO_BREAK_SECONDS,
      ),
    );
  } else if (completedBanner) {
    hourglassState = "completed";
    hourglassRemainingSeconds = 0;
    hourglassProgress = 1;
  }

  const hourglassRemainingRatio = Math.max(
    0,
    Math.min(1, 1 - hourglassProgress),
  );
  const hourglassSessionKind: "focus" | "break" =
    hourglassState === "break" ? "break" : "focus";

  // Auto-stop Pomodoro focus or countdown exactly once when remaining reaches 0.
  useEffect(() => {
    if (!activeEntry || !activeSnapshot) {
      if (!activeEntry) autoCompletedRef.current = null;
      return;
    }
    if (activeSnapshot.isPaused) return;
    if (activeSnapshot.mode === "elapsed") return;

    if (
      activeSnapshot.totalSeconds > 0 &&
      activeSnapshot.remainingSeconds <= 0 &&
      autoCompletedRef.current !== activeEntry.id &&
      !stopMutation.isPending &&
      !pauseMutation.isPending
    ) {
      autoCompletedRef.current = activeEntry.id;
      stopMutation.mutate({
        entry: activeEntry,
        completedPomodoro: activeSnapshot.mode === "pomodoro",
        completedCountdown: activeSnapshot.mode === "countdown",
      });
    }
  }, [activeEntry, activeSnapshot, stopMutation, pauseMutation.isPending]);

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
  const activeElapsedSeconds = activeSnapshot?.elapsedSeconds ?? 0;
  const activeMinutes = Math.floor(activeElapsedSeconds / 60);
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
  const activeGoal = activeEntry?.goalId
    ? goals.find((goal) => goal.id === activeEntry.goalId)
    : undefined;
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
    if (selectedTimerGoal) {
      setFormGoalId(selectedTimerGoal.id);
    } else if (goals.length === 1) {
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

  const handleStartTimer = () => {
    setTimerError(null);

    if (timerGoalId === NO_GOAL) {
      setTimerError(t("Please select a goal first."));
      return;
    }

    let source: "TIMER" | "POMODORO" = "TIMER";
    let plannedSeconds: number | undefined;

    if (timerMode === "pomodoro") {
      source = "POMODORO";
      plannedSeconds = POMODORO_FOCUS_SECONDS;
    } else if (timerMode === "countdown") {
      const minutes = Number(countdownMinutesText.trim());
      if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
        setTimerError(
          t("Countdown duration must be between 1 and 1440 minutes."),
        );
        return;
      }
      plannedSeconds = minutes * 60;
    }

    if (!clientSessionRef.current) {
      clientSessionRef.current = createSessionId(timerMode);
    }

    setNowMs(Date.now());
    startTimerMutation.mutate({
      goalId: timerGoalId,
      taskId: timerTaskId === NO_TASK ? null : timerTaskId,
      source,
      plannedSeconds,
      clientSessionId: clientSessionRef.current,
    });
  };

  const renderGoalProgressPill = (goal?: Goal) => {
    if (!goal) return null;
    return (
      <View
        style={[
          styles.goalProgressBox,
          { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
        ]}
      >
        <View style={styles.goalProgressRow}>
          <Text
            style={[styles.goalProgressTitle, { color: colors.textPrimary }]}
            numberOfLines={1}
          >
            {goal.title}
          </Text>
          <Text style={[styles.goalProgressValue, { color: colors.brand }]}>
            {formatHours(goal.loggedMinutes)}
            {goal.targetMinutes ? ` / ${formatHours(goal.targetMinutes)}` : ""}
          </Text>
        </View>
        {goal.targetMinutes ? (
          <>
            <ProgressBar
              percent={goal.progressPercent ?? 0}
              height={5}
            />
            <Text style={[styles.goalProgressMeta, { color: colors.textSecondary }]}>
              {formatHours(goal.remainingMinutes ?? 0)} {t("remaining")}
            </Text>
          </>
        ) : null}
      </View>
    );
  };

  const renderTimerCard = () => {
    if (activeEntry && activeSnapshot) {
      const paused = activeSnapshot.isPaused;
      const isPomodoro = activeSnapshot.mode === "pomodoro";
      const isCountdown = activeSnapshot.mode === "countdown";
      const isBusy =
        pauseMutation.isPending ||
        resumeMutation.isPending ||
        stopMutation.isPending;

      const badgeLabel = paused
        ? t("TIMER PAUSED")
        : isPomodoro
          ? t("Focus session").toUpperCase()
          : isCountdown
            ? t("COUNTDOWN RUNNING")
            : t("TIMER RUNNING");

      const displayTime =
        isPomodoro || isCountdown
          ? formatCountdownSeconds(activeSnapshot.remainingSeconds)
          : formatDurationSeconds(activeSnapshot.elapsedSeconds);

      return (
        <Card
          style={[
            styles.timerCard,
            {
              backgroundColor: paused ? colors.warningSoft : colors.brandSoft,
              borderColor: paused ? colors.warning : colors.brand,
            },
          ]}
        >
          <View style={styles.timerRunningLabel}>
            <View
              style={[
                styles.liveDot,
                { backgroundColor: paused ? colors.warning : colors.brand },
              ]}
            />
            <Text
              style={[
                styles.timerLabel,
                { color: paused ? colors.warning : colors.brand },
              ]}
            >
              {badgeLabel}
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

          <Text
            style={[styles.elapsed, { color: colors.textPrimary }]}
            accessibilityLabel={displayTime}
          >
            {displayTime}
          </Text>

          {isPomodoro || isCountdown ? (
            <ProgressBar percent={activeSnapshot.progress * 100} height={8} />
          ) : null}

          <Text style={[styles.timerHelp, { color: colors.textSecondary }]}>
            {paused
              ? t("Paused time is never counted toward your goal.")
              : isPomodoro
                ? t("Break time is never recorded as productive time.")
                : t("Focused time is saved on the server and synced across devices.")}
          </Text>

          {renderGoalProgressPill(activeGoal)}

          <View style={styles.timerControlsRow}>
            {paused ? (
              <Button
                label={resumeMutation.isPending ? t("Resuming...") : t("Resume")}
                variant="secondary"
                onPress={() => resumeMutation.mutate(activeEntry.id)}
                loading={resumeMutation.isPending}
                disabled={isBusy}
                style={styles.controlFlex}
                icon={
                  <Ionicons name="play" size={16} color={colors.textPrimary} />
                }
              />
            ) : (
              <Button
                label={pauseMutation.isPending ? t("Pausing...") : t("Pause")}
                variant="secondary"
                onPress={() => pauseMutation.mutate(activeEntry.id)}
                loading={pauseMutation.isPending}
                disabled={isBusy}
                style={styles.controlFlex}
                icon={
                  <Ionicons name="pause" size={16} color={colors.textPrimary} />
                }
              />
            )}

            <Button
              label={stopMutation.isPending ? t("Saving...") : t("Stop & save")}
              onPress={() => stopMutation.mutate({ entry: activeEntry })}
              loading={stopMutation.isPending}
              disabled={isBusy}
              style={styles.controlFlex}
              icon={<Ionicons name="stop" size={16} color={colors.onBrand} />}
            />
          </View>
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
            {formatCountdownSeconds(breakRemainingSeconds)}
          </Text>
          <ProgressBar
            percent={
              ((POMODORO_BREAK_SECONDS - breakRemainingSeconds) /
                POMODORO_BREAK_SECONDS) *
              100
            }
            height={7}
          />
          <Text style={[styles.timerHelp, { color: colors.textSecondary }]}>
            {t("Break time is never recorded as productive time.")}
          </Text>
          <Button
            label={t("Skip break")}
            variant="secondary"
            onPress={() => {
              setBreakEndsAt(null);
              setCompletedBanner(false);
            }}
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
            "Only one timer can run at a time. Pause, resume, and stop stay synced with the server.",
          )}
        </Text>

        <View
          style={[
            styles.modeSegmented,
            { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
          ]}
        >
          {(
            [
              { value: "pomodoro", label: "Pomodoro" },
              { value: "countdown", label: "Countdown" },
              { value: "elapsed", label: "Elapsed" },
            ] as const
          ).map((item) => {
            const selected = timerMode === item.value;
            return (
              <Pressable
                key={item.value}
                onPress={() => {
                  setTimerMode(item.value);
                  setCompletedBanner(false);
                  setTimerError(null);
                  clientSessionRef.current = null;
                }}
                disabled={startTimerMutation.isPending}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.modeOption,
                  selected && { backgroundColor: colors.surface },
                ]}
              >
                <Text
                  style={[
                    styles.modeOptionText,
                    { color: selected ? colors.brand : colors.textSecondary },
                  ]}
                >
                  {t(item.label)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {timerMode === "pomodoro" ? (
          <Text style={[styles.timerHelp, { color: colors.textSecondary }]}>
            {t(
              "25-minute focus session followed by a 5-minute break. Breaks are never counted.",
            )}
          </Text>
        ) : timerMode === "countdown" ? (
          <View style={styles.countdownConfig}>
            <View style={styles.presetRow}>
              {COUNTDOWN_PRESETS.map((preset) => {
                const active = countdownMinutesText === String(preset);
                return (
                  <Pressable
                    key={preset}
                    onPress={() => setCountdownMinutesText(String(preset))}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active
                          ? colors.brandSoft
                          : colors.surfaceMuted,
                        borderColor: active ? colors.brand : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetText,
                        { color: active ? colors.brand : colors.textSecondary },
                      ]}
                    >
                      {preset}m
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextField
              label={t("Duration (minutes)")}
              value={countdownMinutesText}
              onChangeText={setCountdownMinutesText}
              keyboardType="number-pad"
              placeholder="25"
              editable={!startTimerMutation.isPending}
            />
          </View>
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

        {renderGoalProgressPill(selectedTimerGoal)}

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
              : timerMode === "pomodoro"
                ? t("Start focus (25m)")
                : timerMode === "countdown"
                  ? t("Start countdown")
                  : t("Start timer")
          }
          onPress={handleStartTimer}
          loading={startTimerMutation.isPending}
          disabled={startTimerMutation.isPending}
          icon={<Ionicons name="play" size={16} color={colors.onBrand} />}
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
        <Hourglass
          state={hourglassState}
          progress={hourglassProgress}
          remainingRatio={hourglassRemainingRatio}
          remainingSeconds={hourglassRemainingSeconds}
          totalSeconds={hourglassTotalSeconds}
          mode={hourglassMode}
          sessionKind={hourglassSessionKind}
        />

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
              {t("No goals yet. Create a goal first to track time toward it.")}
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
              {activeEntry
                ? activePaused
                  ? t("Includes paused timer")
                  : t("Includes running timer")
                : t("Logged time")}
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
                const isActive = entry.endAt === null;
                const snap = isActive
                  ? computeActiveTimerSnapshot(entry, nowMs)
                  : null;
                const isPaused = Boolean(snap?.isPaused);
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
                        {isActive ? (
                          <SimplePill
                            label={isPaused ? "Paused" : "Running"}
                            tone={isPaused ? "warning" : "brand"}
                          />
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
                            color: isActive
                              ? isPaused
                                ? colors.warning
                                : colors.brand
                              : colors.textPrimary,
                          },
                        ]}
                      >
                        {isActive && snap
                          ? formatDurationSeconds(snap.elapsedSeconds)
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
                      {!isActive ? (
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
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={dailyQuery.isFetching && !dailyQuery.isPending}
            onRefresh={() => void dailyQuery.refetch()}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        }
      >
        <Card style={styles.dateCard}>
          <View style={styles.dateNavRow}>
            <IconButton
              icon={isRTL ? "chevron-forward" : "chevron-back"}
              accessibilityLabel={t("Previous day")}
              onPress={() =>
                setDailyDate((current) => shiftDateOnly(current, -1))
              }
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
              onPress={() =>
                setDailyDate((current) => shiftDateOnly(current, 1))
              }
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
              {t("Focused time only")}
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
              {activity.entries.map((entry, index) => {
                const paused = entry.isPaused || isTimeEntryPaused(entry);
                const statusText = entry.isRunning
                  ? paused
                    ? t("Paused")
                    : t("Running")
                  : formatMinutes(entry.minutes);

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
                        {entry.isRunning ? (
                          <SimplePill
                            label={paused ? "Paused" : "Running"}
                            tone={paused ? "warning" : "brand"}
                          />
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
                        {entry.source === "POMODORO"
                          ? t("Pomodoro")
                          : entry.source === "TIMER"
                            ? t("Timer")
                            : t("Manual")}{" "}
                        · {statusText}
                        {entry.isRunning &&
                        typeof entry.elapsedSeconds === "number"
                          ? ` (${formatDurationSeconds(entry.elapsedSeconds)})`
                          : ""}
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
                );
              })}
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
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={entriesQuery.isFetching && !entriesQuery.isPending}
            onRefresh={() => void invalidateTimeRelated(queryClient)}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        }
      >
        {renderTrackTab()}
      </ScrollView>
    );
  };

  return (
    <ScreenContainer>
      <ScreenHeader
        title={t("Time Tracking")}
        subtitle={t("Live timers, Pomodoro and manual entries")}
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
                  ? t("Update the duration, date, goal, or note for this entry.")
                  : t("Log completed focused time directly to a goal.")}
              </Text>

              <View style={styles.field}>
                <Text
                  style={[styles.fieldLabel, { color: colors.textSecondary }]}
                >
                  {t("Goal (required)")}
                </Text>
                <Button
                  label={
                    selectedFormGoal ? selectedFormGoal.title : t("Select goal")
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

              <View style={styles.durationRow}>
                <View style={styles.durationField}>
                  <TextField
                    label={t("Hours")}
                    value={formHours}
                    onChangeText={setFormHours}
                    keyboardType="number-pad"
                    error={formErrors.hours}
                    editable={!saveMutation.isPending}
                  />
                </View>
                <View style={styles.durationField}>
                  <TextField
                    label={t("Minutes")}
                    value={formMinutes}
                    onChangeText={setFormMinutes}
                    keyboardType="number-pad"
                    error={formErrors.minutes}
                    editable={!saveMutation.isPending}
                  />
                </View>
              </View>

              <TextField
                label={t("Date")}
                value={formDate}
                onChangeText={setFormDate}
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
                error={formErrors.date}
                editable={!saveMutation.isPending}
              />

              <TextField
                label={t("Note")}
                value={formNote}
                onChangeText={setFormNote}
                placeholder={t("Optional note")}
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
                  onPress={() => {
                    setFormOpen(false);
                    setEditingEntry(null);
                  }}
                  disabled={saveMutation.isPending}
                  style={styles.modalAction}
                />
                <Button
                  label={saveMutation.isPending ? t("Saving...") : t("Save")}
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
    gap: 14,
  },
  tabRow: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  tabOption: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: "center",
  },
  tabText: {
    fontSize: 13,
    fontWeight: "700",
  },
  timerCard: {
    gap: 12,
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
  timerRunningLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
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
    fontSize: 42,
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: 1,
    paddingVertical: 6,
  },
  timerHelp: {
    fontSize: 12,
    lineHeight: 18,
  },
  goalProgressBox: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 6,
  },
  goalProgressRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  goalProgressTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  goalProgressValue: {
    fontSize: 12,
    fontWeight: "700",
  },
  goalProgressMeta: {
    fontSize: 11,
  },
  timerControlsRow: {
    flexDirection: "row",
    gap: 10,
  },
  controlFlex: {
    flex: 1,
  },
  modeSegmented: {
    flexDirection: "row",
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  modeOption: {
    flex: 1,
    borderRadius: 9,
    paddingVertical: 7,
    alignItems: "center",
  },
  modeOptionText: {
    fontSize: 12,
    fontWeight: "700",
  },
  countdownConfig: {
    gap: 10,
  },
  presetRow: {
    flexDirection: "row",
    gap: 8,
  },
  presetChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 6,
    alignItems: "center",
  },
  presetText: {
    fontSize: 12,
    fontWeight: "700",
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
  },
  inlineError: {
    fontSize: 12,
    fontWeight: "500",
  },
  summaryRow: {
    flexDirection: "row",
    gap: 10,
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
    fontSize: 20,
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
    paddingVertical: 24,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
  },
  emptyText: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
  },
  entriesCard: {
    padding: 0,
    overflow: "hidden",
  },
  entryRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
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
    flexWrap: "wrap",
  },
  entryTitle: {
    fontSize: 14,
    fontWeight: "700",
    flexShrink: 1,
  },
  entryMeta: {
    fontSize: 12,
  },
  entryDuration: {
    fontSize: 14,
    fontWeight: "700",
    marginTop: 2,
  },
  entryNote: {
    fontSize: 12,
    fontStyle: "italic",
    marginTop: 2,
  },
  entryActions: {
    flexDirection: "row",
    gap: 4,
  },
  entryAction: {
    padding: 6,
  },
  dateCard: {
    gap: 10,
  },
  dateNavRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dateCenter: {
    alignItems: "center",
  },
  dateLabel: {
    fontSize: 15,
    fontWeight: "700",
  },
  dateRaw: {
    fontSize: 12,
  },
  goalBreakdownCard: {
    gap: 12,
  },
  goalBreakdownRow: {
    gap: 6,
    paddingTop: 8,
  },
  goalBreakdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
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
    fontSize: 11,
  },
  emptyInlineText: {
    fontSize: 13,
    textAlign: "center",
    paddingVertical: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  modalCard: {
    borderWidth: 1,
    borderRadius: 16,
    maxHeight: "88%",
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
    marginTop: -6,
  },
  durationRow: {
    flexDirection: "row",
    gap: 12,
  },
  durationField: {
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
