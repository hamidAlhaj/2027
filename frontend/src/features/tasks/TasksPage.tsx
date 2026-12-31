import { lazy, Suspense, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays, addMonths, endOfWeek, format, startOfWeek } from "date-fns";
import {
  CalendarDays,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Columns3,
  GripVertical,
  Plus,
  Repeat2,
  Rows3,
  Search,
} from "lucide-react";

import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { TaskPriorityBadge } from "../../components/ui/EntityBadges";
import { Input, Select } from "../../components/ui/Form";
import { PageHeader } from "../../components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import { TASK_PRIORITY_OPTIONS } from "../../lib/constants";
import { isPastDateOnly, parseDateOnly, todayDateOnly } from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { getGoals } from "../../services/api/goals";
import { invalidateTaskRelated } from "../../services/api/invalidation";
import { queryKeys } from "../../services/api/queryKeys";
import {
  deleteTask,
  getTasks,
  reorderTasks,
  updateTask,
} from "../../services/api/tasks";
import type {
  Task,
  TaskPeriod,
  TaskPriority,
  TaskStatus,
} from "../../types/api";
import { TaskCard, type TaskCardProps } from "./TaskCard";
import { TaskFormDialog } from "./TaskFormDialog";

const CalendarView = lazy(() => import("../calendar/CalendarPage"));
const RecurringTasksView = lazy(
  () => import("../recurring-tasks/RecurringTasksPage"),
);

type CompletionBucket = "ACTIVE" | "COMPLETED";
type PageView = "tasks" | "calendar" | "recurring";

const BUCKETS: CompletionBucket[] = ["ACTIVE", "COMPLETED"];

function bucketForStatus(status: TaskStatus): CompletionBucket {
  return status === "DONE" ? "COMPLETED" : "ACTIVE";
}

function sortByOrder(tasks: Task[]): Task[] {
  return [...tasks].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder ||
      b.createdAt.localeCompare(a.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

function shiftAnchorDate(
  anchorDate: string,
  period: TaskPeriod,
  direction: -1 | 1,
): string {
  const parsed = parseDateOnly(anchorDate) ?? new Date();
  if (period === "daily") {
    return format(addDays(parsed, direction), "yyyy-MM-dd");
  }
  if (period === "weekly") {
    return format(addDays(parsed, direction * 7), "yyyy-MM-dd");
  }
  return format(addMonths(parsed, direction), "yyyy-MM-dd");
}

function periodRangeLabel(anchorDate: string, period: TaskPeriod): string {
  const parsed = parseDateOnly(anchorDate) ?? new Date();
  if (period === "daily") {
    return format(parsed, "EEEE, MMM d, yyyy");
  }
  if (period === "weekly") {
    const start = startOfWeek(parsed, { weekStartsOn: 1 });
    const end = endOfWeek(parsed, { weekStartsOn: 1 });
    return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
  }
  return format(parsed, "MMMM yyyy");
}

function periodTitle(period: TaskPeriod): string {
  if (period === "daily") return "Daily Tasks";
  if (period === "weekly") return "Weekly Tasks";
  return "Monthly Tasks";
}

function periodDescription(period: TaskPeriod): string {
  if (period === "daily") {
    return "Focus on tasks due today or any selected day. Toggle completion, manage subtasks, and access recurring tasks or calendar.";
  }
  if (period === "weekly") {
    return "Plan and complete tasks across the selected week using consistent backend date filtering.";
  }
  return "Review and manage all tasks across the selected month with consistent completion tracking.";
}

function SortableTaskCard({
  task,
  variant,
  ...cardProps
}: TaskCardProps & { variant: "kanban" | "list" }) {
  const { t } = useI18n();
  const bucket = bucketForStatus(task.status);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { type: "task", bucket },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : undefined,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <TaskCard
        {...cardProps}
        task={task}
        variant={variant}
        dragHandle={
          <button
            ref={setActivatorNodeRef}
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`${t("Drag")} ${task.title}`}
            title={`${t("Drag")} ${task.title}`}
            className="inline-flex h-8 w-8 cursor-grab touch-none items-center justify-center rounded-lg text-text-muted hover:bg-surface-hover hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring active:cursor-grabbing"
          >
            <GripVertical size={16} />
          </button>
        }
      />
    </div>
  );
}

