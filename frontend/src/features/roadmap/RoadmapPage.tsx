import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  ListChecks,
  Map as MapIcon,
  Milestone as MilestoneIcon,
  Target,
} from "lucide-react";

import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import {
  GoalPeriodBadge,
  GoalStatusBadge,
  TaskPriorityBadge,
  TaskStatusBadge,
} from "../../components/ui/EntityBadges";
import { Select } from "../../components/ui/Form";
import { PageHeader } from "../../components/ui/PageHeader";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/States";
import {
  formatDateOnly,
  formatHours,
  parseDateOnly,
  toDateInputValue,
} from "../../lib/dates";
import { GOAL_STATUS_OPTIONS } from "../../lib/constants";
import { useI18n } from "../i18n/I18nContext";
import { getApiErrorMessage } from "../../services/api/client";
import { getRoadmap } from "../../services/api/goals";
import { queryKeys } from "../../services/api/queryKeys";
import type {
  GoalStatus,
  RoadmapGoal,
  RoadmapMilestone,
} from "../../types/api";

type MilestoneStateFilter = "all" | "upcoming" | "overdue" | "completed";
type ViewMode = "goals" | "timeline";

interface TimelineItem {
  id: string;
  date: string;
  kind: "goal-start" | "goal-target" | "milestone";
  title: string;
  goal: RoadmapGoal;
  milestone?: RoadmapMilestone;
}

const ARABIC_MONTHS = [
  "كانون الثاني",
  "شباط",
  "آذار",
  "نيسان",
  "أيار",
  "حزيران",
  "تموز",
  "آب",
  "أيلول",
  "تشرين الأول",
  "تشرين الثاني",
  "كانون الأول",
];

function formatMonthLabel(date: Date, isRTL: boolean): string {
  return isRTL
    ? `${ARABIC_MONTHS[date.getMonth()]} ${date.getFullYear()}`
    : format(date, "MMMM yyyy");
}

function formatProgressPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value) || value <= 0) return "0%";
  if (value < 1) return `${Number(value.toFixed(3))}%`;
  return `${Number(value.toFixed(1))}%`;
}

