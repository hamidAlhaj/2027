import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Circle,
  CircleCheck,
  Clock3,
  ListChecks,
  Milestone,
  RefreshCw,
  Target,
  Timer,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Button } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import {
  TaskPriorityBadge,
  TaskStatusBadge,
} from "../../components/ui/EntityBadges";
import { PageHeader } from "../../components/ui/PageHeader";
import { ProgressBar } from "../../components/ui/ProgressBar";
import { EmptyState, ErrorState } from "../../components/ui/States";
import { useI18n } from "../i18n/I18nContext";
import {
  formatDateOnly,
  formatDateTime,
  formatMinutes,
} from "../../lib/dates";
import { getApiErrorMessage } from "../../services/api/client";
import { getDashboard } from "../../services/api/dashboard";
import { queryKeys } from "../../services/api/queryKeys";
import type {
  DashboardSummary,
  DashboardTimeTracking,
  TaskStatusCount,
  UpcomingMilestone,
  UpcomingTask,
} from "../../types/api";

function isEmptyDashboard(data: DashboardSummary): boolean {
  const { overview, timeTracking, upcomingTasks, upcomingMilestones } = data;

  return (
    overview.totalGoals === 0 &&
    overview.totalMilestones === 0 &&
    overview.totalTasks === 0 &&
    upcomingTasks.length === 0 &&
    upcomingMilestones.length === 0 &&
    timeTracking.totalMinutes === 0 &&
    timeTracking.activeEntry === null
  );
}

function StatCard({
  label,
  icon: Icon,
  value,
  detail,
  linkTo,
  children,
}: {
  label: string;
  icon: LucideIcon;
  value: ReactNode;
  detail: string;
  linkTo: string;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <article className="flex flex-col rounded-xl border border-border bg-surface p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-text-secondary">{label}</p>
        <span className="rounded-lg bg-surface-muted p-2 text-text-secondary">
          <Icon size={18} />
        </span>
      </div>

      <div className="mt-3 text-3xl font-semibold tracking-tight text-text-primary tabular-nums">
        {value}
      </div>

      {children}

      <div className="mt-3 flex items-center justify-between gap-2 text-sm">
        <span className="text-text-muted">{detail}</span>
        <Link
          to={linkTo}
          aria-label={`View ${label.toLowerCase()}`}
          className="inline-flex shrink-0 items-center gap-1 font-semibold text-brand hover:text-brand-hover hover:underline"
        >
          {t("View")}
          <ArrowRight size={14} className="rtl:rotate-180" />
        </Link>
      </div>
    </article>
  );
}

function OverviewCards({ data }: { data: DashboardSummary }) {
  const { t } = useI18n();
  const { overview, timeTracking } = data;
  const completionRate = Math.min(
    100,
    Math.max(0, overview.completionRate),
  );

  return (
    <section
      aria-label={t("Overview")}
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      <StatCard
        label={t("Goals")}
        icon={Target}
        value={overview.totalGoals}
        detail={t("Total goals")}
        linkTo="/goals"
      />

      <StatCard
        label={t("Milestones")}
        icon={Milestone}
        value={overview.totalMilestones}
        detail={t("Total milestones")}
        linkTo="/goals"
      />

      <StatCard
        label={t("Tasks")}
        icon={ListChecks}
        value={
          <>
            {overview.completedTasks}
            <span className="text-lg font-medium text-text-muted">
              {" "}
              / {overview.totalTasks}
            </span>
          </>
        }
        detail={`${overview.completionRate}% ${t("complete")}`}
        linkTo="/tasks/daily"
      >
        <ProgressBar
          className="mt-3"
          value={completionRate}
          max={100}
          label={t("Task completion rate")}
          tone="brand"
        />
      </StatCard>

      <StatCard
        label={t("Tracked time")}
        icon={Clock3}
        value={formatMinutes(timeTracking.totalMinutes)}
        detail={`${formatMinutes(timeTracking.loggedMinutes)} ${t("logged")}`}
        linkTo="/time-tracking"
      />
    </section>
  );
}

