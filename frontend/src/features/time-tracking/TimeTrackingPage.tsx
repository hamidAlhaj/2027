import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Clock3,
  Pencil,
  Play,
  Plus,
  Square,
  Timer,
  Trash2,
} from "lucide-react";

import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { Input, Select } from "../../components/ui/Form";
import { IconButton } from "../../components/ui/IconButton";
import { PageHeader } from "../../components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import {
  elapsedSeconds,
  formatDateTime,
  formatElapsed,
  formatMinutes,
  formatTimeRange,
  toLocalDateInput,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { invalidateTimeEntryRelated } from "../../services/api/invalidation";
import { queryKeys } from "../../services/api/queryKeys";
import { getTasks } from "../../services/api/tasks";
import {
  createTimeEntry,
  deleteTimeEntry,
  getTimeEntries,
  updateTimeEntry,
} from "../../services/api/timeEntries";
import type { Task, TimeEntry } from "../../types/api";
import {
  TimeEntryFormDialog,
  type TaskOption,
} from "./TimeEntryFormDialog";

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

export default function TimeTrackingPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const entriesQuery = useQuery({
    queryKey: queryKeys.timeEntries,
    queryFn: () => getTimeEntries(),
  });
  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks,
    queryFn: getTasks,
  });

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [startTaskId, setStartTaskId] = useState("");
  const [startError, setStartError] = useState<string | null>(null);

  const [taskFilter, setTaskFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<TimeEntry | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const entries = useMemo(
    () => entriesQuery.data ?? [],
    [entriesQuery.data],
  );
  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);
  const taskOptions = useMemo(() => flattenTaskOptions(tasks), [tasks]);

  const activeEntry = entries.find((entry) => entry.endAt === null) ?? null;
  const activeEntryId = activeEntry?.id;

  useEffect(() => {
    if (!activeEntryId) return;
    const interval = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [activeEntryId]);

  const startMutation = useMutation({
    mutationFn: () =>
      createTimeEntry({
        startAt: new Date().toISOString(),
        taskId: startTaskId || null,
      }),
    onSuccess: async () => {
      setStartError(null);
      setStartTaskId("");
      setNowMs(Date.now());
      await invalidateTimeEntryRelated(queryClient);
      notify("Timer started.");
    },
    onError: async (error) => {
      const message = getApiErrorMessage(error);
      setStartError(message);
      notify(message, "error");
      await invalidateTimeEntryRelated(queryClient);
    },
  });

  const stopMutation = useMutation({
    mutationFn: (entryId: string) =>
      updateTimeEntry(entryId, { endAt: new Date().toISOString() }),
    onSuccess: async () => {
      await invalidateTimeEntryRelated(queryClient);
      notify("Timer stopped and time saved.");
    },
    onError: async (error) => {
      notify(getApiErrorMessage(error), "error");
      await invalidateTimeEntryRelated(queryClient);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (entryId: string) => deleteTimeEntry(entryId),
    onSuccess: async () => {
      await invalidateTimeEntryRelated(queryClient);
      notify("Time entry deleted.");
      setDeletingEntry(null);
      setDeleteError(null);
    },
    onError: (error) => setDeleteError(getApiErrorMessage(error)),
  });

  const dateRangeError =
    fromDate && toDate && fromDate > toDate
      ? "From date must be on or before To date."
      : null;

  const filteredEntries = useMemo(() => {
    if (dateRangeError) return [];

    return entries.filter((entry) => {
      if (taskFilter !== "ALL" && entry.taskId !== taskFilter) return false;

      const localDate = toLocalDateInput(entry.startAt);
      if (fromDate && localDate < fromDate) return false;
      if (toDate && localDate > toDate) return false;

      return true;
    });
  }, [entries, taskFilter, fromDate, toDate, dateRangeError]);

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
  const activeElapsedSeconds = activeEntry
    ? elapsedSeconds(activeEntry.startAt, nowMs)
    : 0;
  const activeMinutes = Math.floor(activeElapsedSeconds / 60);
  const totalMinutes =
    completedMinutes + (activeInFilter ? activeMinutes : 0);

  const hasFilters =
    taskFilter !== "ALL" || fromDate !== "" || toDate !== "";

  const clearFilters = () => {
    setTaskFilter("ALL");
    setFromDate("");
    setToDate("");
  };

  const handleStart = (event: FormEvent) => {
    event.preventDefault();
    if (activeEntry || startMutation.isPending) return;
    setStartError(null);
    startMutation.mutate();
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
        title="Time Tracking"
        description="Start a live timer or record manual work. Actual tracked time feeds the dashboard and goal totals; scheduled calendar blocks are never counted here."
        actions={
          <Button variant="secondary" onClick={openCreateEntry}>
            <Plus size={16} />
            Add manual entry
          </Button>
        }
      />

      {entriesQuery.isPending ? (
        <LoadingState label="Loading time entries..." />
      ) : entriesQuery.isError ? (
        <ErrorState
          title="Unable to load time entries"
          message={getApiErrorMessage(entriesQuery.error)}
          onRetry={() => void entriesQuery.refetch()}
          isRetrying={entriesQuery.isFetching}
        />
      ) : (
        <>
          <section
            aria-label="Active timer"
            className={`rounded-xl border p-5 shadow-sm ${
              activeEntry
                ? "border-brand/40 bg-brand-soft"
                : "border-border bg-surface"
            }`}
          >
            {activeEntry ? (
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand">
                    <span className="h-2.5 w-2.5 rounded-full bg-brand" />
                    Timer running
                  </p>
                  <p className="mt-2 break-words text-lg font-semibold text-text-primary">
                    {activeTaskTitle ?? "Unassigned time entry"}
                  </p>
                  <p className="mt-1 text-xs text-text-secondary">
                    Started {formatDateTime(activeEntry.startAt)}
                  </p>
                  <p
                    className="mt-3 text-4xl font-semibold tracking-tight text-text-primary tabular-nums sm:text-5xl"
                    aria-label={`Elapsed time ${formatElapsed(
                      activeEntry.startAt,
                      nowMs,
                    )}`}
                  >
                    {formatElapsed(activeEntry.startAt, nowMs)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button
                    onClick={() => stopMutation.mutate(activeEntry.id)}
                    loading={stopMutation.isPending}
                  >
                    {!stopMutation.isPending ? <Square size={15} /> : null}
                    Stop timer
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-2 text-base font-semibold text-text-primary">
                    <Timer size={18} className="text-brand" />
                    Start a timer
                  </p>
                  <p className="mt-1 text-sm text-text-secondary">
                    Only one timer can run at a time. Elapsed time is calculated
                    from the saved start time and updates live.
                  </p>
                </div>
                <form
                  onSubmit={handleStart}
                  className="flex w-full flex-col gap-2 sm:flex-row sm:items-end lg:w-auto"
                >
                  <div className="min-w-0 sm:w-64">
                    <label
                      htmlFor="timer-task"
                      className="mb-1.5 block text-xs font-medium text-text-secondary"
                    >
                      Task (optional)
                    </label>
                    <Select
                      id="timer-task"
                      value={startTaskId}
                      onChange={(event) => setStartTaskId(event.target.value)}
                      disabled={startMutation.isPending}
                    >
                      <option value="">No task</option>
                      {taskOptions.map((task) => (
                        <option key={task.id} value={task.id}>
                          {task.title}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <Button
                    type="submit"
                    loading={startMutation.isPending}
                    disabled={Boolean(activeEntry)}
                  >
                    {!startMutation.isPending ? <Play size={15} /> : null}
                    Start timer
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
          </section>

          <section
            aria-label="Time totals"
            className="grid gap-4 sm:grid-cols-3"
          >
            <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-medium text-text-muted">
                Completed in view
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-text-primary">
                {formatMinutes(completedMinutes)}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {completedEntries.length} completed entr
                {completedEntries.length === 1 ? "y" : "ies"}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-medium text-text-muted">
                Active timer
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-brand">
                {activeEntry
                  ? formatElapsed(activeEntry.startAt, nowMs)
                  : "00:00:00"}
              </p>
              <p className="mt-1 truncate text-xs text-text-muted">
                {activeEntry
                  ? activeTaskTitle ?? "Unassigned task"
                  : "No timer running"}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
              <p className="text-xs font-medium text-text-muted">
                Total tracked in view
              </p>
              <p className="mt-1.5 text-2xl font-semibold tabular-nums text-text-primary">
                {formatMinutes(totalMinutes)}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                Active time included when it matches the filters
              </p>
            </div>
          </section>

          <section
            aria-label="History filters"
            className="grid gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4"
          >
            <Select
              aria-label="Filter history by task"
              value={taskFilter}
              onChange={(event) => setTaskFilter(event.target.value)}
            >
              <option value="ALL">All tasks</option>
              {taskOptions.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </Select>

            <div>
              <label
                htmlFor="time-from-date"
                className="mb-1 block text-xs font-medium text-text-secondary"
              >
                From date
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
                To date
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
                {filteredEntries.length} of {entries.length} entries
              </p>
              {hasFilters ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="mb-1"
                >
                  Clear filters
                </Button>
              ) : null}
            </div>

            {dateRangeError ? (
              <p
                role="alert"
                className="text-sm font-medium text-crimson sm:col-span-2 lg:col-span-4"
              >
                {dateRangeError}
              </p>
            ) : null}
          </section>

          {tasksQuery.isError ? (
            <p className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
              Tasks could not be loaded. You can still start an unassigned timer
              or add entries without a task.
            </p>
          ) : null}

          <section className="rounded-xl border border-border bg-surface shadow-sm">
            <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-surface-muted p-1.5 text-text-secondary">
                  <Clock3 size={16} />
                </span>
                <h3 className="text-base font-semibold text-text-primary">
                  Time history
                </h3>
              </div>
              <Button size="sm" variant="secondary" onClick={openCreateEntry}>
                <Plus size={14} />
                Add entry
              </Button>
            </div>

            {entries.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Clock3}
                  title="No time tracked yet"
                  description="Start the timer above or add a manual historical entry to begin tracking actual work."
                  action={
                    <Button onClick={openCreateEntry}>
                      <Plus size={16} />
                      Add manual entry
                    </Button>
                  }
                />
              </div>
            ) : dateRangeError ? (
              <p
                role="alert"
                className="px-5 py-8 text-center text-sm font-medium text-crimson"
              >
                Fix the date range above to view history.
              </p>
            ) : filteredEntries.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Clock3}
                  title="No entries match these filters"
                  description="Try choosing another task or clearing the date filters."
                  action={
                    <Button variant="secondary" onClick={clearFilters}>
                      Clear filters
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
                            {entry.task?.title ?? "Unassigned entry"}
                          </p>
                          {isActive ? (
                            <Badge tone="brand">
                              <span className="h-1.5 w-1.5 rounded-full bg-brand" />
                              Running
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-text-secondary tabular-nums">
                          {isActive
                            ? `Started ${formatDateTime(entry.startAt)}`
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
                            ? formatElapsed(entry.startAt, nowMs)
                            : formatMinutes(entry.durationMinutes ?? 0)}
                        </p>
                        <div className="flex items-center gap-1">
                          <IconButton
                            label={`Edit time entry${
                              entry.task ? ` for ${entry.task.title}` : ""
                            }`}
                            size="sm"
                            onClick={() => openEditEntry(entry)}
                          >
                            <Pencil size={15} />
                          </IconButton>
                          <IconButton
                            label={`Delete time entry${
                              entry.task ? ` for ${entry.task.title}` : ""
                            }`}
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
        title="Delete time entry"
        description={
          deletingEntry
            ? `Delete the time entry${
                deletingEntry.task ? ` for "${deletingEntry.task.title}"` : ""
              } starting ${formatDateTime(deletingEntry.startAt)}?${
                deletingEntry.endAt === null
                  ? " This is the active timer and it will be removed."
                  : ""
              } This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete entry"
        isPending={deleteMutation.isPending}
        error={deleteError}
      />
    </div>
  );
}