export default function RoadmapPage() {
  const navigate = useNavigate();
  const { t, isRTL } = useI18n();

  const roadmapQuery = useQuery({
    queryKey: queryKeys.roadmap,
    queryFn: getRoadmap,
  });

  const [viewMode, setViewMode] = useState<ViewMode>("goals");
  const [statusFilter, setStatusFilter] = useState<GoalStatus | "ALL">("ALL");
  const [milestoneFilter, setMilestoneFilter] =
    useState<MilestoneStateFilter>("all");

  const header = (
    <PageHeader
      title={t("Roadmap")}
      description={t("Live overview of goals, milestones, linked tasks, dates, progress, and tracked vs remaining hours.")}
      actions={
        <div
          role="group"
          aria-label={t("Roadmap view")}
          className="inline-flex rounded-lg border border-border-strong bg-surface p-0.5 shadow-sm"
        >
          <button
            type="button"
            onClick={() => setViewMode("goals")}
            aria-pressed={viewMode === "goals"}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              viewMode === "goals"
                ? "bg-brand text-on-brand"
                : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
            }`}
          >
            {t("Goals overview")}
          </button>
          <button
            type="button"
            onClick={() => setViewMode("timeline")}
            aria-pressed={viewMode === "timeline"}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
              viewMode === "timeline"
                ? "bg-brand text-on-brand"
                : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
            }`}
          >
            {t("Timeline")}
          </button>
        </div>
      }
    />
  );

  if (roadmapQuery.isPending) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingState label={t("Loading roadmap...")} />
      </div>
    );
  }

  if (roadmapQuery.isError) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorState
          title={t("Unable to load roadmap")}
          message={getApiErrorMessage(roadmapQuery.error)}
          onRetry={() => void roadmapQuery.refetch()}
          isRetrying={roadmapQuery.isFetching}
        />
      </div>
    );
  }

  const { summary, goals } = roadmapQuery.data;

  const matchesMilestoneFilter = (milestone: RoadmapMilestone) => {
    if (milestoneFilter === "upcoming") return milestone.isUpcoming;
    if (milestoneFilter === "overdue") return milestone.isOverdue;
    if (milestoneFilter === "completed") return milestone.isCompleted;
    return true;
  };

  const filteredGoals = goals.filter((goal) => {
    if (statusFilter !== "ALL" && goal.status !== statusFilter) return false;
    if (
      milestoneFilter !== "all" &&
      !goal.milestones.some((m) => matchesMilestoneFilter(m))
    ) {
      return false;
    }
    return true;
  });

  const timelineItems: TimelineItem[] = [];
  for (const goal of filteredGoals) {
    if (milestoneFilter === "all") {
      const start = toDateInputValue(goal.startDate);
      const target = toDateInputValue(goal.targetDate);
      if (start) {
        timelineItems.push({
          id: `start-${goal.id}`,
          date: start,
          kind: "goal-start",
          title: goal.title,
          goal,
        });
      }
      if (target) {
        timelineItems.push({
          id: `target-${goal.id}`,
          date: target,
          kind: "goal-target",
          title: goal.title,
          goal,
        });
      }
    }
    for (const milestone of goal.milestones) {
      if (!matchesMilestoneFilter(milestone)) continue;
      const due = toDateInputValue(milestone.dueDate);
      if (due) {
        timelineItems.push({
          id: `ms-${milestone.id}`,
          date: due,
          kind: "milestone",
          title: milestone.title,
          goal,
          milestone,
        });
      }
    }
  }
  timelineItems.sort(
    (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
  );

  const monthGroups = new Map<string, TimelineItem[]>();
  for (const item of timelineItems) {
    const key = item.date.slice(0, 7);
    const list = monthGroups.get(key) ?? [];
    list.push(item);
    monthGroups.set(key, list);
  }

  return (
    <div className="space-y-6">
      {header}

      <section
        aria-label={t("Roadmap summary")}
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted">
            <Target size={14} />
            {t("Total goals")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-text-primary">
            {summary.totalGoals}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted">
            <CheckCircle2 size={14} className="text-success" />
            {t("Completed milestones")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-text-primary">
            {summary.completedMilestones} / {summary.totalMilestones}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted">
            <CalendarDays size={14} className="text-brand" />
            {t("Upcoming milestones")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-brand">
            {summary.upcomingMilestones}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted">
            <AlertTriangle size={14} className="text-crimson" />
            {t("Overdue milestones")}
          </p>
          <p className="mt-1.5 text-2xl font-semibold tabular-nums text-crimson">
            {summary.overdueMilestones}
          </p>
        </div>
      </section>

      {goals.length === 0 ? (
        <EmptyState
          icon={MapIcon}
          title={t("No roadmap items yet")}
          description={t("Create goals with dates, milestones, and linked tasks to build your live 2027 roadmap.")}
          action={
            <Button onClick={() => navigate("/goals")}>
              {t("Go to Goals")}
              <ArrowRight size={16} className="rtl:rotate-180" />
            </Button>
          }
        />
      ) : (
        <>
          <section
            aria-label={t("Roadmap filters")}
            className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm sm:flex-row sm:flex-wrap sm:items-end sm:justify-between"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="sm:w-48">
                <label
                  htmlFor="roadmap-status"
                  className="mb-1.5 block text-xs font-medium text-text-secondary"
                >
                  {t("Goal status")}
                </label>
                <Select
                  id="roadmap-status"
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
              </div>
              <div className="sm:w-48">
                <label
                  htmlFor="roadmap-milestone-filter"
                  className="mb-1.5 block text-xs font-medium text-text-secondary"
                >
                  {t("Milestone status")}
                </label>
                <Select
                  id="roadmap-milestone-filter"
                  value={milestoneFilter}
                  onChange={(event) =>
                    setMilestoneFilter(
                      event.target.value as MilestoneStateFilter,
                    )
                  }
                >
                  <option value="all">{t("All milestones")}</option>
                  <option value="upcoming">{t("Upcoming")}</option>
                  <option value="overdue">{t("Overdue")}</option>
                  <option value="completed">{t("Completed")}</option>
                </Select>
              </div>
            </div>

            {statusFilter !== "ALL" || milestoneFilter !== "all" ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setStatusFilter("ALL");
                  setMilestoneFilter("all");
                }}
              >
                {t("Clear filters")}
              </Button>
            ) : null}
          </section>

          {filteredGoals.length === 0 ? (
            <EmptyState
              icon={MapIcon}
              title={t("No roadmap items match your filters")}
              description={t("Try changing the goal status or milestone filter.")}
              action={
                <Button
                  variant="secondary"
                  onClick={() => {
                    setStatusFilter("ALL");
                    setMilestoneFilter("all");
                  }}
                >
                  {t("Clear filters")}
                </Button>
              }
            />
          ) : viewMode === "goals" ? (
            <div className="space-y-5">
              {filteredGoals.map((goal) => {
                const hasTarget = goal.targetMinutes !== null;
                const exceeded =
                  hasTarget && goal.loggedMinutes > (goal.targetMinutes ?? 0);
                const visibleMilestones =
                  milestoneFilter === "all"
                    ? goal.milestones
                    : goal.milestones.filter(matchesMilestoneFilter);

                return (
                  <article
                    key={goal.id}
                    className="rounded-xl border border-border bg-surface p-5 shadow-sm"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <GoalStatusBadge status={goal.status} />
                          <GoalPeriodBadge period={goal.period} />
                          {goal.milestoneSummary.overdue > 0 ? (
                            <Badge tone="danger">
                              {goal.milestoneSummary.overdue} {t("overdue")}
                            </Badge>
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
                        <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-text-secondary">
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays size={13} />
                            {formatDateOnly(goal.startDate, t("Not set"))} →{" "}
                            {formatDateOnly(goal.targetDate, t("Not set"))}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <ListChecks size={13} />
                            {goal.taskSummary.completed}/{goal.taskSummary.total}{" "}
                            {t("tasks completed")}
                          </span>
                        </p>
                      </div>

                      <Link
                        to={`/goals/${goal.id}`}
                        className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-brand hover:underline"
                      >
                        {t("View details")}
                        <ArrowRight size={14} className="rtl:rotate-180" />
                      </Link>
                    </div>

                    <div className="mt-4 rounded-lg border border-border bg-surface-muted p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-text-secondary">
                        <span className="inline-flex items-center gap-1.5">
                          <Clock3 size={14} />
                          {t("Time budget")}
                        </span>
                        <span className="tabular-nums">
                          {hasTarget
                            ? `${formatHours(goal.loggedMinutes)} ${t("logged")} · ${
                                exceeded
                                  ? `${t("Exceeded target by")} ${formatHours(
                                      goal.loggedMinutes - (goal.targetMinutes ?? 0),
                                    )}`
                                  : `${formatHours(goal.remainingMinutes)} ${t("remaining")}`
                              } (${formatHours(goal.targetMinutes)})`
                            : `${formatHours(goal.loggedMinutes)} ${t("tracked so far")}`}
                        </span>
                      </div>
                      {hasTarget ? (
                        <>
                          <ProgressBar
                            className="mt-2"
                            value={goal.loggedMinutes}
                            max={goal.targetMinutes ?? 1}
                            label={`${goal.title} ${t("time progress")}`}
                            tone={exceeded ? "crimson" : "brand"}
                          />
                          <p className="mt-1.5 text-xs text-text-muted tabular-nums">
                            {formatProgressPercent(goal.progressPercent)} ·{" "}
                            {t("Timer")}: {formatHours(goal.timerMinutes ?? 0)} ·{" "}
                            {t("Pomodoro")}: {formatHours(goal.pomodoroMinutes ?? 0)} ·{" "}
                            {t("Manual adjustment")}: {formatHours(goal.manualMinutes ?? 0)}
                          </p>
                        </>
                      ) : null}
                    </div>

                    {visibleMilestones.length > 0 ? (
                      <div className="mt-4 space-y-3">
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                          {t("Milestones")} ({visibleMilestones.length})
                        </h4>
                        <ul className="space-y-2.5">
                          {visibleMilestones.map((milestone) => (
                            <li
                              key={milestone.id}
                              className={`rounded-lg border p-3 ${
                                milestone.isOverdue
                                  ? "border-crimson/40 bg-crimson-soft/20"
                                  : "border-border bg-surface"
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <MilestoneIcon size={14} className="text-text-muted" />
                                  <span
                                    className={`text-sm font-semibold ${
                                      milestone.isCompleted
                                        ? "text-text-muted line-through"
                                        : "text-text-primary"
                                    }`}
                                  >
                                    {milestone.title}
                                  </span>
                                  <Badge
                                    tone={
                                      milestone.isCompleted
                                        ? "success"
                                        : milestone.isOverdue
                                          ? "danger"
                                          : milestone.isUpcoming
                                            ? "brand"
                                            : "neutral"
                                    }
                                  >
                                    {milestone.isCompleted
                                      ? t("Completed")
                                      : milestone.isOverdue
                                        ? t("Overdue")
                                        : milestone.isUpcoming
                                          ? t("Upcoming")
                                          : t("No due date")}
                                  </Badge>
                                </div>
                                <span
                                  className={`text-xs tabular-nums ${
                                    milestone.isOverdue
                                      ? "font-semibold text-crimson"
                                      : "text-text-muted"
                                  }`}
                                >
                                  {milestone.dueDate
                                    ? formatDateOnly(milestone.dueDate)
                                    : t("No due date")}
                                </span>
                              </div>

                              {milestone.tasks.length > 0 ? (
                                <ul className="mt-2.5 space-y-1.5 border-t border-border pt-2">
                                  {milestone.tasks.map((task) => (
                                    <li
                                      key={task.id}
                                      className="flex flex-wrap items-center justify-between gap-2 text-xs"
                                    >
                                      <span
                                        className={
                                          task.status === "DONE"
                                            ? "text-text-muted line-through"
                                            : "text-text-primary"
                                        }
                                      >
                                        {task.title}
                                      </span>
                                      <div className="flex items-center gap-1.5">
                                        {task.dueDate ? (
                                          <span className="text-text-muted tabular-nums">
                                            {formatDateOnly(task.dueDate)}
                                          </span>
                                        ) : null}
                                        <TaskPriorityBadge priority={task.priority} />
                                        <TaskStatusBadge status={task.status} />
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {goal.unlinkedTasks.length > 0 ? (
                      <div className="mt-4 space-y-2 border-t border-border pt-3">
                        <h4 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                          {t("Linked tasks")} ({goal.unlinkedTasks.length})
                        </h4>
                        <ul className="divide-y divide-border rounded-lg border border-border">
                          {goal.unlinkedTasks.map((task) => (
                            <li
                              key={task.id}
                              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                            >
                              <span
                                className={
                                  task.status === "DONE"
                                    ? "text-text-muted line-through"
                                    : "text-text-primary"
                                }
                              >
                                {task.title}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {task.dueDate ? (
                                  <span className="text-text-muted tabular-nums">
                                    {formatDateOnly(task.dueDate)}
                                  </span>
                                ) : null}
                                <TaskPriorityBadge priority={task.priority} />
                                <TaskStatusBadge status={task.status} />
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : monthGroups.size === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title={t("No dated roadmap items")}
              description={t("Add start, target, or milestone due dates to view the chronological timeline.")}
            />
          ) : (
            <div className="space-y-7">
              {[...monthGroups.entries()].map(([monthKey, items]) => {
                const monthDate = parseDateOnly(`${monthKey}-01`);
                const monthLabel = monthDate
                  ? formatMonthLabel(monthDate, isRTL)
                  : monthKey;

                return (
                  <section key={monthKey} aria-label={monthLabel}>
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-text-muted">
                      <CalendarDays size={15} />
                      {monthLabel}
                    </h3>
                    <ol className="relative space-y-4 border-s-2 border-border ps-5 sm:ps-6">
                      {items.map((item) => {
                        const isOverdue = Boolean(item.milestone?.isOverdue);
                        const dotClass = item.milestone
                          ? item.milestone.isCompleted
                            ? "bg-success"
                            : isOverdue
                              ? "bg-crimson"
                              : "bg-brand"
                          : item.kind === "goal-target"
                            ? item.goal.status === "COMPLETED"
                              ? "bg-success"
                              : "bg-brand"
                            : "bg-info";

                        return (
                          <li key={item.id} className="relative">
                            <span
                              aria-hidden="true"
                              className={`absolute -start-[1.72rem] top-5 h-3.5 w-3.5 rounded-full ring-4 ring-app-bg sm:-start-[1.97rem] ${dotClass}`}
                            />
                            <Link
                              to={`/goals/${item.goal.id}`}
                              className="block rounded-xl border border-border bg-surface p-4 shadow-sm transition hover:border-brand/60 hover:bg-surface-hover"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge
                                  tone={
                                    item.milestone
                                      ? item.milestone.isCompleted
                                        ? "success"
                                        : isOverdue
                                          ? "danger"
                                          : "warning"
                                      : item.kind === "goal-start"
                                        ? "info"
                                        : "brand"
                                  }
                                >
                                  {item.kind === "milestone"
                                    ? t("Milestone")
                                    : item.kind === "goal-start"
                                      ? t("Goal start")
                                      : t("Goal target")}
                                </Badge>
                                <GoalStatusBadge status={item.goal.status} />
                                {isOverdue ? (
                                  <Badge tone="danger">{t("Overdue")}</Badge>
                                ) : null}
                                <span className="ms-auto text-xs font-medium text-text-muted tabular-nums">
                                  {formatDateOnly(item.date)}
                                </span>
                              </div>
                              <p className="mt-2 text-sm font-semibold text-text-primary">
                                {item.title}
                              </p>
                              <p className="mt-1 text-xs text-text-secondary">
                                {item.goal.title} ·{" "}
                                {item.goal.targetMinutes !== null
                                  ? `${formatHours(item.goal.loggedMinutes)} / ${formatHours(item.goal.targetMinutes)} (${formatHours(item.goal.remainingMinutes)} ${t("remaining")})`
                                  : `${formatHours(item.goal.loggedMinutes)} ${t("tracked so far")}`}
                              </p>
                            </Link>
                          </li>
                        );
                      })}
                    </ol>
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
