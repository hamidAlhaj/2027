import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  Clock3,
  ListChecks,
  Milestone,
  Pencil,
  Plus,
  Search,
  Target,
  Trash2,
} from "lucide-react";

import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import {
  GoalPeriodBadge,
  GoalStatusBadge,
} from "../../components/ui/EntityBadges";
import { Select, Input } from "../../components/ui/Form";
import { IconButton } from "../../components/ui/IconButton";
import { PageHeader } from "../../components/ui/PageHeader";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import {
  formatDateOnly,
  formatHours,
  parseDateOnly,
  todayDateOnly,
} from "../../lib/dates";
import {
  GOAL_PERIOD_OPTIONS,
  GOAL_STATUS_OPTIONS,
} from "../../lib/constants";
import { getApiErrorMessage } from "../../services/api/client";
import { deleteGoal, getGoals } from "../../services/api/goals";
import { invalidateGoalRelated } from "../../services/api/invalidation";
import { queryKeys } from "../../services/api/queryKeys";
import type { Goal, GoalPeriod, GoalStatus } from "../../types/api";
import { GoalFormDialog } from "./GoalFormDialog";

type DateFilter = "all" | "active" | "overdue" | "undated";

function formatProgressPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "0%";
  if (value < 1) return `${Number(value.toFixed(3))}%`;
  return `${Number(value.toFixed(1))}%`;
}

function goalDateState(goal: Goal) {
  const today = parseDateOnly(todayDateOnly());
  const start = parseDateOnly(goal.startDate);
  const target = parseDateOnly(goal.targetDate);
  const todayMs = today ? today.getTime() : 0;

  const isOverdue =
    goal.status !== "COMPLETED" &&
    goal.status !== "ON_HOLD" &&
    Boolean(target && target.getTime() < todayMs);

  const isActive =
    goal.status !== "COMPLETED" &&
    goal.status !== "ON_HOLD" &&
    (!start || start.getTime() <= todayMs) &&
    (!target || target.getTime() >= todayMs);

  return { isOverdue, isActive };
}

