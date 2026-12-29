import { useState, type ReactNode } from "react";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Clock3,
  ListChecks,
  Pencil,
  Plus,
  Repeat2,
  Trash2,
} from "lucide-react";

import { IconButton } from "../../components/ui/IconButton";
import { useI18n } from "../i18n/I18nContext";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { TaskPriorityBadge } from "../../components/ui/EntityBadges";
import { TASK_STATUS_OPTIONS } from "../../lib/constants";
import {
  formatDateOnly,
  formatMinutes,
  isPastDateOnly,
  isTodayDateOnly,
} from "../../lib/dates";
import type { Task, TaskStatus } from "../../types/api";

export interface TaskCardProps {
  task: Task;
  variant?: "kanban" | "list";
  dragHandle?: ReactNode;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onAddSubtask: (task: Task) => void;
  onToggleSubtask: (subtask: Task) => void;
  subtaskPendingId?: string | null;
  onStatusChange: (task: Task, status: TaskStatus) => void;
  statusPending?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
}

export function TaskCard({
  task,
  variant = "kanban",
  dragHandle,
  onEdit,
  onDelete,
  onAddSubtask,
  onToggleSubtask,
  subtaskPendingId,
  onStatusChange,
  statusPending = false,
  onMoveUp,
  onMoveDown,
  canMoveUp = false,
  canMoveDown = false,
}: TaskCardProps) {
  const [subtasksOpen, setSubtasksOpen] = useState(false);
  const { t } = useI18n();

  const subtasks = task.subtasks ?? [];
  const completedSubtasks = subtasks.filter(
    (subtask) => subtask.status === "DONE",
  ).length;
  const hasSubtasks = subtasks.length > 0;
  const overdue =
    task.status !== "DONE" &&
    task.status !== "CANCELLED" &&
    isPastDateOnly(task.dueDate);
  const dueToday =
    task.status !== "DONE" &&
    task.status !== "CANCELLED" &&
    isTodayDateOnly(task.dueDate);

  return (
    <article
      className={`rounded-xl border bg-surface p-4 shadow-sm ${
        overdue ? "border-crimson/40" : "border-border"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <TaskPriorityBadge priority={task.priority} />
          {task.recurringTaskId ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-text-muted">
              <Repeat2 size={12} />
              {t("Recurring")}
            </span>
          ) : null}
        </div>
        {dragHandle ? <div className="shrink-0">{dragHandle}</div> : null}
      </div>

      <h4
        className={`mt-2 break-words text-sm font-semibold leading-snug ${
          task.status === "DONE" || task.status === "CANCELLED"
            ? "text-text-muted line-through"
            : "text-text-primary"
        }`}
      >
        {task.title}
      </h4>

      {variant === "list" && task.description ? (
        <p className="mt-1 line-clamp-2 whitespace-pre-line text-sm text-text-secondary">
          {task.description}
        </p>
      ) : null}

      <dl className="mt-3 space-y-1.5 text-xs text-text-secondary">
        <div
          className={`flex items-center gap-1.5 ${
            overdue ? "font-semibold text-crimson" : ""
          }`}
        >
          <CalendarDays size={13} className="shrink-0" />
          <dt className="sr-only">{t("Due date")}</dt>
          <dd>
            {task.dueDate
              ? `${t("Due")} ${formatDateOnly(task.dueDate)}${
                  dueToday ? ` (${t("today")})` : overdue ? ` (${t("overdue")})` : ""
                }`
              : t("No due date")}
          </dd>
        </div>

        {task.estimatedMinutes !== null &&
        task.estimatedMinutes !== undefined ? (
          <div className="flex items-center gap-1.5">
            <Clock3 size={13} className="shrink-0" />
            <dt className="sr-only">{t("Estimate")}</dt>
            <dd>{formatMinutes(task.estimatedMinutes)} {t("estimate")}</dd>
          </div>
        ) : null}

        <div className="flex items-start gap-1.5">
          <ListChecks size={13} className="mt-0.5 shrink-0" />
          <dt className="sr-only">{t("Goal and milestone")}</dt>
          <dd className="min-w-0 break-words">
            {task.goal ? task.goal.title : t("No goal")}
            {task.milestone ? ` · ${task.milestone.title}` : ""}
          </dd>
        </div>
      </dl>

      {hasSubtasks ? (
        <div className="mt-3 rounded-lg border border-border bg-surface-muted p-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-text-secondary tabular-nums">
              {completedSubtasks}/{subtasks.length} {t("subtasks done")}
            </span>
            <button
              type="button"
              onClick={() => setSubtasksOpen((current) => !current)}
              aria-expanded={subtasksOpen}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold text-brand hover:bg-surface-hover"
            >
              {subtasksOpen ? t("Hide") : t("Show")}
              {subtasksOpen ? (
                <ChevronUp size={13} />
              ) : (
                <ChevronDown size={13} />
              )}
            </button>
          </div>
          <ProgressBar
            className="mt-2"
            value={completedSubtasks}
            max={subtasks.length}
            label={`${task.title} subtask progress`}
            tone="brand"
          />

          {subtasksOpen ? (
            <ul className="mt-2.5 space-y-1.5 border-t border-border pt-2.5">
              {subtasks.map((subtask) => (
                <li
                  key={subtask.id}
                  className="flex items-center justify-between gap-2 rounded-md bg-surface px-2 py-1.5"
                >
                  <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-text-primary">
                    <input
                      type="checkbox"
                      checked={subtask.status === "DONE"}
                      disabled={subtaskPendingId === subtask.id}
                      onChange={() => onToggleSubtask(subtask)}
                      className="h-3.5 w-3.5 shrink-0 rounded border-border-strong accent-[var(--brand)]"
                    />
                    <span
                      className={`break-words ${
                        subtask.status === "DONE"
                          ? "text-text-muted line-through"
                          : ""
                      }`}
                    >
                      {subtask.title}
                    </span>
                  </label>
                  <div className="flex shrink-0 items-center">
                    <IconButton
                      label={`${t("Edit")} ${subtask.title}`}
                      size="sm"
                      onClick={() => onEdit(subtask)}
                      className="h-7 w-7"
                    >
                      <Pencil size={13} />
                    </IconButton>
                    <IconButton
                      label={`${t("Delete")} ${subtask.title}`}
                      size="sm"
                      variant="dangerGhost"
                      onClick={() => onDelete(subtask)}
                      className="h-7 w-7"
                    >
                      <Trash2 size={13} />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="sr-only" htmlFor={`status-${task.id}`}>
            {t("Change status for")} {task.title}
          </label>
          <select
            id={`status-${task.id}`}
            value={task.status}
            disabled={statusPending}
            onChange={(event) =>
              onStatusChange(task, event.target.value as TaskStatus)
            }
            className="rounded-lg border border-border-strong bg-surface px-2 py-1 text-xs font-medium text-text-primary shadow-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-focus-ring disabled:opacity-60"
          >
            {TASK_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-0.5">
          {onMoveUp ? (
            <IconButton
              label={`${t("Move")} ${task.title} ${t("up")}`}
              size="sm"
              disabled={!canMoveUp}
              onClick={onMoveUp}
              className="h-8 w-8"
            >
              <ArrowUp size={14} />
            </IconButton>
          ) : null}
          {onMoveDown ? (
            <IconButton
              label={`${t("Move")} ${task.title} ${t("down")}`}
              size="sm"
              disabled={!canMoveDown}
              onClick={onMoveDown}
              className="h-8 w-8"
            >
              <ArrowDown size={14} />
            </IconButton>
          ) : null}
          <IconButton
            label={`${t("Add subtask to")} ${task.title}`}
            size="sm"
            onClick={() => onAddSubtask(task)}
            className="h-8 w-8"
          >
            <Plus size={15} />
          </IconButton>
          <IconButton
            label={`${t("Edit")} ${task.title}`}
            size="sm"
            onClick={() => onEdit(task)}
            className="h-8 w-8"
          >
            <Pencil size={14} />
          </IconButton>
          <IconButton
            label={`${t("Delete")} ${task.title}`}
            size="sm"
            variant="dangerGhost"
            onClick={() => onDelete(task)}
            className="h-8 w-8"
          >
            <Trash2 size={14} />
          </IconButton>
        </div>
      </div>
    </article>
  );
}
