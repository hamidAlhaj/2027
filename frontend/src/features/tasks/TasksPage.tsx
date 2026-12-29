import { useMemo, useState } from "react";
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
import {
  CheckSquare,
  Columns3,
  GripVertical,
  Plus,
  Rows3,
  Search,
} from "lucide-react";

import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { TaskStatusBadge, TaskPriorityBadge } from "../../components/ui/EntityBadges";
import { Input, Select } from "../../components/ui/Form";
import { PageHeader } from "../../components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import {
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_LABELS,
  TASK_STATUS_OPTIONS,
} from "../../lib/constants";
import { isPastDateOnly, parseDateOnly, todayDateOnly } from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { getGoals } from "../../services/api/goals";
import {
  invalidateTaskRelated,
} from "../../services/api/invalidation";
import { queryKeys } from "../../services/api/queryKeys";
import {
  deleteTask,
  getTasks,
  reorderTasks,
  updateTask,
} from "../../services/api/tasks";
import type {
  Task,
  TaskPriority,
  TaskStatus,
} from "../../types/api";
import { TaskCard, type TaskCardProps } from "./TaskCard";
import { TaskFormDialog } from "./TaskFormDialog";

const STATUSES: TaskStatus[] = ["TODO", "IN_PROGRESS", "DONE", "CANCELLED"];

type DueFilter = "all" | "overdue" | "today" | "week" | "hasdate" | "nodate";

