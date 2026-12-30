import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Clock3,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Square,
  Timer,
  Trash2,
} from "lucide-react";

import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { TimeEntrySourceBadge } from "../../components/ui/EntityBadges";
import { Input, Select } from "../../components/ui/Form";
import { IconButton } from "../../components/ui/IconButton";
import { PageHeader } from "../../components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import { TIME_ENTRY_SOURCE_OPTIONS } from "../../lib/constants";
import {
  formatDateTime,
  formatMinutes,
  formatTimeRange,
  toLocalDateInput,
  todayDateOnly,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { invalidateTimeEntryRelated } from "../../services/api/invalidation";
import { queryKeys } from "../../services/api/queryKeys";
import { getGoals } from "../../services/api/goals";
import { getTasks } from "../../services/api/tasks";
import {
  createTimeEntry,
  deleteTimeEntry,
  getDailyActivity,
  getTimeEntries,
  updateTimeEntry,
} from "../../services/api/timeEntries";
import type {
  Goal,
  Task,
  TimeEntry,
  TimeEntrySource,
} from "../../types/api";
import {
  HourglassSlot,
  type HourglassTimerMode,
  type HourglassTimerState,
} from "./HourglassSlot";
import {
  TimeEntryFormDialog,
  type GoalOption,
  type TaskOption,
} from "./TimeEntryFormDialog";

const POMODORO_FOCUS_SECONDS = 25 * 60;
const POMODORO_BREAK_SECONDS = 5 * 60;
const DEFAULT_COUNTDOWN_MINUTES = 25;

interface PersistedTimerControl {
  mode: HourglassTimerMode;
  totalSeconds: number;
  paused: boolean;
  accumulatedSeconds: number;
  segmentStartedAt: number;
}

function controlStorageKey(entryId: string): string {
  return `planner_timer_ctrl:${entryId}`;
}

function readPersistedControl(entryId: string): PersistedTimerControl | null {
  try {
    const raw = window.localStorage.getItem(controlStorageKey(entryId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedTimerControl>;
    if (
      (parsed.mode === "countdown" ||
        parsed.mode === "pomodoro" ||
        parsed.mode === "elapsed") &&
      typeof parsed.totalSeconds === "number" &&
      typeof parsed.paused === "boolean" &&
      typeof parsed.accumulatedSeconds === "number" &&
      typeof parsed.segmentStartedAt === "number"
    ) {
      return parsed as PersistedTimerControl;
    }
    return null;
  } catch {
    return null;
  }
}

function writePersistedControl(entryId: string, control: PersistedTimerControl) {
  try {
    window.localStorage.setItem(
      controlStorageKey(entryId),
      JSON.stringify(control),
    );
  } catch {
    // Ignore storage quota / privacy errors.
  }
}

function clearPersistedControl(entryId: string) {
  try {
    window.localStorage.removeItem(controlStorageKey(entryId));
  } catch {
    // Ignore storage errors.
  }
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatFullElapsed(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function createSessionId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${random}`;
}

function flattenTaskOptions(tasks: Task[]): TaskOption[] {
  const options: TaskOption[] = [];
  for (const task of tasks) {
    options.push({
      id: task.id,
      title: task.title,
      goalId: task.goalId ?? task.goal?.id ?? null,
    });
    for (const subtask of task.subtasks ?? []) {
      options.push({
        id: subtask.id,
        title: `↳ ${subtask.title}`,
        goalId:
          subtask.goalId ??
          subtask.goal?.id ??
          task.goalId ??
          task.goal?.id ??
          null,
      });
    }
  }
  return options;
}

export default function TimeTrackingPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();

  const entriesQuery = useQuery({
    queryKey: queryKeys.timeEntries,
    queryFn: () => getTimeEntries(),
  });
  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks,
    queryFn: () => getTasks(),
  });
  const goalsQuery = useQuery({
    queryKey: queryKeys.goals,
    queryFn: getGoals,
  });

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [timerMode, setTimerMode] = useState<HourglassTimerMode>("pomodoro");
  const [countdownMinutes, setCountdownMinutes] = useState(
    String(DEFAULT_COUNTDOWN_MINUTES),
  );
  const [controlOverride, setControlOverride] = useState<{
    entryId: string;
    value: PersistedTimerControl;
  } | null>(null);
  const [completedBanner, setCompletedBanner] = useState(false);

  // Local-only break state (never saved to the API).
  const [breakState, setBreakState] = useState<{
    paused: boolean;
    remainingSeconds: number;
    segmentStartedAt: number;
  } | null>(null);

  const sessionIdRef = useRef<string | null>(null);
  const autoCompletedEntryRef = useRef<string | null>(null);

  const [startGoalId, setStartGoalId] = useState("");
  const [startTaskId, setStartTaskId] = useState("");
  const [startError, setStartError] = useState<string | null>(null);

  const [taskFilter, setTaskFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState<TimeEntrySource | "ALL">(
    "ALL",
  );
  const [dailyDate, setDailyDate] = useState(() => todayDateOnly());
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<TimeEntry | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const entries = useMemo(() => entriesQuery.data ?? [], [entriesQuery.data]);
  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);
  const goals = useMemo<Goal[]>(() => goalsQuery.data ?? [], [goalsQuery.data]);
  const taskOptions = useMemo(() => flattenTaskOptions(tasks), [tasks]);
  const goalOptions = useMemo<GoalOption[]>(
    () => goals.map((goal) => ({ id: goal.id, title: goal.title })),
    [goals],
  );
  const timerTaskOptions = useMemo(
    () => taskOptions.filter((task) => task.goalId === startGoalId),
    [taskOptions, startGoalId],
  );

  const dailyQuery = useQuery({
    queryKey: [...queryKeys.timeEntries, "daily", dailyDate],
    queryFn: () => getDailyActivity(dailyDate),
  });

  const activeEntry = entries.find((entry) => entry.endAt === null) ?? null;
  const activeEntryId = activeEntry?.id ?? null;

  // Derive pause/mode control synchronously from the active server entry (single source of truth).
  const control = useMemo<PersistedTimerControl | null>(() => {
    if (!activeEntry) return null;
    if (controlOverride?.entryId === activeEntry.id) {
      return controlOverride.value;
    }

    const stored = readPersistedControl(activeEntry.id);
    if (stored) return stored;

    const fallbackMode: HourglassTimerMode =
      activeEntry.source === "POMODORO" ? "pomodoro" : "elapsed";
    const startMs = new Date(activeEntry.startAt).getTime();
    return {
      mode: fallbackMode,
      totalSeconds: fallbackMode === "pomodoro" ? POMODORO_FOCUS_SECONDS : 0,
      paused: false,
      accumulatedSeconds: 0,
      segmentStartedAt: Number.isFinite(startMs) ? startMs : 0,
    };
  }, [activeEntry, controlOverride]);

  // Compute live focused elapsed seconds from the single timer state.
  const activeElapsedSeconds = useMemo(() => {
    if (!activeEntry || !control) return 0;
    if (control.paused) {
      return Math.max(0, Math.floor(control.accumulatedSeconds));
    }
    const delta = Math.max(0, (nowMs - control.segmentStartedAt) / 1000);
    return Math.max(0, Math.floor(control.accumulatedSeconds + delta));
  }, [activeEntry, control, nowMs]);

  const activeTotalSeconds = control?.totalSeconds ?? 0;
  const activeMode: HourglassTimerMode = control?.mode ?? timerMode;
  const activeIsPaused = Boolean(control?.paused);
  const activeIsPomodoro =
    activeEntry?.source === "POMODORO" || activeMode === "pomodoro";

  const breakRemainingSeconds = useMemo(() => {
    if (!breakState) return 0;
    if (breakState.paused) return Math.max(0, Math.ceil(breakState.remainingSeconds));
    const delta = Math.max(0, (nowMs - breakState.segmentStartedAt) / 1000);
    return Math.max(0, Math.ceil(breakState.remainingSeconds - delta));
  }, [breakState, nowMs]);

  const breakActive = breakState !== null && breakRemainingSeconds > 0;

  // Tick once per second while either the focus timer or break countdown is actively running.
  const isTicking =
    (Boolean(activeEntryId) && !activeIsPaused) ||
    (breakState !== null && !breakState.paused && breakRemainingSeconds > 0);

  useEffect(() => {
    if (!isTicking) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (breakState && !breakState.paused) {
        const delta = Math.max(0, (now - breakState.segmentStartedAt) / 1000);
        if (breakState.remainingSeconds - delta <= 0) {
          setBreakState(null);
          notify(t("Break complete."));
        }
      }
    }, 250);
    return () => window.clearInterval(interval);
  }, [isTicking, breakState, notify, t]);

  const startMutation = useMutation({
    mutationFn: (payload: {
      source: "TIMER" | "POMODORO";
      mode: HourglassTimerMode;
      totalSeconds: number;
      clientSessionId: string;
    }) =>
      createTimeEntry({
        startAt: new Date().toISOString(),
        goalId: startGoalId,
        taskId: startTaskId || null,
        source: payload.source,
        clientSessionId: payload.clientSessionId,
      }),
    onSuccess: async (saved, variables) => {
      const startMs = new Date(saved.startAt).getTime();
      const initial: PersistedTimerControl = {
        mode: variables.mode,
        totalSeconds: variables.totalSeconds,
        paused: false,
        accumulatedSeconds: 0,
        segmentStartedAt: Number.isFinite(startMs) ? startMs : Date.now(),
      };
      writePersistedControl(saved.id, initial);
      setControlOverride({ entryId: saved.id, value: initial });
      setCompletedBanner(false);
      setBreakState(null);
      setStartError(null);
      setStartGoalId("");
      setStartTaskId("");
      setNowMs(Date.now());
      sessionIdRef.current = null;
      await invalidateTimeEntryRelated(queryClient);
      notify(
        t(
          variables.source === "POMODORO"
            ? "Pomodoro focus started."
            : "Timer started.",
        ),
      );
    },
    onError: async (error) => {
      const message = getApiErrorMessage(error);
      setStartError(message);
      notify(message, "error");
      await invalidateTimeEntryRelated(queryClient);
    },
  });

  const stopMutation = useMutation({
    mutationFn: (variables: {
      entry: TimeEntry;
      focusedSeconds: number;
      completedMode?: HourglassTimerMode;
    }) => {
      const startMs = new Date(variables.entry.startAt).getTime();
      const durationMs = Math.max(1000, Math.round(variables.focusedSeconds * 1000));
      const endAt = new Date(startMs + durationMs).toISOString();
      return updateTimeEntry(variables.entry.id, { endAt });
    },
    onSuccess: async (_data, variables) => {
      clearPersistedControl(variables.entry.id);
      setControlOverride(null);
      if (variables.completedMode === "pomodoro") {
        setCompletedBanner(true);
        setBreakState({
          paused: false,
          remainingSeconds: POMODORO_BREAK_SECONDS,
          segmentStartedAt: Date.now(),
        });
        setNowMs(Date.now());
        notify(t("Focus complete. Take a 5 minute break."));
      } else if (variables.completedMode === "countdown") {
        setCompletedBanner(true);
        notify(t("Countdown complete and time saved."));
      } else {
        setCompletedBanner(false);
        notify(t("Timer stopped and time saved."));
      }
      await invalidateTimeEntryRelated(queryClient);
    },
    onError: async (error) => {
      notify(getApiErrorMessage(error), "error");
      await invalidateTimeEntryRelated(queryClient);
    },
  });

  const resetMutation = useMutation({
    mutationFn: (entryId: string) => deleteTimeEntry(entryId),
    onSuccess: async (_data, entryId) => {
      clearPersistedControl(entryId);
      setControlOverride(null);
      setCompletedBanner(false);
      autoCompletedEntryRef.current = null;
      await invalidateTimeEntryRelated(queryClient);
      notify(t("Timer reset."));
    },
    onError: (error) => notify(getApiErrorMessage(error), "error"),
  });

  // Auto-complete Pomodoro / Countdown sessions exactly once when remaining reaches 0.
  useEffect(() => {
    if (
      !activeEntry ||
      !control ||
      control.paused ||
      control.mode === "elapsed" ||
      control.totalSeconds <= 0
    ) {
      if (!activeEntry) autoCompletedEntryRef.current = null;
      return;
    }

    if (
      activeElapsedSeconds >= control.totalSeconds &&
      autoCompletedEntryRef.current !== activeEntry.id &&
      !stopMutation.isPending
    ) {
      autoCompletedEntryRef.current = activeEntry.id;
      stopMutation.mutate({
        entry: activeEntry,
        focusedSeconds: control.totalSeconds,
        completedMode: control.mode,
      });
    }
  }, [activeEntry, control, activeElapsedSeconds, stopMutation]);

  const deleteMutation = useMutation({
    mutationFn: (entryId: string) => deleteTimeEntry(entryId),
    onSuccess: async (_data, entryId) => {
      clearPersistedControl(entryId);
      await invalidateTimeEntryRelated(queryClient);
      notify(t("Time entry deleted."));
      setDeletingEntry(null);
      setDeleteError(null);
    },
    onError: (error) => setDeleteError(getApiErrorMessage(error)),
  });

  const handlePauseResume = () => {
    if (breakState) {
      const now = Date.now();
      if (breakState.paused) {
        setBreakState({ ...breakState, paused: false, segmentStartedAt: now });
      } else {
        const delta = Math.max(0, (now - breakState.segmentStartedAt) / 1000);
        setBreakState({
          paused: true,
          remainingSeconds: Math.max(0, breakState.remainingSeconds - delta),
          segmentStartedAt: now,
        });
      }
      setNowMs(now);
      return;
    }

    if (!activeEntry || !control) return;
    const now = Date.now();
    let next: PersistedTimerControl;
    if (control.paused) {
      next = { ...control, paused: false, segmentStartedAt: now };
    } else {
      const delta = Math.max(0, (now - control.segmentStartedAt) / 1000);
      next = {
        ...control,
        paused: true,
        accumulatedSeconds: control.accumulatedSeconds + delta,
        segmentStartedAt: now,
      };
    }
    writePersistedControl(activeEntry.id, next);
    setControlOverride({ entryId: activeEntry.id, value: next });
    setNowMs(now);
  };

  const handleReset = () => {
    if (breakState) {
      setBreakState(null);
      setCompletedBanner(false);
      return;
    }
    if (activeEntry && !resetMutation.isPending) {
      resetMutation.mutate(activeEntry.id);
    } else {
      setCompletedBanner(false);
    }
  };

  const parsedCountdownMinutes = Math.max(
    1,
    Math.min(240, Math.floor(Number(countdownMinutes) || DEFAULT_COUNTDOWN_MINUTES)),
  );

  // Derived HourglassSlot props — bound directly to the single timer state.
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

  if (activeEntry && control) {
    hourglassMode = control.mode;
    hourglassTotalSeconds = control.totalSeconds;
    hourglassState = control.paused ? "paused" : "running";
    if (control.mode === "elapsed") {
      hourglassRemainingSeconds = activeElapsedSeconds;
      hourglassProgress = 0;
    } else {
      hourglassRemainingSeconds = Math.max(
        0,
        control.totalSeconds - activeElapsedSeconds,
      );
      hourglassProgress =
        control.totalSeconds > 0
          ? Math.min(1, activeElapsedSeconds / control.totalSeconds)
          : 0;
    }
  } else if (breakActive && breakState) {
    hourglassMode = "pomodoro";
    hourglassState = breakState.paused ? "paused" : "break";
    hourglassTotalSeconds = POMODORO_BREAK_SECONDS;
    hourglassRemainingSeconds = breakRemainingSeconds;
    hourglassProgress = Math.min(
      1,
      (POMODORO_BREAK_SECONDS - breakRemainingSeconds) / POMODORO_BREAK_SECONDS,
    );
  } else if (completedBanner) {
    hourglassState = "completed";
    hourglassRemainingSeconds = 0;
    hourglassProgress = 1;
  }

  const hourglassRemainingRatio =
    hourglassMode === "elapsed" ? 1 : Math.max(0, 1 - hourglassProgress);

  const dateRangeError =
    fromDate && toDate && fromDate > toDate
      ? t("From date must be on or before To date.")
      : null;

  const filteredEntries = useMemo(() => {
    if (dateRangeError) return [];

    return entries.filter((entry) => {
      if (taskFilter !== "ALL" && entry.taskId !== taskFilter) return false;
      if (sourceFilter !== "ALL" && entry.source !== sourceFilter) return false;

      const localDate =
        entry.activityDate?.slice(0, 10) ?? toLocalDateInput(entry.startAt);
      if (fromDate && localDate < fromDate) return false;
      if (toDate && localDate > toDate) return false;

      return true;
    });
  }, [entries, taskFilter, sourceFilter, fromDate, toDate, dateRangeError]);

  const completedEntries = filteredEntries.filter(
    (entry) => entry.durationMinutes !== null,
  );
  const completedMinutes = completedEntries.reduce(
    (total, entry) => total + (entry.durationMinutes ?? 0),
    0,
  );
  const activeInFilter = Boolean(
    activeEntry && filteredEntries.some((entry) => entry.id === activeEntry.id),
  );
  const activeMinutes = Math.floor(activeElapsedSeconds / 60);
  const totalMinutes = completedMinutes + (activeInFilter ? activeMinutes : 0);

  const hasFilters =
    taskFilter !== "ALL" ||
    sourceFilter !== "ALL" ||
    fromDate !== "" ||
    toDate !== "";

  const clearFilters = () => {
    setTaskFilter("ALL");
    setSourceFilter("ALL");
    setFromDate("");
    setToDate("");
  };

  const handleStart = (event: FormEvent) => {
    event.preventDefault();
    if (activeEntry || breakActive || startMutation.isPending) return;
    if (!startGoalId) {
      setStartError(t("Goal is required."));
      return;
    }

    let totalSeconds = 0;
    if (timerMode === "pomodoro") {
      totalSeconds = POMODORO_FOCUS_SECONDS;
    } else if (timerMode === "countdown") {
      const mins = Number(countdownMinutes);
      if (!Number.isFinite(mins) || mins < 1 || mins > 240) {
        setStartError(t("Enter a countdown duration between 1 and 240 minutes."));
        return;
      }
      totalSeconds = Math.floor(mins) * 60;
    }

    setStartError(null);
    const source: "TIMER" | "POMODORO" =
      timerMode === "pomodoro" ? "POMODORO" : "TIMER";
    if (!sessionIdRef.current) {
      sessionIdRef.current = createSessionId(timerMode);
    }

    startMutation.mutate({
      source,
      mode: timerMode,
      totalSeconds,
      clientSessionId: sessionIdRef.current,
    });
  };

  const openCreateEntry = () => {
    setEditingEntry(null);
    setFormOpen(true);
  };

  const openEditEntry = (entry: TimeEntry) => {
    setEditingEntry(entry);
    setFormOpen(true);
  };

  const activeTaskTitle = activeEntry?.task?.title;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Time Tracking")}
        description={t("Start a countdown, Pomodoro (25/5), or elapsed timer, or record manual adjustments. Break sessions never count as focused work.")}
        actions={
          <Button variant="secondary" onClick={openCreateEntry}>
            <Plus size={16} />
            {t("Add manual entry")}
          </Button>
        }
      />

      {entriesQuery.isPending ? (
        <LoadingState label={t("Loading time entries...")} />
      ) : entriesQuery.isError ? (
        <ErrorState
          title={t("Unable to load time entries")}
          message={getApiErrorMessage(entriesQuery.error)}
          onRetry={() => void entriesQuery.refetch()}
          isRetrying={entriesQuery.isFetching}
        />
      ) : (
        <>
          <section
            aria-label={t("Active timer")}
            className={`rounded-xl border p-5 shadow-sm ${
              activeEntry
                ? activeIsPaused
                  ? "border-warning/40 bg-warning-soft/30"
                  : "border-brand/40 bg-brand-soft"
                : breakActive
                  ? "border-info/40 bg-info-soft"
                  : "border-border bg-surface"
            }`}
          >
            <div className="grid gap-6 lg:grid-cols-[1fr_280px] lg:items-center">
              <div className="min-w-0">
                {activeEntry ? (
                  <div className="space-y-4">
                    <div>
                      <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            activeIsPaused ? "bg-warning" : "bg-brand"
                          }`}
                        />
                        {activeIsPaused
                          ? t("Paused")
                          : activeIsPomodoro
                            ? t("Focus session")
                            : activeMode === "countdown"
                              ? t("Countdown running")
                              : t("Timer running")}
                      </p>
                      <p className="mt-2 break-words text-lg font-semibold text-text-primary">
                        {activeEntry.goal?.title ??
                          activeTaskTitle ??
                          t("Unassigned time entry")}
                      </p>
                      <p className="mt-1 text-xs text-text-secondary">
                        {t("Started")} {formatDateTime(activeEntry.startAt)}
                      </p>
                      <p className="mt-3 text-4xl font-semibold tracking-tight text-text-primary tabular-nums sm:text-5xl">
                        {activeMode === "elapsed"
                          ? formatFullElapsed(activeElapsedSeconds)
                          : formatClock(
                              Math.max(0, activeTotalSeconds - activeElapsedSeconds),
                            )}
                      </p>
                      {activeIsPomodoro ? (
                        <p className="mt-2 text-xs text-text-secondary">
                          {t("Break time is never recorded as productive time.")}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        onClick={handlePauseResume}
                        disabled={stopMutation.isPending || resetMutation.isPending}
                      >
                        {activeIsPaused ? <Play size={15} /> : <Pause size={15} />}
                        {activeIsPaused ? t("Resume") : t("Pause")}
                      </Button>
                      <Button
                        onClick={() =>
                          stopMutation.mutate({
                            entry: activeEntry,
                            focusedSeconds: Math.max(1, activeElapsedSeconds),
                          })
                        }
                        loading={stopMutation.isPending}
                        disabled={resetMutation.isPending}
                      >
                        {!stopMutation.isPending ? <Square size={15} /> : null}
                        {activeIsPomodoro ? t("Stop & save focus") : t("Stop & save")}
                      </Button>
                      <Button
                        variant="ghost"
                        onClick={handleReset}
                        loading={resetMutation.isPending}
                        disabled={stopMutation.isPending}
                      >
                        <RotateCcw size={15} />
                        {t("Reset")}
                      </Button>
                    </div>
                  </div>
                ) : breakActive && breakState ? (
                  <div className="space-y-4">
                    <div>
                      <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-info">
                        <span className="h-2.5 w-2.5 rounded-full bg-info" />
                        {breakState.paused ? t("Break paused") : t("Break")}
                      </p>
                      <p className="mt-3 text-4xl font-semibold tracking-tight text-text-primary tabular-nums sm:text-5xl">
                        {formatClock(breakRemainingSeconds)}
                      </p>
                      <p className="mt-2 text-xs text-text-secondary">
                        {t("Break time is never recorded as productive time.")}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" onClick={handlePauseResume}>
                        {breakState.paused ? <Play size={15} /> : <Pause size={15} />}
                        {breakState.paused ? t("Resume") : t("Pause")}
                      </Button>
                      <Button variant="secondary" onClick={handleReset}>
                        {t("Skip break")}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div>
                      <p className="inline-flex items-center gap-2 text-base font-semibold text-text-primary">
                        <Timer size={18} className="text-brand" />
                        {t("Start a timer")}
                      </p>
                      <p className="mt-1 text-sm text-text-secondary">
                        {t("Only one timer can run at a time. Pause freezes progress, resume continues, and reset restores the starting state.")}
                      </p>

                      <div
                        className="mt-3 inline-flex flex-wrap rounded-lg border border-border bg-surface-muted p-1"
                        role="group"
                        aria-label={t("Timer mode")}
                      >
                        {(
                          [
                            { id: "pomodoro", label: "Pomodoro 25/5" },
                            { id: "countdown", label: "Countdown" },
                            { id: "elapsed", label: "Elapsed timer" },
                          ] as const
                        ).map((option) => {
                          const selected = timerMode === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              aria-pressed={selected}
                              disabled={startMutation.isPending}
                              onClick={() => {
                                setTimerMode(option.id);
                                setCompletedBanner(false);
                                setStartError(null);
                              }}
                              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                                selected
                                  ? "bg-brand-soft text-brand"
                                  : "text-text-secondary hover:text-text-primary"
                              }`}
                            >
                              {t(option.label)}
                            </button>
                          );
                        })}
                      </div>

                      {timerMode === "countdown" ? (
                        <div className="mt-3 flex items-center gap-2">
                          <label
                            htmlFor="countdown-minutes"
                            className="text-xs font-medium text-text-secondary"
                          >
                            {t("Duration (minutes)")}
                          </label>
                          <Input
                            id="countdown-minutes"
                            type="number"
                            min={1}
                            max={240}
                            step={1}
                            value={countdownMinutes}
                            onChange={(event) =>
                              setCountdownMinutes(event.target.value)
                            }
                            className="w-24"
                          />
                        </div>
                      ) : timerMode === "pomodoro" ? (
                        <p className="mt-2 max-w-md text-xs text-text-secondary">
                          {t("25 min focus followed by a 5 min local-only break. Focus sessions are saved once; breaks are never counted.")}
                        </p>
                      ) : null}
                    </div>

                    <form
                      onSubmit={handleStart}
                      className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end"
                    >
                      <div className="min-w-0 sm:w-56">
                        <label
                          htmlFor="timer-goal"
                          className="mb-1.5 block text-xs font-medium text-text-secondary"
                        >
                          {t("Goal (required)")}
                        </label>
                        <Select
                          id="timer-goal"
                          value={startGoalId}
                          onChange={(event) => {
                            setStartGoalId(event.target.value);
                            setStartTaskId("");
                          }}
                          disabled={startMutation.isPending}
                        >
                          <option value="">{t("Select goal")}</option>
                          {goalOptions.map((goal) => (
                            <option key={goal.id} value={goal.id}>
                              {goal.title}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="min-w-0 sm:w-56">
                        <label
                          htmlFor="timer-task"
                          className="mb-1.5 block text-xs font-medium text-text-secondary"
                        >
                          {t("Task (optional)")}
                        </label>
                        <Select
                          id="timer-task"
                          value={startTaskId}
                          onChange={(event) =>
                            setStartTaskId(event.target.value)
                          }
                          disabled={startMutation.isPending || !startGoalId}
                        >
                          <option value="">{t("No task")}</option>
                          {timerTaskOptions.map((task) => (
                            <option key={task.id} value={task.id}>
                              {task.title}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <Button
                        type="submit"
                        loading={startMutation.isPending}
                        disabled={Boolean(activeEntry) || breakActive}
                      >
                        {!startMutation.isPending ? <Play size={15} /> : null}
                        {timerMode === "pomodoro"
                          ? t("Start focus")
                          : t("Start timer")}
                      </Button>
                    </form>
                  </div>
                )}

                {startError && !activeEntry ? (
                  <p
                    role="alert"
                    className="mt-4 rounded-lg border border-crimson/30 bg-crimson-soft px-3 py-2 text-sm font-medium text-crimson"
                  >
                    {startError}
                  </p>
                ) : null}
              </div>

              <HourglassSlot
                state={hourglassState}
                progress={hourglassProgress}
                remainingRatio={hourglassRemainingRatio}
                remainingSeconds={hourglassRemainingSeconds}
                totalSeconds={hourglassTotalSeconds}
                mode={hourglassMode}
              />
            </div>
          </section>

          <section
            aria-label={t("Time totals")}
            className="grid gap-4 sm:grid-cols-3"
          >
            <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-medium text-text-muted">
                {t("Completed in view")}
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-text-primary">
                {formatMinutes(completedMinutes)}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {completedEntries.length}{" "}
                {t(completedEntries.length === 1 ? "completed entry" : "completed entries")}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-medium text-text-muted">
                {t("Active timer")}
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-brand">
                {activeEntry
                  ? formatFullElapsed(activeElapsedSeconds)
                  : "00:00:00"}
              </p>
              <p className="mt-1 truncate text-xs text-text-muted">
                {activeEntry
                  ? activeTaskTitle ?? t("Unassigned task")
                  : t("No timer running")}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-medium text-text-muted">
                {t("Total tracked in view")}
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-text-primary">
                {formatMinutes(totalMinutes)}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {t("Active time included when it matches the filters")}
              </p>
            </div>
          </section>

          <section
            aria-label={t("History filters")}
            className="grid gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
          >
            <Select
              aria-label={t("Filter history by task")}
              value={taskFilter}
              onChange={(event) => setTaskFilter(event.target.value)}
            >
              <option value="ALL">{t("All tasks")}</option>
              {taskOptions.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </Select>

            <Select
              aria-label={t("Filter history by source")}
              value={sourceFilter}
              onChange={(event) =>
                setSourceFilter(event.target.value as TimeEntrySource | "ALL")
              }
            >
              <option value="ALL">{t("All sources")}</option>
              {TIME_ENTRY_SOURCE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.label)}
                </option>
              ))}
            </Select>

            <div>
              <label
                htmlFor="time-from-date"
                className="mb-1 block text-xs font-medium text-text-secondary"
              >
                {t("From date")}
              </label>
              <Input
                id="time-from-date"
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </div>

            <div>
              <label
                htmlFor="time-to-date"
                className="mb-1 block text-xs font-medium text-text-secondary"
              >
                {t("To date")}
              </label>
              <Input
                id="time-to-date"
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
              />
            </div>

            <div className="flex items-end justify-between gap-2">
              <p className="pb-2 text-xs text-text-muted tabular-nums">
                {filteredEntries.length} {t("of")} {entries.length} {t("entries")}
              </p>
              {hasFilters ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="mb-1"
                >
                  {t("Clear filters")}
                </Button>
              ) : null}
            </div>

            {dateRangeError ? (
              <p
                role="alert"
                className="text-sm font-medium text-crimson sm:col-span-2 lg:col-span-5"
              >
                {dateRangeError}
              </p>
            ) : null}
          </section>

          {tasksQuery.isError ? (
            <p className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
              {t("Tasks could not be loaded. You can still start an unassigned timer or add entries without a task.")}
            </p>
          ) : null}

          <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-text-primary">
                  {t("Daily activity")}
                </h3>
                <p className="mt-1 text-sm text-text-secondary">
                  {t("Review the actual time recorded for a selected day.")}
                </p>
              </div>
              <Input
                aria-label={t("Activity date")}
                type="date"
                value={dailyDate}
                onChange={(event) => setDailyDate(event.target.value)}
              />
            </div>

            {dailyQuery.isPending ? (
              <LoadingState label={t("Loading daily activity...")} />
            ) : dailyQuery.isError ? (
              <ErrorState
                title={t("Unable to load daily activity")}
                message={getApiErrorMessage(dailyQuery.error)}
                onRetry={() => void dailyQuery.refetch()}
                isRetrying={dailyQuery.isFetching}
              />
            ) : (
              <div className="mt-4 space-y-4">
                <div className="rounded-lg bg-brand-soft p-4">
                  <p className="text-xs font-medium text-text-secondary">
                    {t("Productive time")}
                  </p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums text-brand">
                    {formatMinutes(dailyQuery.data.totalMinutes)}
                  </p>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <h4 className="mb-2 text-sm font-semibold text-text-primary">
                      {t("Time per goal")}
                    </h4>
                    {dailyQuery.data.byGoal.length === 0 ? (
                      <p className="text-sm text-text-muted">
                        {t("No activity recorded for this day.")}
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {dailyQuery.data.byGoal.map((item) => (
                          <li
                            key={item.goalId ?? "unassigned"}
                            className="flex items-center justify-between gap-3 rounded-lg bg-surface-muted px-3 py-2"
                          >
                            <span className="truncate text-sm text-text-primary">
                              {item.goalTitle ?? t("No goal")}
                            </span>
                            <span className="shrink-0 text-sm font-semibold tabular-nums text-text-primary">
                              {formatMinutes(item.totalMinutes)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <h4 className="mb-2 text-sm font-semibold text-text-primary">
                      {t("Activities completed")}
                    </h4>
                    {dailyQuery.data.entries.length === 0 ? (
                      <p className="text-sm text-text-muted">
                        {t("No activity recorded for this day.")}
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {dailyQuery.data.entries.map((entry) => (
                          <li
                            key={entry.id}
                            className="rounded-lg border border-border px-3 py-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="truncate text-sm font-medium text-text-primary">
                                {entry.goal?.title ??
                                  entry.task?.title ??
                                  t("No goal")}
                              </span>
                              <div className="flex items-center gap-2">
                                <TimeEntrySourceBadge source={entry.source} />
                                <span className="shrink-0 text-sm font-semibold tabular-nums text-text-primary">
                                  {formatMinutes(entry.minutes)}
                                </span>
                              </div>
                            </div>
                            {entry.note ? (
                              <p className="mt-1 text-xs text-text-secondary">
                                {entry.note}
                              </p>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-border bg-surface shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-surface-muted p-1.5 text-text-secondary">
                  <Clock3 size={16} />
                </span>
                <h3 className="text-base font-semibold text-text-primary">
                  {t("Time history")}
                </h3>
              </div>
              <Button size="sm" variant="secondary" onClick={openCreateEntry}>
                <Plus size={14} />
                {t("Add entry")}
              </Button>
            </div>

            {entries.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Clock3}
                  title={t("No time tracked yet")}
                  description={t("Start the timer above or add a manual adjustment to begin tracking actual work.")}
                  action={
                    <Button onClick={openCreateEntry}>
                      <Plus size={16} />
                      {t("Add manual entry")}
                    </Button>
                  }
                />
              </div>
            ) : dateRangeError ? (
              <p
                role="alert"
                className="px-5 py-8 text-center text-sm font-medium text-crimson"
              >
                {t("Fix the date range above to view history.")}
              </p>
            ) : filteredEntries.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Clock3}
                  title={t("No entries match these filters")}
                  description={t("Try choosing another task, source, or clearing the date filters.")}
                  action={
                    <Button variant="secondary" onClick={clearFilters}>
                      {t("Clear filters")}
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {filteredEntries.map((entry) => {
                  const isActive = entry.endAt === null;

                  return (
                    <li
                      key={entry.id}
                      className={`flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start md:justify-between ${
                        isActive ? "bg-brand-soft/50" : ""
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="break-words text-sm font-semibold text-text-primary">
                            {entry.goal?.title ??
                              entry.task?.title ??
                              t("Unassigned entry")}
                          </p>
                          <TimeEntrySourceBadge source={entry.source} />
                          {isActive ? (
                            <Badge tone="brand">
                              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                              {t("Running")}
                            </Badge>
                          ) : null}
                        </div>
                        {entry.goal && entry.task ? (
                          <p className="mt-0.5 text-xs text-text-muted">
                            {entry.task.title}
                          </p>
                        ) : null}
                        <p className="mt-1 text-xs text-text-secondary tabular-nums">
                          {isActive
                            ? `${t("Started")} ${formatDateTime(entry.startAt)}`
                            : formatTimeRange(entry.startAt, entry.endAt!)}
                        </p>
                        {entry.note ? (
                          <p className="mt-2 whitespace-pre-line break-words text-sm text-text-secondary">
                            {entry.note}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-3 md:flex-col md:items-end">
                        <p className="text-base font-semibold tabular-nums text-text-primary">
                          {isActive
                            ? formatFullElapsed(activeElapsedSeconds)
                            : formatMinutes(entry.durationMinutes ?? 0)}
                        </p>
                        <div className="flex items-center gap-1">
                          {!isActive ? (
                            <IconButton
                              label={t("Edit time entry")}
                              size="sm"
                              onClick={() => openEditEntry(entry)}
                            >
                              <Pencil size={15} />
                            </IconButton>
                          ) : null}
                          <IconButton
                            label={t("Delete time entry")}
                            size="sm"
                            variant="dangerGhost"
                            onClick={() => {
                              setDeleteError(null);
                              setDeletingEntry(entry);
                            }}
                          >
                            <Trash2 size={15} />
                          </IconButton>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <TimeEntryFormDialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingEntry(null);
        }}
        entry={editingEntry}
        goalOptions={goalOptions}
        taskOptions={taskOptions}
      />

      <ConfirmDialog
        open={Boolean(deletingEntry)}
        onClose={() => {
          setDeletingEntry(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (deletingEntry) deleteMutation.mutate(deletingEntry.id);
        }}
        title={t("Delete time entry")}
        description={
          deletingEntry
            ? `${t("Delete this time entry")} (${formatDateTime(deletingEntry.startAt)})? ${t("Goal and daily totals will be recalculated automatically. This action cannot be undone.")}`
            : ""
        }
        confirmLabel={t("Delete entry")}
        isPending={deleteMutation.isPending}
        error={deleteError}
      />
    </div>
  );
}
