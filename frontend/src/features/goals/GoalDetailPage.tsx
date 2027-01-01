import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarDays,
  CheckSquare,
  Clock3,
  ListChecks,
  Milestone as MilestoneIcon,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import { Button } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import {
  GoalPeriodBadge,
  GoalStatusBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
} from "../../components/ui/EntityBadges";
import { IconButton } from "../../components/ui/IconButton";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import {
  formatDateOnly,
  formatHours,
  formatMinutes,
  isPastDateOnly,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { deleteGoal, getGoal } from "../../services/api/goals";
import {
  invalidateGoalRelated,
  invalidateMilestoneRelated,
  invalidateTaskRelated,
} from "../../services/api/invalidation";
import {
  deleteMilestone,
  reorderMilestones,
  updateMilestone,
} from "../../services/api/milestones";
import { queryKeys } from "../../services/api/queryKeys";
import type { Milestone } from "../../types/api";
import { GoalFormDialog } from "./GoalFormDialog";
import { MilestoneFormDialog } from "./MilestoneFormDialog";

function formatProgressPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0%";
  if (value < 1) return `${Number(value.toFixed(3))}%`;
  return `${Number(value.toFixed(1))}%`;
}

export default function GoalDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();

  const { data: goal, isPending, isError, error, refetch, isFetching } =
    useQuery({
      queryKey: queryKeys.goal(id),
      queryFn: () => getGoal(id),
      enabled: Boolean(id),
    });

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [milestoneFormOpen, setMilestoneFormOpen] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(
    null,
  );
  const [deletingMilestone, setDeletingMilestone] = useState<Milestone | null>(
    null,
  );
  const [milestoneDeleteError, setMilestoneDeleteError] = useState<
    string | null
  >(null);

  const deleteGoalMutation = useMutation({
    mutationFn: () => deleteGoal(id),
    onSuccess: async () => {
      await invalidateTaskRelated(queryClient);
      await invalidateGoalRelated(queryClient);
      notify(t("Goal deleted."));
      navigate("/goals");
    },
    onError: (mutationError) =>
      setDeleteError(getApiErrorMessage(mutationError)),
  });

  const toggleMilestoneMutation = useMutation({
    mutationFn: (milestone: Milestone) =>
      updateMilestone(milestone.id, {
        isCompleted: !milestone.isCompleted,
      }),
    onSuccess: async () => {
      await invalidateMilestoneRelated(queryClient);
      notify(t("Milestone updated."));
    },
    onError: async (mutationError) => {
      notify(getApiErrorMessage(mutationError), "error");
      await invalidateMilestoneRelated(queryClient);
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (milestoneIds: string[]) => reorderMilestones(id, milestoneIds),
    onSuccess: async () => {
      await invalidateMilestoneRelated(queryClient);
      notify(t("Milestone order saved."));
    },
    onError: async (mutationError) => {
      notify(getApiErrorMessage(mutationError), "error");
      await invalidateMilestoneRelated(queryClient);
    },
  });

  const deleteMilestoneMutation = useMutation({
    mutationFn: (milestoneId: string) => deleteMilestone(milestoneId),
    onSuccess: async () => {
      await invalidateMilestoneRelated(queryClient);
      await invalidateTaskRelated(queryClient);
      notify(t("Milestone deleted. Linked tasks were kept."));
      setDeletingMilestone(null);
      setMilestoneDeleteError(null);
    },
    onError: (mutationError) =>
      setMilestoneDeleteError(getApiErrorMessage(mutationError)),
  });

  if (isPending) {
    return <LoadingState label={t("Loading goal...")} />;
  }

  if (isError) {
    return (
      <div className="space-y-4">
        <Link
          to="/goals"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft size={16} className="rtl:rotate-180" />
          {t("Back to goals")}
        </Link>
        <ErrorState
          title={t("Unable to load goal")}
          message={getApiErrorMessage(error)}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      </div>
    );
  }

  const milestones = goal.milestones ?? [];
  const linkedTasks = goal.tasks ?? [];
  const completedMilestones = milestones.filter(
    (milestone) => milestone.isCompleted,
  ).length;
  const hasTarget = goal.targetMinutes !== null;
  const target = goal.targetMinutes ?? 0;
  const exceeded = hasTarget && goal.loggedMinutes > target;
  const overdue =
    goal.status !== "COMPLETED" &&
    goal.status !== "ON_HOLD" &&
    isPastDateOnly(goal.targetDate);

  const moveMilestone = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= milestones.length) return;

    const ids = milestones.map((milestone) => milestone.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(nextIndex, 0, moved);
    reorderMutation.mutate(ids);
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/goals"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft size={16} className="rtl:rotate-180" />
          {t("Back to goals")}
        </Link>
      </div>

      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <GoalStatusBadge status={goal.status} />
              <GoalPeriodBadge period={goal.period} />
              {overdue ? (
                <span className="text-xs font-semibold text-crimson">
                  {t("Target date passed")}
                </span>
              ) : null}
            </div>
            <h2 className="mt-2 break-words text-2xl font-semibold tracking-tight text-text-primary sm:text-3xl">
              {goal.title}
            </h2>
            <p className="mt-2 max-w-3xl whitespace-pre-line text-sm text-text-secondary">
              {goal.description || t("No description provided.")}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setEditOpen(true)}>
              <Pencil size={15} />
              {t("Edit goal")}
            </Button>
            <Button
              variant="dangerGhost"
              onClick={() => {
                setDeleteError(null);
                setDeleteOpen(true);
              }}
            >
              <Trash2 size={15} />
              {t("Delete")}
            </Button>
          </div>
        </div>

        <dl className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-xs font-medium text-text-muted">{t("Start date")}</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-sm font-medium text-text-primary">
              <CalendarDays size={15} className="text-text-muted" />
              {formatDateOnly(goal.startDate, t("Not set"))}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-text-muted">{t("Target date")}</dt>
            <dd
              className={`mt-1 flex items-center gap-1.5 text-sm font-medium ${
                overdue ? "text-crimson" : "text-text-primary"
              }`}
            >
              <CalendarDays size={15} />
              {formatDateOnly(goal.targetDate, t("Not set"))}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-text-muted">{t("Milestones")}</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-sm font-medium text-text-primary">
              <MilestoneIcon size={15} className="text-text-muted" />
              {completedMilestones} {t("of")} {milestones.length} {t("completed")}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-text-muted">{t("Linked tasks")}</dt>
            <dd className="mt-1 flex items-center gap-1.5 text-sm font-medium text-text-primary">
              <ListChecks size={15} className="text-text-muted" />
              {linkedTasks.length} {t("tasks")}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="inline-flex items-center gap-2 text-base font-semibold text-text-primary">
            <Clock3 size={17} className="text-text-muted" />
            {t("Time budget")}
          </h3>
          <span className="text-xs text-text-muted">
            {t("Tracked time plus completed task credits (no double counting)")}
          </span>
        </div>

        {hasTarget ? (
          <>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-text-muted">{t("Target")}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-text-primary">
                  {formatHours(target)}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-muted">{t("Logged")}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-brand">
                  {formatHours(goal.loggedMinutes)}
                </p>
              </div>
              <div>
                <p className="text-xs text-text-muted">
                  {exceeded ? t("Exceeded by") : t("Remaining")}
                </p>
                <p
                  className={`mt-1 text-2xl font-semibold tabular-nums ${
                    exceeded ? "text-crimson" : "text-text-primary"
                  }`}
                >
                  {formatHours(
                    exceeded ? goal.loggedMinutes - target : goal.remainingMinutes,
                  )}
                </p>
              </div>
            </div>
            <ProgressBar
              className="mt-4"
              value={goal.loggedMinutes}
              max={target}
              label={`${goal.title} ${t("time progress")}`}
              tone={exceeded ? "crimson" : "brand"}
            />
            <p className="mt-2 text-xs text-text-secondary tabular-nums">
              {target > 0
                ? `${formatProgressPercent(goal.progressPercent ?? (goal.loggedMinutes / target) * 100)} ${t("of target logged")}`
                : ""}
            </p>
          </>
        ) : (
          <div className="mt-3 rounded-lg border border-dashed border-border bg-surface-muted px-4 py-5">
            <p className="text-sm font-medium text-text-primary">
              {t("No time target set")}
            </p>
            <p className="mt-1 text-sm text-text-secondary">
              {formatHours(goal.loggedMinutes)} {t("tracked so far. Edit this goal to add an optional target in hours.")}
            </p>
          </div>
        )}

        <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg bg-surface-muted px-3 py-2.5">
            <p className="text-xs text-text-muted">{t("Timer")}</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-text-primary">
              {formatHours(goal.timerMinutes ?? 0)}
            </p>
          </div>
          <div className="rounded-lg bg-surface-muted px-3 py-2.5">
            <p className="text-xs text-text-muted">{t("Pomodoro")}</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-text-primary">
              {formatHours(goal.pomodoroMinutes ?? 0)}
            </p>
          </div>
          <div className="rounded-lg bg-surface-muted px-3 py-2.5">
            <p className="text-xs text-text-muted">{t("Manual adjustment")}</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-text-primary">
              {formatHours(goal.manualMinutes ?? 0)}
            </p>
          </div>
          <div className="rounded-lg bg-surface-muted px-3 py-2.5">
            <p className="text-xs text-text-muted">{t("Completed tasks")}</p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-text-primary">
              {formatHours(goal.completionCreditMinutes ?? 0)}
            </p>
          </div>
        </div>
      </section>

      <Card>
        <CardHeader
          title={t("Milestones")}
          description={t("Ordered steps toward this goal. Use the arrow buttons to reorder; changes save immediately.")}
          icon={<MilestoneIcon size={17} />}
          action={
            <Button
              size="sm"
              onClick={() => {
                setEditingMilestone(null);
                setMilestoneFormOpen(true);
              }}
            >
              <Plus size={15} />
              {t("Add milestone")}
            </Button>
          }
        />

        {milestones.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={MilestoneIcon}
              title={t("No milestones yet")}
              description={t("Break this goal into ordered milestones to track key checkpoints.")}
              action={
                <Button
                  onClick={() => {
                    setEditingMilestone(null);
                    setMilestoneFormOpen(true);
                  }}
                >
                  <Plus size={16} />
                  {t("Add milestone")}
                </Button>
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {milestones.map((milestone, index) => (
              <li
                key={milestone.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <input
                    type="checkbox"
                    checked={milestone.isCompleted}
                    onChange={() => toggleMilestoneMutation.mutate(milestone)}
                    disabled={toggleMilestoneMutation.isPending}
                    aria-label={`Mark ${milestone.title} as ${
                      milestone.isCompleted ? t("not completed") : t("completed")
                    }`}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-border-strong accent-[var(--brand)]"
                  />
                  <div className="min-w-0">
                    <p
                      className={`break-words text-sm font-semibold ${
                        milestone.isCompleted
                          ? "text-text-muted line-through"
                          : "text-text-primary"
                      }`}
                    >
                      {milestone.title}
                    </p>
                    {milestone.description ? (
                      <p className="mt-1 whitespace-pre-line text-sm text-text-secondary">
                        {milestone.description}
                      </p>
                    ) : null}
                    <p
                      className={`mt-1.5 flex items-center gap-1.5 text-xs ${
                        !milestone.isCompleted &&
                        isPastDateOnly(milestone.dueDate)
                          ? "font-semibold text-crimson"
                          : "text-text-muted"
                      }`}
                    >
                      <CalendarDays size={13} />
                      {milestone.dueDate
                        ? `${t("Due")} ${formatDateOnly(milestone.dueDate)}`
                        : t("No due date")}
                      {milestone.isCompleted ? ` · ${t("Completed")}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1 self-end sm:self-start">
                  <IconButton
                    label={`${t("Move")} ${milestone.title} ${t("up")}`}
                    size="sm"
                    disabled={index === 0 || reorderMutation.isPending}
                    onClick={() => moveMilestone(index, -1)}
                  >
                    <ArrowUp size={15} />
                  </IconButton>
                  <IconButton
                    label={`${t("Move")} ${milestone.title} ${t("down")}`}
                    size="sm"
                    disabled={
                      index === milestones.length - 1 ||
                      reorderMutation.isPending
                    }
                    onClick={() => moveMilestone(index, 1)}
                  >
                    <ArrowDown size={15} />
                  </IconButton>
                  <IconButton
                    label={`${t("Edit")} ${milestone.title}`}
                    size="sm"
                    onClick={() => {
                      setEditingMilestone(milestone);
                      setMilestoneFormOpen(true);
                    }}
                  >
                    <Pencil size={15} />
                  </IconButton>
                  <IconButton
                    label={`${t("Delete")} ${milestone.title}`}
                    size="sm"
                    variant="dangerGhost"
                    onClick={() => {
                      setMilestoneDeleteError(null);
                      setDeletingMilestone(milestone);
                    }}
                  >
                    <Trash2 size={15} />
                  </IconButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <CardHeader
          title={t("Linked tasks")}
          description={t("Tasks linked directly to this goal or through its milestones.")}
          icon={<CheckSquare size={17} />}
          action={
            <Link
              to={`/tasks/daily?goalId=${goal.id}`}
              className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-hover hover:underline"
            >
              {t("Open in tasks")}
            </Link>
          }
        />

        {linkedTasks.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-text-secondary">
            {t("No tasks are linked to this goal yet.")}{" "}
            <Link
              to={`/tasks/daily?goalId=${goal.id}`}
              className="font-semibold text-brand hover:underline"
            >
              {t("Create a task for this goal")}
            </Link>
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {linkedTasks.map((task) => (
              <li
                key={task.id}
                className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p
                    className={`break-words text-sm font-medium ${
                      task.status === "DONE"
                        ? "text-text-muted line-through"
                        : "text-text-primary"
                    }`}
                  >
                    {task.parentId ? "↳ " : ""}
                    {task.title}
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-text-muted">
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays size={12} />
                      {formatDateOnly(task.dueDate, t("No due date"))}
                    </span>
                    {task.milestone ? (
                      <span>{t("Milestone:")} {task.milestone.title}</span>
                    ) : null}
                    {task.estimatedMinutes !== null &&
                    task.estimatedMinutes !== undefined &&
                    task.estimatedMinutes > 0 ? (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock3 size={12} />
                        {formatMinutes(task.estimatedMinutes)} {t("estimate")}
                      </span>
                    ) : null}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <TaskPriorityBadge priority={task.priority} />
                  <TaskStatusBadge status={task.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <GoalFormDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        goal={goal}
      />

      <MilestoneFormDialog
        open={milestoneFormOpen}
        onClose={() => {
          setMilestoneFormOpen(false);
          setEditingMilestone(null);
        }}
        goalId={id}
        milestone={editingMilestone}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => {
          setDeleteOpen(false);
          setDeleteError(null);
        }}
        onConfirm={() => deleteGoalMutation.mutate()}
        title={t("Delete goal")}
        description={`${t("Delete")} "${goal.title}"? ${t("Its milestones will also be deleted. Linked tasks and tracked time entries are kept but become unlinked from this goal.")}`}
        confirmLabel={t("Delete goal")}
        isPending={deleteGoalMutation.isPending}
        error={deleteError}
      />

      <ConfirmDialog
        open={Boolean(deletingMilestone)}
        onClose={() => {
          setDeletingMilestone(null);
          setMilestoneDeleteError(null);
        }}
        onConfirm={() => {
          if (deletingMilestone) {
            deleteMilestoneMutation.mutate(deletingMilestone.id);
          }
        }}
        title={t("Delete milestone")}
        description={
          deletingMilestone
            ? `${t("Delete")} "${deletingMilestone.title}"? ${t("Linked tasks are kept and stay linked to this goal, but they will no longer be linked to this milestone.")}`
            : ""
        }
        confirmLabel={t("Delete milestone")}
        isPending={deleteMilestoneMutation.isPending}
        error={milestoneDeleteError}
      />
    </div>
  );
}