function GoalCard({
  goal,
  onEdit,
  onDelete,
}: {
  goal: Goal;
  onEdit: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
}) {
  const { isOverdue } = goalDateState(goal);
  const { t } = useI18n();
  const hasTarget = goal.targetMinutes !== null;
  const target = goal.targetMinutes ?? 0;
  const logged = goal.loggedMinutes;
  const remaining = goal.remainingMinutes ?? 0;
  const exceeded = hasTarget && logged > target;
  const progressPercent =
    goal.progressPercent ?? (target > 0 ? (logged / target) * 100 : 0);

  return (
    <article className="flex flex-col rounded-xl border border-border bg-surface p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <GoalStatusBadge status={goal.status} />
            <GoalPeriodBadge period={goal.period} />
            {isOverdue ? (
              <span className="text-xs font-semibold text-crimson">{t("Overdue")}</span>
            ) : null}
          </div>
          <h3 className="mt-2 break-words text-lg font-semibold text-text-primary">
            <Link
              to={`/goals/${goal.id}`}
              className="hover:text-brand hover:underline"
            >
              {goal.title}
            </Link>
          </h3>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <IconButton label={`${t("Edit")} ${goal.title}`} size="sm" onClick={() => onEdit(goal)}>
            <Pencil size={15} />
          </IconButton>
          <IconButton
            label={`${t("Delete")} ${goal.title}`}
            size="sm"
            variant="dangerGhost"
            onClick={() => onDelete(goal)}
          >
            <Trash2 size={15} />
          </IconButton>
        </div>
      </div>

      {goal.description ? (
        <p className="mt-2 line-clamp-3 text-sm text-text-secondary">
          {goal.description}
        </p>
      ) : (
        <p className="mt-2 text-sm italic text-text-muted">{t("No description")}</p>
      )}

      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div className="flex items-center gap-2 text-text-secondary">
          <CalendarDays size={15} className="shrink-0 text-text-muted" />
          <dt className="sr-only">{t("Start date")}</dt>
          <dd>
            <span className="text-text-muted">{t("Start:")}</span>{" "}
            {formatDateOnly(goal.startDate, t("Not set"))}
          </dd>
        </div>
        <div className="flex items-center gap-2 text-text-secondary">
          <CalendarDays size={15} className="shrink-0 text-text-muted" />
          <dt className="sr-only">{t("Target date")}</dt>
          <dd className={isOverdue ? "font-medium text-crimson" : ""}>
            <span className={isOverdue ? "" : "text-text-muted"}>{t("Target:")}</span>{" "}
            {formatDateOnly(goal.targetDate, t("Not set"))}
          </dd>
        </div>
      </dl>

      <div className="mt-4 rounded-lg border border-border bg-surface-muted p-3">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <Clock3 size={14} />
            {t("Time budget")}
          </span>
          {hasTarget ? (
            <span className="tabular-nums">
              {formatHours(logged)} / {formatHours(target)}
            </span>
          ) : (
            <span>{t("No time target set")}</span>
          )}
        </div>
        {hasTarget ? (
          <>
            <ProgressBar
              className="mt-2"
              value={logged}
              max={target}
              label={`${goal.title} ${t("time progress")}`}
              tone={exceeded ? "crimson" : "brand"}
            />
            <p className="mt-2 text-xs text-text-secondary tabular-nums">
              {exceeded
                ? `${t("Exceeded target by")} ${formatHours(logged - target)} · ${formatProgressPercent(progressPercent)}`
                : `${formatProgressPercent(progressPercent)} · ${formatHours(logged)} ${t("logged")} · ${formatHours(remaining)} ${t("remaining")}`}
            </p>
          </>
        ) : (
          <p className="mt-2 text-xs text-text-muted tabular-nums">
            {formatHours(logged)} {t("tracked so far")}
          </p>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-sm">
        <div className="flex items-center gap-3 text-text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <Milestone size={15} />
            {goal._count.milestones}{" "}
            {t(goal._count.milestones === 1 ? "milestone" : "milestones")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ListChecks size={15} />
            {goal._count.tasks} {t(goal._count.tasks === 1 ? "task" : "tasks")}
          </span>
        </div>
        <Link
          to={`/goals/${goal.id}`}
          className="inline-flex items-center gap-1 font-semibold text-brand hover:text-brand-hover hover:underline"
        >
          {t("View details")}
          <ArrowRight size={14} className="rtl:rotate-180" />
        </Link>
      </div>
    </article>
  );
}

export default function GoalsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t } = useI18n();
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.goals,
    queryFn: getGoals,
  });

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<GoalStatus | "ALL">("ALL");
  const [periodFilter, setPeriodFilter] = useState<GoalPeriod | "ALL">("ALL");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [deletingGoal, setDeletingGoal] = useState<Goal | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteGoal(id),
    onSuccess: async () => {
      await invalidateGoalRelated(queryClient);
      notify(t("Goal deleted."));
      setDeletingGoal(null);
      setDeleteError(null);
    },
    onError: (mutationError) => {
      setDeleteError(getApiErrorMessage(mutationError));
    },
  });

  const goals = useMemo(() => data ?? [], [data]);

  const filteredGoals = useMemo(() => {
    const needle = search.trim().toLowerCase();

    return goals.filter((goal) => {
      if (statusFilter !== "ALL" && goal.status !== statusFilter) return false;
      if (periodFilter !== "ALL" && (goal.period ?? "CUSTOM") !== periodFilter) {
        return false;
      }

      if (
        needle &&
        !goal.title.toLowerCase().includes(needle) &&
        !(goal.description ?? "").toLowerCase().includes(needle)
      ) {
        return false;
      }

      const { isOverdue, isActive } = goalDateState(goal);

      if (dateFilter === "active" && !isActive) return false;
      if (dateFilter === "overdue" && !isOverdue) return false;
      if (dateFilter === "undated" && (goal.startDate || goal.targetDate)) {
        return false;
      }

      return true;
    });
  }, [goals, search, statusFilter, periodFilter, dateFilter]);

  const openCreate = () => {
    setEditingGoal(null);
    setFormOpen(true);
  };

  const openEdit = (goal: Goal) => {
    setEditingGoal(goal);
    setFormOpen(true);
  };

  const hasFilters =
    search.trim() !== "" ||
    statusFilter !== "ALL" ||
    periodFilter !== "ALL" ||
    dateFilter !== "all";

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("Goals")}
        description={t("Set 2027 goals, break them into milestones and track actual time against optional hour targets.")}
        actions={
          <Button onClick={openCreate}>
            <Plus size={16} />
            {t("Add goal")}
          </Button>
        }
      />

      <section
        aria-label={t("Goal filters")}
        className="grid gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-5"
      >
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-text-muted"
          />
          <Input
            aria-label={t("Search goals")}
            placeholder={t("Search goals...")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="ps-9"
          />
        </div>

        <Select
          aria-label={t("Filter by status")}
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as GoalStatus | "ALL")
          }
        >
          <option value="ALL">{t("All statuses")}</option>
          {GOAL_STATUS_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.label)}
            </option>
          ))}
        </Select>

        <Select
          aria-label={t("Filter by period")}
          value={periodFilter}
          onChange={(event) =>
            setPeriodFilter(event.target.value as GoalPeriod | "ALL")
          }
        >
          <option value="ALL">{t("All periods")}</option>
          {GOAL_PERIOD_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.label)}
            </option>
          ))}
        </Select>

        <Select
          aria-label={t("Filter by dates")}
          value={dateFilter}
          onChange={(event) => setDateFilter(event.target.value as DateFilter)}
        >
          <option value="all">{t("All dates")}</option>
          <option value="active">{t("Active now")}</option>
          <option value="overdue">{t("Overdue")}</option>
          <option value="undated">{t("No dates set")}</option>
        </Select>

        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <p className="text-xs text-text-muted tabular-nums">
            {filteredGoals.length} {t("of")} {goals.length}
          </p>
          {hasFilters ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch("");
                setStatusFilter("ALL");
                setPeriodFilter("ALL");
                setDateFilter("all");
              }}
            >
              {t("Clear filters")}
            </Button>
          ) : null}
        </div>
      </section>

      {isPending ? (
        <LoadingState label={t("Loading goals...")} />
      ) : isError ? (
        <ErrorState
          title={t("Unable to load goals")}
          message={getApiErrorMessage(error)}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      ) : goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title={t("No goals yet")}
          description={t("Create your first 2027 goal to start tracking milestones, linked tasks and time.")}
          action={
            <Button onClick={openCreate}>
              <Plus size={16} />
              {t("Add goal")}
            </Button>
          }
        />
      ) : filteredGoals.length === 0 ? (
        <EmptyState
          icon={Search}
          title={t("No goals match your filters")}
          description={t("Try a different search, status or date filter.")}
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setSearch("");
                setStatusFilter("ALL");
                setPeriodFilter("ALL");
                setDateFilter("all");
              }}
            >
              {t("Clear filters")}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredGoals.map((goal) => (
            <GoalCard
              key={goal.id}
              goal={goal}
              onEdit={openEdit}
              onDelete={(target) => {
                setDeleteError(null);
                setDeletingGoal(target);
              }}
            />
          ))}
        </div>
      )}

      <GoalFormDialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        goal={editingGoal}
      />

      <ConfirmDialog
        open={Boolean(deletingGoal)}
        onClose={() => {
          setDeletingGoal(null);
          setDeleteError(null);
        }}
        onConfirm={() => {
          if (deletingGoal) deleteMutation.mutate(deletingGoal.id);
        }}
        title={t("Delete goal")}
        description={
          deletingGoal
            ? `${t("Delete")} "${deletingGoal.title}"? ${t("Its milestones will also be deleted. Linked tasks and tracked time entries are kept but become unlinked from this goal.")}`
            : ""
        }
        confirmLabel={t("Delete goal")}
        isPending={deleteMutation.isPending}
        error={deleteError}
      />
    </div>
  );
}