function UpcomingTasksCard({ tasks }: { tasks: UpcomingTask[] }) {
  const { t } = useI18n();
  return (
    <Card>
      <CardHeader
        title={t("Upcoming tasks")}
        icon={<CalendarDays size={16} />}
        action={
          <Link
            to="/tasks/daily"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-hover hover:underline"
          >
            {t("View all")}
            <ArrowRight size={14} className="rtl:rotate-180" />
          </Link>
        }
      />

      {tasks.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-text-secondary">
          {t("No upcoming tasks with a due date.")}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {tasks.map((task) => (
            <li key={task.id}>
              <Link
                to="/tasks/daily"
                className="flex flex-col gap-2 px-5 py-3.5 transition hover:bg-surface-hover sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-text-primary">
                    {task.title}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-text-secondary tabular-nums">
                    <CalendarDays size={13} />
                    {formatDateOnly(task.dueDate)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <TaskPriorityBadge priority={task.priority} />
                  <TaskStatusBadge status={task.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function UpcomingMilestonesCard({
  milestones,
}: {
  milestones: UpcomingMilestone[];
}) {
  const { t } = useI18n();
  return (
    <Card>
      <CardHeader
        title={t("Upcoming milestones")}
        icon={<Milestone size={16} />}
        action={
          <Link
            to="/goals"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-hover hover:underline"
          >
            {t("View goals")}
            <ArrowRight size={14} className="rtl:rotate-180" />
          </Link>
        }
      />

      {milestones.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-text-secondary">
          {t("No upcoming milestones.")}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {milestones.map((milestone) => (
            <li key={milestone.id}>
              <Link
                to={`/goals/${milestone.goal.id}`}
                className="flex flex-col gap-2 px-5 py-3.5 transition hover:bg-surface-hover sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-text-primary">
                    {milestone.title}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-text-secondary">
                    <Target size={13} />
                    {milestone.goal.title}
                  </p>
                </div>
                <p className="flex shrink-0 items-center gap-1.5 text-xs text-text-secondary tabular-nums">
                  <CalendarDays size={13} />
                  {formatDateOnly(milestone.dueDate)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function TaskStatusCard({
  totalTasks,
  tasksByStatus,
}: {
  totalTasks: number;
  tasksByStatus: TaskStatusCount[];
}) {
  const { t } = useI18n();
  const counts = new Map(
    tasksByStatus.map((item) => [item.status, item.count]),
  );
  const completedCount = counts.get("DONE") ?? 0;
  const notCompletedCount = Math.max(0, totalTasks - completedCount);

  return (
    <Card>
      <CardHeader
        title={t("Task status")}
        icon={<ListChecks size={16} />}
        action={
          <span className="text-xs font-medium text-text-muted tabular-nums">
            {totalTasks} {t("total")}
          </span>
        }
      />

      <div className="p-5">
        {totalTasks === 0 ? (
          <p className="text-sm text-text-secondary">
            {t("No tasks yet. Add tasks to see their status breakdown.")}
          </p>
        ) : (
          <ul className="space-y-3">
            <li className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm text-text-secondary">
                <Circle size={15} className="text-text-muted" />
                {t("Not completed")}
              </span>
              <span className="text-sm font-semibold text-text-primary tabular-nums">
                {notCompletedCount}
              </span>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm text-text-secondary">
                <CircleCheck size={15} className="text-success" />
                {t("Completed")}
              </span>
              <span className="text-sm font-semibold text-text-primary tabular-nums">
                {completedCount}
              </span>
            </li>
          </ul>
        )}
      </div>
    </Card>
  );
}

function TimeTrackingCard({
  timeTracking,
}: {
  timeTracking: DashboardTimeTracking;
}) {
  const { t } = useI18n();
  const { loggedMinutes, activeMinutes, totalMinutes, activeEntry } =
    timeTracking;

  return (
    <Card>
      <CardHeader
        title={t("Time tracking")}
        icon={<Timer size={16} />}
        action={
          <Link
            to="/time-tracking"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-hover hover:underline"
          >
            {t("Open")}
            <ArrowRight size={14} className="rtl:rotate-180" />
          </Link>
        }
      />

      <div className="space-y-4 p-5">
        <dl className="space-y-3">
          <div className="flex items-center justify-between gap-3 text-sm">
            <dt className="text-text-secondary">{t("Logged time")}</dt>
            <dd className="font-semibold tabular-nums text-text-primary">
              {formatMinutes(loggedMinutes)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <dt className="text-text-secondary">{t("Active timer")}</dt>
            <dd className="font-semibold tabular-nums text-text-primary">
              {formatMinutes(activeMinutes)}
            </dd>
          </div>
          {timeTracking.todayMinutes !== undefined ? (
            <div className="flex items-center justify-between gap-3 text-sm">
              <dt className="text-text-secondary">{t("Today's time")}</dt>
              <dd className="font-semibold tabular-nums text-text-primary">
                {formatMinutes(timeTracking.todayMinutes)}
              </dd>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-sm">
            <dt className="font-medium text-text-primary">{t("Total tracked")}</dt>
            <dd className="font-semibold tabular-nums text-text-primary">
              {formatMinutes(totalMinutes)}
            </dd>
          </div>
        </dl>

        {activeEntry ? (
          <div
            className={`rounded-lg border p-3 ${
              activeEntry.pausedAt
                ? "border-warning/30 bg-warning-soft/40"
                : "border-brand/30 bg-brand-soft"
            }`}
          >
            <p
              className={`flex items-center gap-2 text-xs font-semibold uppercase tracking-wide ${
                activeEntry.pausedAt ? "text-warning" : "text-brand"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  activeEntry.pausedAt ? "bg-warning" : "bg-brand"
                }`}
              />
              {activeEntry.pausedAt ? t("Paused") : t("Timer running")}
            </p>
            <p className="mt-1.5 text-sm font-medium text-text-primary">
              {activeEntry.goal?.title ?? activeEntry.task?.title ?? t("Unassigned time entry")}
            </p>
            <p className="mt-1 text-xs text-text-secondary tabular-nums">
              {t("Started")} {formatDateTime(activeEntry.startAt)}
            </p>
          </div>
        ) : (
          <p className="text-sm text-text-secondary">
            {loggedMinutes > 0
              ? t("No timer is currently running.")
              : t("No time has been tracked yet.")}
          </p>
        )}
      </div>
    </Card>
  );
}

function DashboardLoading() {
  const { t } = useI18n();
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">{t("Loading dashboard...")}</span>

      <div>
        <div className="h-8 w-40 animate-pulse rounded bg-surface-muted" />
        <div className="mt-2 h-4 w-64 max-w-full animate-pulse rounded bg-surface-muted" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-36 animate-pulse rounded-xl border border-border bg-surface"
          />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="h-64 animate-pulse rounded-xl border border-border bg-surface" />
          <div className="h-64 animate-pulse rounded-xl border border-border bg-surface" />
        </div>
        <div className="space-y-6">
          <div className="h-52 animate-pulse rounded-xl border border-border bg-surface" />
          <div className="h-64 animate-pulse rounded-xl border border-border bg-surface" />
        </div>
      </div>
    </div>
  );
}

export function DashboardContent({
  embedded = false,
}: {
  embedded?: boolean;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: getDashboard,
  });

  if (isPending) {
    return <DashboardLoading />;
  }

  if (isError) {
    return (
      <div className="space-y-6">
        {!embedded ? (
          <Link
            to="/settings"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft size={16} className="rtl:rotate-180" />
            {t("Back to Settings")}
          </Link>
        ) : null}
        {!embedded ? (
          <PageHeader
            title={t("Dashboard")}
            description={t("Live summary of your productivity plan.")}
          />
        ) : null}
        <ErrorState
          title={t("Unable to load dashboard")}
          message={getApiErrorMessage(error)}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      </div>
    );
  }

  const isEmpty = isEmptyDashboard(data);

  const refreshButton = (
    <Button
      variant="secondary"
      onClick={() => void refetch()}
      disabled={isFetching}
    >
      <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
      {isFetching ? t("Refreshing...") : t("Refresh")}
    </Button>
  );

  const body = isEmpty ? (
    <EmptyState
      icon={ListChecks}
      title={t("Your planner is ready")}
      description={t("No goals, tasks, milestones or time entries yet. Start by creating a goal or a task, and this dashboard will show your real progress.")}
      action={
        <>
          <Button onClick={() => navigate("/goals")}>
            {t("Go to Goals")}
            <ArrowRight size={16} className="rtl:rotate-180" />
          </Button>
          <Button variant="secondary" onClick={() => navigate("/tasks/daily")}>
            {t("Go to Tasks")}
          </Button>
        </>
      }
    />
  ) : (
    <>
      <OverviewCards data={data} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <UpcomingTasksCard tasks={data.upcomingTasks} />
          <UpcomingMilestonesCard milestones={data.upcomingMilestones} />
        </div>

        <div className="space-y-6">
          <TaskStatusCard
            totalTasks={data.overview.totalTasks}
            tasksByStatus={data.tasksByStatus}
          />
          <TimeTrackingCard timeTracking={data.timeTracking} />
        </div>
      </div>
    </>
  );

  if (embedded) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-text-secondary">
            {t("Live summary of your productivity plan.")}
          </p>
          {refreshButton}
        </div>
        {body}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        to="/settings"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-text-secondary hover:text-text-primary"
      >
        <ArrowLeft size={16} className="rtl:rotate-180" />
        {t("Back to Settings")}
      </Link>
      <PageHeader
        title={t("Dashboard")}
        description={t("Live summary of your productivity plan.")}
        actions={refreshButton}
      />
      {body}
    </div>
  );
}

export default function DashboardPage() {
  return <DashboardContent />;
}