function sortByOrder(tasks: Task[]): Task[] {
  return [...tasks].sort(
    (a, b) =>
      a.sortOrder - b.sortOrder ||
      b.createdAt.localeCompare(a.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

function applyOrderToTasks(
  tasks: Task[],
  status: TaskStatus,
  orderedIds: string[],
): Task[] {
  const indexById = new Map(orderedIds.map((id, index) => [id, index]));

  return tasks.map((task) => {
    if (task.status !== status) return task;
    const nextIndex = indexById.get(task.id);
    return nextIndex === undefined ? task : { ...task, sortOrder: nextIndex };
  });
}

function applyMoveToTasks(
  tasks: Task[],
  activeId: string,
  sourceStatus: TaskStatus,
  targetStatus: TaskStatus,
  targetOrderIds: string[],
): Task[] {
  const activeTask = tasks.find((task) => task.id === activeId);
  if (!activeTask) return tasks;

  const sourceRemaining = sortByOrder(
    tasks.filter((task) => task.status === sourceStatus && task.id !== activeId),
  );
  const sourceOrder = new Map(sourceRemaining.map((task, index) => [task.id, index]));
  const targetOrder = new Map(
    targetOrderIds.map((id, index) => [id, index]),
  );

  return tasks.map((task) => {
    if (task.id === activeId) {
      return {
        ...task,
        status: targetStatus,
        sortOrder: targetOrder.get(task.id) ?? task.sortOrder,
        completedAt:
          targetStatus === "DONE"
            ? new Date().toISOString()
            : task.completedAt,
      };
    }

    if (sourceStatus !== targetStatus && task.status === sourceStatus) {
      const nextIndex = sourceOrder.get(task.id);
      return nextIndex === undefined ? task : { ...task, sortOrder: nextIndex };
    }

    if (task.status === targetStatus) {
      const nextIndex = targetOrder.get(task.id);
      return nextIndex === undefined ? task : { ...task, sortOrder: nextIndex };
    }

    return task;
  });
}

function SortableTaskCard({
  task,
  variant,
  ...cardProps
}: TaskCardProps & { variant: "kanban" | "list" }) {
  const { t } = useI18n();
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
    data: { type: "task", status: task.status },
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
  status,
  tasks,
  variant,
  cardPropsFor,
}: {
  status: TaskStatus;
  tasks: Task[];
  variant: "kanban" | "list";
  cardPropsFor: (task: Task) => Omit<TaskCardProps, "task">;
}) {
  const { t } = useI18n();
  const { setNodeRef, isOver } = useDroppable({
    id: `column-${status}`,
    data: { type: "column", status },
  });

  return (
    <section
      ref={setNodeRef}
      aria-label={`${t(TASK_STATUS_LABELS[status])} ${t("tasks")}`}
      className={`rounded-xl border bg-surface-muted/60 p-3 transition ${
        isOver ? "border-brand ring-2 ring-brand/30" : "border-border"
      }`}
    >
      <div className="mb-3 flex items-center justify-between gap-2 px-1">
        <TaskStatusBadge status={status} />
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
                ? t("No tasks here. Drop a task or change its status.")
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

export default function TasksPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();
  const [searchParams, setSearchParams] = useSearchParams();

  const goalFilter = searchParams.get("goalId") ?? "ALL";

  const tasksQuery = useQuery({
    queryKey: queryKeys.tasks,
    queryFn: getTasks,
  });
  const goalsQuery = useQuery({
    queryKey: queryKeys.goals,
    queryFn: getGoals,
  });

  const [viewMode, setViewMode] = useState<"kanban" | "list">("kanban");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "ALL">("ALL");
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | "ALL">(
    "ALL",
  );
  const [milestoneFilter, setMilestoneFilter] = useState<string>("ALL");
  const [dueFilter, setDueFilter] = useState<DueFilter>("all");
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
      if (task.milestone && (!goalFilter || goalFilter === "ALL" || task.goalId === goalFilter)) {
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
    const today = parseDateOnly(todayDateOnly());
    const todayMs = today ? today.getTime() : 0;

    return tasks.filter((task) => {
      if (statusFilter !== "ALL" && task.status !== statusFilter) return false;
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

      if (dueFilter !== "all") {
        const due = parseDateOnly(task.dueDate);
        const isOpen = task.status !== "DONE" && task.status !== "CANCELLED";

        if (dueFilter === "nodate" && due) return false;
        if (dueFilter === "hasdate" && !due) return false;
        if (
          dueFilter === "overdue" &&
          !(due && isOpen && due.getTime() < todayMs)
        ) {
          return false;
        }
        if (
          dueFilter === "today" &&
          !(due && due.getTime() === todayMs)
        ) {
          return false;
        }
        if (
          dueFilter === "week" &&
          !(
            due &&
            due.getTime() >= todayMs &&
            due.getTime() <= todayMs + 7 * 86400000
          )
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    tasks,
    search,
    statusFilter,
    priorityFilter,
    goalFilter,
    milestoneFilter,
    dueFilter,
  ]);

  const filteredByStatus = useMemo(() => {
    const map = new Map<TaskStatus, Task[]>();
    for (const status of STATUSES) {
      map.set(
        status,
        sortByOrder(filteredTasks.filter((task) => task.status === status)),
      );
    }
    return map;
  }, [filteredTasks]);

  const hasFilters =
    search.trim() !== "" ||
    statusFilter !== "ALL" ||
    priorityFilter !== "ALL" ||
    goalFilter !== "ALL" ||
    milestoneFilter !== "ALL" ||
    dueFilter !== "all";

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setPriorityFilter("ALL");
    setMilestoneFilter("ALL");
    setDueFilter("all");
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
      notify(`${t("Task moved to")} ${t(TASK_STATUS_LABELS[nextStatus])}.`);
    } catch (error) {
      notify(getApiErrorMessage(error), "error");
      await queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
    } finally {
      setStatusPendingId(null);
    }
  };

  const handleMoveTask = async (task: Task, direction: -1 | 1) => {
    if (reordering) return;
    const ordered = sortByOrder(
      tasks.filter((item) => item.status === task.status),
    );
    const index = ordered.findIndex((item) => item.id === task.id);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= ordered.length) return;

    const newOrderIds = ordered.map((item) => item.id);
    [newOrderIds[index], newOrderIds[nextIndex]] = [
      newOrderIds[nextIndex],
      newOrderIds[index],
    ];

    const previous = queryClient.getQueryData<Task[]>(queryKeys.tasks);
    setReordering(true);
    queryClient.setQueryData<Task[]>(queryKeys.tasks, (old) =>
      old ? applyOrderToTasks(old, task.status, newOrderIds) : old,
    );

    try {
      await reorderTasks(task.status, newOrderIds);
      await queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
    } catch (error) {
      if (previous) {
        queryClient.setQueryData(queryKeys.tasks, previous);
      }
      notify(getApiErrorMessage(error), "error");
      await queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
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
      | { type?: string; status?: TaskStatus }
      | undefined;

    let targetStatus: TaskStatus;
    let targetWithoutActive: Task[];
    let insertIndex: number;

    if (overData?.type === "task") {
      const overTask = tasksQuery.data.find((task) => task.id === overId);
      if (!overTask) return;
      targetStatus = overTask.status;
      targetWithoutActive = sortByOrder(
        tasksQuery.data.filter(
          (task) => task.status === targetStatus && task.id !== activeTask.id,
        ),
      );
      const overIndex = targetWithoutActive.findIndex(
        (task) => task.id === overId,
      );
      insertIndex = overIndex < 0 ? targetWithoutActive.length : overIndex;
    } else {
      targetStatus =
        overData?.status ??
        (overId.startsWith("column-")
          ? (overId.replace("column-", "") as TaskStatus)
          : activeTask.status);
      targetWithoutActive = sortByOrder(
        tasksQuery.data.filter(
          (task) => task.status === targetStatus && task.id !== activeTask.id,
        ),
      );
      insertIndex = targetWithoutActive.length;
    }

    const targetOrder = [...targetWithoutActive];
    targetOrder.splice(insertIndex, 0, activeTask);
    const targetOrderIds = targetOrder.map((task) => task.id);

    if (targetStatus === activeTask.status) {
      const currentIds = sortByOrder(
        tasksQuery.data.filter((task) => task.status === targetStatus),
      ).map((task) => task.id);

      if (
        currentIds.length === targetOrderIds.length &&
        currentIds.every((id, index) => id === targetOrderIds[index])
      ) {
        return;
      }

      const previous = tasksQuery.data;
      queryClient.setQueryData<Task[]>(queryKeys.tasks, (old) =>
        old ? applyOrderToTasks(old, targetStatus, targetOrderIds) : old,
      );

      try {
        await reorderTasks(targetStatus, targetOrderIds);
        await queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
        notify(t("Task order saved."));
      } catch (error) {
        queryClient.setQueryData(queryKeys.tasks, previous);
        notify(getApiErrorMessage(error), "error");
        await queryClient.invalidateQueries({ queryKey: queryKeys.tasks });
      }
      return;
    }

    const previous = tasksQuery.data;
    queryClient.setQueryData<Task[]>(queryKeys.tasks, (old) =>
      old
        ? applyMoveToTasks(
            old,
            activeTask.id,
            activeTask.status,
            targetStatus,
            targetOrderIds,
          )
        : old,
    );

    try {
      await updateTask(activeTask.id, { status: targetStatus });
      await reorderTasks(targetStatus, targetOrderIds);
      await invalidateTaskRelated(queryClient);
      notify(`${t("Task moved to")} ${t(TASK_STATUS_LABELS[targetStatus])}.`);
    } catch (error) {
      queryClient.setQueryData(queryKeys.tasks, previous);
      notify(getApiErrorMessage(error), "error");
      await invalidateTaskRelated(queryClient);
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

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Tasks")}
        description={t("Organize tasks and subtasks in Kanban or list view. Drag cards or use the move buttons and status controls to update progress.")}
        actions={
          <>
            <div
              role="group"
              aria-label={t("Task view")}
              className="inline-flex rounded-lg border border-border-strong bg-surface p-0.5 shadow-sm"
            >
              <button
                type="button"
                onClick={() => setViewMode("kanban")}
                aria-pressed={viewMode === "kanban"}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                  viewMode === "kanban"
                    ? "bg-brand text-on-brand"
                    : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                }`}
              >
                <Columns3 size={15} />
                Kanban
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-pressed={viewMode === "list"}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                  viewMode === "list"
                    ? "bg-brand text-on-brand"
                    : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
                }`}
              >
                <Rows3 size={15} />
                List
              </button>
            </div>
            <Button onClick={openCreateTask}>
              <Plus size={16} />
              Add task
            </Button>
          </>
        }
      />

      <section
        aria-label={t("Task filters")}
        className="grid gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
      >
        <div className="relative sm:col-span-2 lg:col-span-1 xl:col-span-2">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <Input
            aria-label={t("Search tasks and subtasks")}
            placeholder={t("Search tasks and subtasks...")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="pl-9"
          />
        </div>

        <Select
          aria-label={t("Filter by status")}
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as TaskStatus | "ALL")
          }
        >
          <option value="ALL">{t("All statuses")}</option>
          {TASK_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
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
              {option.label}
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

        <div className="flex items-center gap-2">
          <Select
            aria-label={t("Filter by due date")}
            value={dueFilter}
            onChange={(event) => setDueFilter(event.target.value as DueFilter)}
          >
            <option value="all">{t("Any due date")}</option>
            <option value="overdue">{t("Overdue")}</option>
            <option value="today">{t("Due today")}</option>
            <option value="week">{t("Next 7 days")}</option>
            <option value="hasdate">{t("Has due date")}</option>
            <option value="nodate">{t("No due date")}</option>
          </Select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-3 xl:col-span-6">
          <p className="text-xs text-text-muted tabular-nums">
            {t("Showing")} {filteredTasks.length} {t("of")} {tasks.length} {t("top-level tasks")}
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
          title={t("No tasks yet")}
          description={t("Create your first task or break work into subtasks. Tasks can be linked to goals and milestones.")}
          action={
            <Button onClick={openCreateTask}>
              <Plus size={16} />
              Add task
            </Button>
          }
        />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={Search}
          title={t("No tasks match your filters")}
          description={t("Try adjusting the search, status, priority, goal, milestone or due date filters.")}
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
              viewMode === "kanban"
                ? "grid gap-4 md:grid-cols-2 xl:grid-cols-4"
                : "space-y-5"
            }
          >
            {STATUSES.map((status) => (
              <TaskGroup
                key={status}
                status={status}
                tasks={filteredByStatus.get(status) ?? []}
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
                  {TASK_STATUS_LABELS[activeDragTask.status]}
                  {isPastDateOnly(activeDragTask.dueDate)
                    ? " · Past due"
                    : ""}
                </p>
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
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
          <ul className="list-disc space-y-1 pl-5 text-xs text-text-secondary">
            {(deletingTask.subtasks ?? []).map((subtask) => (
              <li key={subtask.id}>{subtask.title}</li>
            ))}
          </ul>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