function TaskGroup({
  bucket,
  tasks,
  variant,
  cardPropsFor,
}: {
  bucket: CompletionBucket;
  tasks: Task[];
  variant: "kanban" | "list";
  cardPropsFor: (task: Task) => Omit<TaskCardProps, "task">;
}) {
  const { t } = useI18n();
  const { setNodeRef, isOver } = useDroppable({
    id: `column-${bucket}`,
    data: { type: "column", bucket },
  });

  const isCompleted = bucket === "COMPLETED";
  const label = isCompleted ? t("Completed") : t("Not completed");

  return (
    <section
      ref={setNodeRef}
      aria-label={`${label} ${t("tasks")}`}
      className={`rounded-xl border bg-surface-muted/60 p-3 transition ${
        isOver ? "border-brand ring-2 ring-brand/30" : "border-border"
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <Badge tone={isCompleted ? "success" : "neutral"}>{label}</Badge>
        <span className="text-xs font-semibold text-text-muted tabular-nums">
          {tasks.length}
        </span>
      </div>

      <SortableContext
        items={tasks.map((task) => task.id)}
        strategy={verticalListSortingStrategy}
      >
        <div
          className={
            variant === "kanban" ? "min-h-24 space-y-3" : "min-h-16 space-y-3"
          }
        >
          {tasks.length === 0 ? (
            <p className="flex min-h-24 items-center justify-center rounded-lg border border-dashed border-border bg-surface px-3 py-4 text-center text-xs text-text-muted">
              {variant === "kanban"
                ? t("No tasks here. Drop a task or toggle completion.")
                : t("No tasks in this status.")}
            </p>
          ) : (
            tasks.map((task) => (
              <SortableTaskCard
                key={task.id}
                task={task}
                variant={variant}
                {...cardPropsFor(task)}
              />
            ))
          )}
        </div>
      </SortableContext>
    </section>
  );
}

export default function TasksPage({
  period = "daily",
}: {
  period?: TaskPeriod;
}) {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const goalFilter = searchParams.get("goalId") ?? "ALL";
  const viewParam = searchParams.get("view");
  const pageView: PageView =
    viewParam === "calendar"
      ? "calendar"
      : viewParam === "recurring"
        ? "recurring"
        : "tasks";
  const setPageView = (next: PageView) => {
    const nextParams = new URLSearchParams(searchParams);
    if (next === "tasks") {
      nextParams.delete("view");
    } else {
      nextParams.set("view", next);
    }
    setSearchParams(nextParams, { replace: true });
  };
  const [anchorDate, setAnchorDate] = useState(() => todayDateOnly());
  const tzOffsetMinutes = useMemo(() => new Date().getTimezoneOffset(), []);

  const periodQueryKey = useMemo(
    () => [...queryKeys.tasks, period, anchorDate] as const,
    [period, anchorDate],
  );

  const tasksQuery = useQuery({
    queryKey: periodQueryKey,
    queryFn: () =>
      getTasks({
        period,
        date: anchorDate,
        tzOffsetMinutes,
      }),
  });
  const goalsQuery = useQuery({
    queryKey: queryKeys.goals,
    queryFn: getGoals,
  });

  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [search, setSearch] = useState("");
  const [completionFilter, setCompletionFilter] = useState<
    "ALL" | "ACTIVE" | "COMPLETED"
  >("ALL");
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | "ALL">(
    "ALL",
  );
  const [milestoneFilter, setMilestoneFilter] = useState<string>("ALL");
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [statusPendingId, setStatusPendingId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [parentTask, setParentTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteTask(id),
    onSuccess: async () => {
      await invalidateTaskRelated(queryClient);
      notify(t("Task deleted."));
      setDeletingTask(null);
      setDeleteError(null);
    },
    onError: (error) => setDeleteError(getApiErrorMessage(error)),
  });

  const subtaskToggleMutation = useMutation({
    mutationFn: (subtask: Task) =>
      updateTask(subtask.id, {
        status: subtask.status === "DONE" ? "TODO" : "DONE",
      }),
    onSuccess: async () => {
      await invalidateTaskRelated(queryClient);
    },
    onError: (error) => {
      notify(getApiErrorMessage(error), "error");
    },
  });

  const tasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);
  const goals = useMemo(() => goalsQuery.data ?? [], [goalsQuery.data]);

  const milestoneOptions = useMemo(() => {
    const byId = new Map<string, string>();
    for (const task of tasks) {
      if (
        task.milestone &&
        (!goalFilter || goalFilter === "ALL" || task.goalId === goalFilter)
      ) {
        byId.set(task.milestone.id, task.milestone.title);
      }
    }
    return [...byId.entries()].map(([id, title]) => ({ id, title }));
  }, [tasks, goalFilter]);

  const setGoalFilter = (nextGoalId: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextGoalId === "ALL") {
      next.delete("goalId");
    } else {
      next.set("goalId", nextGoalId);
    }
    setSearchParams(next, { replace: true });
    setMilestoneFilter("ALL");
  };

  const filteredTasks = useMemo(() => {
    const needle = search.trim().toLowerCase();

    return tasks.filter((task) => {
      const bucket = bucketForStatus(task.status);
      if (completionFilter !== "ALL" && bucket !== completionFilter) {
        return false;
      }
      if (priorityFilter !== "ALL" && task.priority !== priorityFilter) {
        return false;
      }
      if (goalFilter !== "ALL" && task.goalId !== goalFilter) return false;
      if (milestoneFilter !== "ALL" && task.milestoneId !== milestoneFilter) {
        return false;
      }

      if (needle) {
        const matchesSubtask = (task.subtasks ?? []).some((subtask) =>
          subtask.title.toLowerCase().includes(needle),
        );
        const matchesSelf =
          task.title.toLowerCase().includes(needle) ||
          (task.description ?? "").toLowerCase().includes(needle);
        if (!matchesSelf && !matchesSubtask) return false;
      }

      return true;
    });
  }, [
    tasks,
    search,
    completionFilter,
    priorityFilter,
    goalFilter,
    milestoneFilter,
  ]);

  const filteredByBucket = useMemo(() => {
    const map = new Map<CompletionBucket, Task[]>();
    for (const bucket of BUCKETS) {
      map.set(
        bucket,
        sortByOrder(
          filteredTasks.filter((task) => bucketForStatus(task.status) === bucket),
        ),
      );
    }
    return map;
  }, [filteredTasks]);

  const hasFilters =
    search.trim() !== "" ||
    completionFilter !== "ALL" ||
    priorityFilter !== "ALL" ||
    goalFilter !== "ALL" ||
    milestoneFilter !== "ALL";

  const clearFilters = () => {
    setSearch("");
    setCompletionFilter("ALL");
    setPriorityFilter("ALL");
    setMilestoneFilter("ALL");
    if (goalFilter !== "ALL") {
      const next = new URLSearchParams(searchParams);
      next.delete("goalId");
      setSearchParams(next, { replace: true });
    }
  };

  const openCreateTask = () => {
    setEditingTask(null);
    setParentTask(null);
    setFormOpen(true);
  };

  const openEditTask = (task: Task) => {
    setEditingTask(task);
    setParentTask(null);
    setFormOpen(true);
  };

  const openAddSubtask = (parent: Task) => {
    setEditingTask(null);
    setParentTask(parent);
    setFormOpen(true);
  };

  const openDeleteTask = (task: Task) => {
    setDeleteError(null);
    setDeletingTask(task);
  };

  const handleStatusChange = async (task: Task, nextStatus: TaskStatus) => {
    if (nextStatus === task.status) return;

    setStatusPendingId(task.id);
    try {
      await updateTask(task.id, { status: nextStatus });
      await invalidateTaskRelated(queryClient);
      notify(
        nextStatus === "DONE"
          ? t("Task marked as completed.")
          : t("Task marked as not completed."),
      );
    } catch (error) {
      notify(getApiErrorMessage(error), "error");
      await invalidateTaskRelated(queryClient);
    } finally {
      setStatusPendingId(null);
    }
  };

  const handleMoveTask = async (task: Task, direction: -1 | 1) => {
    if (reordering) return;
    const sameStatus = sortByOrder(
      tasks.filter((item) => item.status === task.status),
    );
    const index = sameStatus.findIndex((item) => item.id === task.id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= sameStatus.length) return;

    const newOrderIds = sameStatus.map((item) => item.id);
    [newOrderIds[index], newOrderIds[nextIndex]] = [
      newOrderIds[nextIndex],
      newOrderIds[index],
    ];

    setReordering(true);
    try {
      await reorderTasks(task.status, newOrderIds);
      await invalidateTaskRelated(queryClient);
    } catch (error) {
      notify(getApiErrorMessage(error), "error");
    } finally {
      setReordering(false);
    }
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over || !tasksQuery.data) return;

    const activeTask = tasksQuery.data.find(
      (task) => task.id === String(active.id),
    );
    if (!activeTask) return;

    const overId = String(over.id);
    const overData = over.data.current as
      | { type?: string; bucket?: CompletionBucket }
      | undefined;

    const sourceBucket = bucketForStatus(activeTask.status);
    let targetBucket: CompletionBucket = sourceBucket;

    if (overData?.bucket) {
      targetBucket = overData.bucket;
    } else if (overId.startsWith("column-")) {
      targetBucket = overId.replace("column-", "") as CompletionBucket;
    } else {
      const overTask = tasksQuery.data.find((task) => task.id === overId);
      if (overTask) targetBucket = bucketForStatus(overTask.status);
    }

    if (targetBucket !== sourceBucket) {
      const nextStatus: TaskStatus =
        targetBucket === "COMPLETED" ? "DONE" : "TODO";
      await handleStatusChange(activeTask, nextStatus);
    }
  };

  const cardPropsFor = (task: Task): Omit<TaskCardProps, "task"> => {
    const fullStatusList = sortByOrder(
      tasks.filter((item) => item.status === task.status),
    );
    const fullIndex = fullStatusList.findIndex((item) => item.id === task.id);

    return {
      onEdit: openEditTask,
      onDelete: openDeleteTask,
      onAddSubtask: openAddSubtask,
      onToggleSubtask: (subtask) => subtaskToggleMutation.mutate(subtask),
      subtaskPendingId: subtaskToggleMutation.isPending
        ? subtaskToggleMutation.variables?.id ?? null
        : null,
      onStatusChange: (target, status) => void handleStatusChange(target, status),
      statusPending: statusPendingId === task.id,
      onMoveUp: () => void handleMoveTask(task, -1),
      onMoveDown: () => void handleMoveTask(task, 1),
      canMoveUp: !reordering && fullIndex > 0,
      canMoveDown:
        !reordering && fullIndex >= 0 && fullIndex < fullStatusList.length - 1,
    };
  };

  const isLoading = tasksQuery.isPending || goalsQuery.isPending;
  const isError = tasksQuery.isError || goalsQuery.isError;
  const loadError = tasksQuery.error ?? goalsQuery.error;
  const isFetching = tasksQuery.isFetching || goalsQuery.isFetching;

  const activeDragTask = activeDragId
    ? tasks.find((task) => task.id === activeDragId) ?? null
    : null;

  const deletingSubtaskCount = deletingTask
    ? deletingTask.parentId
      ? 0
      : (deletingTask.subtasks?.length ?? deletingTask._count?.subtasks ?? 0)
    : 0;

  const pageTitle =
    pageView === "calendar"
      ? "Calendar"
      : pageView === "recurring"
        ? "Recurring Tasks"
        : periodTitle(period);
  const pageDescription =
    pageView === "calendar"
      ? "Plan time blocks, track task and milestone due dates, and reschedule by dragging. All changes persist to the API."
      : pageView === "recurring"
        ? "Create repeating task templates, pause or resume them, and generate independent task occurrences for any date range. Re-running generation never duplicates existing dates."
        : periodDescription(period);

  const viewButtonClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
      active
        ? "bg-brand text-on-brand"
        : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
    }`;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t(pageTitle)}
        description={t(pageDescription)}
        actions={
          <>
            <div
              role="group"
              aria-label={t("Task view")}
              className="inline-flex flex-wrap rounded-lg border border-border-strong bg-surface p-0.5 shadow-sm"
            >
              <button
                type="button"
                onClick={() => {
                  setPageView("tasks");
                  setViewMode("kanban");
                }}
                aria-pressed={pageView === "tasks" && viewMode === "kanban"}
                className={viewButtonClass(
                  pageView === "tasks" && viewMode === "kanban",
                )}
              >
                <Columns3 size={15} />
                {t("Board")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setPageView("tasks");
                  setViewMode("list");
                }}
                aria-pressed={pageView === "tasks" && viewMode === "list"}
                className={viewButtonClass(
                  pageView === "tasks" && viewMode === "list",
                )}
              >
                <Rows3 size={15} />
                {t("List")}
              </button>
              <button
                type="button"
                onClick={() => setPageView("calendar")}
                aria-pressed={pageView === "calendar"}
                className={viewButtonClass(pageView === "calendar")}
              >
                <CalendarDays size={15} />
                {t("Calendar")}
              </button>
              <button
                type="button"
                onClick={() => setPageView("recurring")}
                aria-pressed={pageView === "recurring"}
                className={viewButtonClass(pageView === "recurring")}
              >
                <Repeat2 size={15} />
                {t("Recurring Tasks")}
              </button>
            </div>
            {pageView === "tasks" ? (
              <Button onClick={openCreateTask}>
                <Plus size={16} />
                {t("Add task")}
              </Button>
            ) : null}
          </>
        }
      />

      {pageView === "calendar" ? (
        <Suspense fallback={<LoadingState label={t("Loading calendar events...")} />}>
          <CalendarView embedded />
        </Suspense>
      ) : pageView === "recurring" ? (
        <Suspense fallback={<LoadingState label={t("Loading recurring templates...")} />}>
          <RecurringTasksView embedded />
        </Suspense>
      ) : (
      <>
      <section
        aria-label={t("Period navigation")}
        className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            aria-label={t("Previous period")}
            onClick={() => setAnchorDate(shiftAnchorDate(anchorDate, period, -1))}
          >
            <ChevronLeft size={16} className="rtl:rotate-180" />
          </Button>
          <p className="min-w-44 text-center text-sm font-semibold text-text-primary">
            {periodRangeLabel(anchorDate, period)}
          </p>
          <Button
            variant="secondary"
            size="sm"
            aria-label={t("Next period")}
            onClick={() => setAnchorDate(shiftAnchorDate(anchorDate, period, 1))}
          >
            <ChevronRight size={16} className="rtl:rotate-180" />
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Input
            type="date"
            aria-label={t("Select date")}
            value={anchorDate}
            onChange={(event) => {
              if (event.target.value) setAnchorDate(event.target.value);
            }}
            className="w-auto"
          />
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setAnchorDate(todayDateOnly())}
          >
            {t("Today")}
          </Button>
        </div>
      </section>

      <section
        aria-label={t("Task filters")}
        className="grid gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
      >
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search
            size={16}
            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <Input
            aria-label={t("Search tasks and subtasks")}
            placeholder={t("Search tasks and subtasks...")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="ps-9"
          />
        </div>

        <Select
          aria-label={t("Filter by completion")}
          value={completionFilter}
          onChange={(event) =>
            setCompletionFilter(
              event.target.value as "ALL" | "ACTIVE" | "COMPLETED",
            )
          }
        >
          <option value="ALL">{t("All tasks")}</option>
          <option value="ACTIVE">{t("Not completed")}</option>
          <option value="COMPLETED">{t("Completed")}</option>
        </Select>

        <Select
          aria-label={t("Filter by priority")}
          value={priorityFilter}
          onChange={(event) =>
            setPriorityFilter(event.target.value as TaskPriority | "ALL")
          }
        >
          <option value="ALL">{t("All priorities")}</option>
          {TASK_PRIORITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.label)}
            </option>
          ))}
        </Select>

        <Select
          aria-label={t("Filter by goal")}
          value={goalFilter}
          onChange={(event) => setGoalFilter(event.target.value)}
        >
          <option value="ALL">{t("All goals")}</option>
          {goals.map((goal) => (
            <option key={goal.id} value={goal.id}>
              {goal.title}
            </option>
          ))}
        </Select>

        <Select
          aria-label={t("Filter by milestone")}
          value={milestoneFilter}
          onChange={(event) => setMilestoneFilter(event.target.value)}
        >
          <option value="ALL">{t("All milestones")}</option>
          {milestoneOptions.map((milestone) => (
            <option key={milestone.id} value={milestone.id}>
              {milestone.title}
            </option>
          ))}
        </Select>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-5">
          <p className="text-xs text-text-muted tabular-nums">
            {t("Showing")} {filteredTasks.length} {t("of")} {tasks.length}{" "}
            {t("top-level tasks")}
          </p>
          {hasFilters ? (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              {t("Clear filters")}
            </Button>
          ) : null}
        </div>
      </section>

      {isLoading ? (
        <LoadingState label={t("Loading tasks...")} />
      ) : isError ? (
        <ErrorState
          title={t("Unable to load tasks")}
          message={getApiErrorMessage(loadError)}
          onRetry={() => {
            void tasksQuery.refetch();
            void goalsQuery.refetch();
          }}
          isRetrying={isFetching}
        />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title={t("No tasks scheduled for this period")}
          description={t("Create a task for this date range or manage recurring templates to generate occurrences.")}
          action={
            <Button onClick={openCreateTask}>
              <Plus size={16} />
              {t("Add task")}
            </Button>
          }
        />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={Search}
          title={t("No tasks match your filters")}
          description={t("Try adjusting the search, status, priority, goal or milestone filters.")}
          action={
            <Button variant="secondary" onClick={clearFilters}>
              {t("Clear filters")}
            </Button>
          }
        />
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={(event) => void handleDragEnd(event)}
          onDragCancel={() => setActiveDragId(null)}
        >
          <div
            className={
              viewMode === "kanban" ? "grid gap-4 md:grid-cols-2" : "space-y-5"
            }
          >
            {BUCKETS.map((bucket) => (
              <TaskGroup
                key={bucket}
                bucket={bucket}
                tasks={filteredByBucket.get(bucket) ?? []}
                variant={viewMode}
                cardPropsFor={cardPropsFor}
              />
            ))}
          </div>

          <DragOverlay>
            {activeDragTask ? (
              <div className="w-72 rounded-xl border border-brand bg-surface p-4 shadow-xl">
                <TaskPriorityBadge priority={activeDragTask.priority} />
                <p className="mt-2 break-words text-sm font-semibold text-text-primary">
                  {activeDragTask.title}
                </p>
                <p className="mt-1 text-xs text-text-secondary">
                  {activeDragTask.status === "DONE"
                    ? t("Completed")
                    : t("Not completed")}
                  {isPastDateOnly(activeDragTask.dueDate)
                    ? ` · ${t("Past due")}`
                    : ""}
                </p>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}
      </>
      )}

      <TaskFormDialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
          setParentTask(null);
        }}
        task={editingTask}
        parentTask={parentTask}
        goals={goals}
        allTasks={tasks}
        defaultGoalId={goalFilter !== "ALL" ? goalFilter : null}
        defaultDueDate={anchorDate}
      />

      <ConfirmDialog
        open={Boolean(deletingTask)}
        onClose={() => {
          setDeletingTask(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (deletingTask) deleteMutation.mutate(deletingTask.id);
        }}
        title={t(deletingTask?.parentId ? "Delete subtask" : "Delete task")}
        description={
          deletingTask
            ? deletingSubtaskCount > 0
              ? `${t("Delete")} "${deletingTask.title}"? ${t("This will also delete its")} ${deletingSubtaskCount} ${t("subtasks")} (${t("cascade delete")}). ${t("This action cannot be undone.")}`
              : `${t("Delete")} "${deletingTask.title}"? ${t("This action cannot be undone.")}`
            : ""
        }
        confirmLabel={t(deletingTask?.parentId ? "Delete subtask" : "Delete task")}
        isPending={deleteMutation.isPending}
        error={deleteError}
      >
        {deletingTask && deletingSubtaskCount > 0 ? (
          <ul className="list-disc space-y-1 ps-5 text-xs text-text-secondary">
            {(deletingTask.subtasks ?? []).map((subtask) => (
              <li key={subtask.id}>{subtask.title}</li>
            ))}
          </ul>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
