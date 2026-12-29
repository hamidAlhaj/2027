import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  Circle,
  CircleCheck,
  CircleDot,
  CircleX,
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
import { TASK_STATUS_LABELS } from "../../lib/constants";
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
  TaskStatus,
  TaskStatusCount,
  UpcomingMilestone,
  UpcomingTask,
} from "../../types/api";

const TASK_STATUS_ORDER: TaskStatus[] = [
  "TODO",
  "IN_PROGRESS",
  "DONE",
  "CANCELLED",
];

const TASK_STATUS_META: Record<
  TaskStatus,
  { icon: LucideIcon; tone: string }
> = {
  TODO: { icon: Circle, tone: "text-text-muted" },
  IN_PROGRESS: { icon: CircleDot, tone: "text-info" },
  DONE: { icon: CircleCheck, tone: "text-success" },
  CANCELLED: { icon: CircleX, tone: "text-text-muted" },
};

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
          View
          <ArrowRight size={14} />
        </Link>
      </div>
    </article>
  );
}

function OverviewCards({ data }: { data: DashboardSummary }) {
  const { overview, timeTracking } = data;
  const completionRate = Math.min(
    100,
    Math.max(0, overview.completionRate),
  );

  return (
    <section
      aria-label="Overview"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      <StatCard
        label="Goals"
        icon={Target}
        value={overview.totalGoals}
        detail="Total goals"
        linkTo="/goals"
      />

      <StatCard
        label="Milestones"
        icon={Milestone}
        value={overview.totalMilestones}
        detail="Total milestones"
        linkTo="/goals"
      />

      <StatCard
        label="Tasks"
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
        detail={`${overview.completionRate}% complete`}
        linkTo="/tasks"
      >
        <ProgressBar
          className="mt-3"
          value={completionRate}
          max={100}
          label="Task completion rate"
          tone="brand"
        />
      </StatCard>

      <StatCard
        label="Tracked time"
        icon={Clock3}
        value={formatMinutes(timeTracking.totalMinutes)}
        detail={`${formatMinutes(timeTracking.loggedMinutes)} logged`}
        linkTo="/time-tracking"
      />
    </section>
  );
}

function UpcomingTasksCard({ tasks }: { tasks: UpcomingTask[] }) {
  return (
    <Card>
      <CardHeader
        title="Upcoming tasks"
        icon={<CalendarDays size={16} />}
        action={
          <Link
            to="/tasks"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-hover hover:underline"
          >
            View all
            <ArrowRight size={14} />
          </Link>
        }
      />

      {tasks.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-text-secondary">
          No upcoming tasks with a due date.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {tasks.map((task) => (
            <li key={task.id}>
              <Link
                to="/tasks"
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
  return (
    <Card>
      <CardHeader
        title="Upcoming milestones"
        icon={<Milestone size={16} />}
        action={
          <Link
            to="/goals"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-hover hover:underline"
          >
            View goals
            <ArrowRight size={14} />
          </Link>
        }
      />

      {milestones.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-text-secondary">
          No upcoming milestones.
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
  const counts = new Map(
    tasksByStatus.map((item) => [item.status, item.count]),
  );

  return (
    <Card>
      <CardHeader
        title="Task status"
        icon={<ListChecks size={16} />}
        action={
          <span className="text-xs font-medium text-text-muted tabular-nums">
            {totalTasks} total
          </span>
        }
      />

      <div className="p-5">
        {totalTasks === 0 ? (
          <p className="text-sm text-text-secondary">
            No tasks yet. Add tasks to see their status breakdown.
          </p>
        ) : (
          <ul className="space-y-3">
            {TASK_STATUS_ORDER.map((status) => {
              const meta = TASK_STATUS_META[status];
              const StatusIcon = meta.icon;
              const count = counts.get(status) ?? 0;

              return (
                <li
                  key={status}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="flex items-center gap-2 text-sm text-text-secondary">
                    <StatusIcon size={15} className={meta.tone} />
                    {TASK_STATUS_LABELS[status]}
                  </span>
                  <span className="text-sm font-semibold text-text-primary tabular-nums">
                    {count}
                  </span>
                </li>
              );
            })}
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
  const { loggedMinutes, activeMinutes, totalMinutes, activeEntry } =
    timeTracking;

  return (
    <Card>
      <CardHeader
        title="Time tracking"
        icon={<Timer size={16} />}
        action={
          <Link
            to="/time-tracking"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand-hover hover:underline"
          >
            Open
            <ArrowRight size={14} />
          </Link>
        }
      />

      <div className="space-y-4 p-5">
        <dl className="space-y-3">
          <div className="flex items-center justify-between gap-3 text-sm">
            <dt className="text-text-secondary">Logged time</dt>
            <dd className="font-semibold tabular-nums text-text-primary">
              {formatMinutes(loggedMinutes)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <dt className="text-text-secondary">Active timer</dt>
            <dd className="font-semibold tabular-nums text-text-primary">
              {formatMinutes(activeMinutes)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-sm">
            <dt className="font-medium text-text-primary">Total tracked</dt>
            <dd className="font-semibold tabular-nums text-text-primary">
              {formatMinutes(totalMinutes)}
            </dd>
          </div>
        </dl>

        {activeEntry ? (
          <div className="rounded-lg border border-brand/30 bg-brand-soft p-3">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand">
              <span className="h-2 w-2 rounded-full bg-brand" />
              Timer running
            </p>
            <p className="mt-1.5 text-sm font-medium text-text-primary">
              {activeEntry.task
                ? activeEntry.task.title
                : "Unassigned time entry"}
            </p>
            <p className="mt-1 text-xs text-text-secondary tabular-nums">
              Started {formatDateTime(activeEntry.startAt)}
            </p>
          </div>
        ) : (
          <p className="text-sm text-text-secondary">
            {loggedMinutes > 0
              ? "No timer is currently running."
              : "No time has been tracked yet."}
          </p>
        )}
      </div>
    </Card>
  );
}

function DashboardLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading dashboard...</span>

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

export default function DashboardPage() {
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
        <PageHeader
          title="Dashboard"
          description="Live summary of your productivity plan."
        />
        <ErrorState
          title="Unable to load dashboard"
          message={getApiErrorMessage(error)}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      </div>
    );
  }

  const isEmpty = isEmptyDashboard(data);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description={`Live summary of your ${data.year} productivity plan.`}
        actions={
          <Button
            variant="secondary"
            onClick={() => void refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              size={16}
              className={isFetching ? "animate-spin" : ""}
            />
            {isFetching ? "Refreshing..." : "Refresh"}
          </Button>
        }
      />

      {isEmpty ? (
        <EmptyState
          icon={ListChecks}
          title="Your planner is ready"
          description="No goals, tasks, milestones or time entries yet. Start by creating a goal or a task, and this dashboard will show your real progress."
          action={
            <>
              <Button onClick={() => navigate("/goals")}>
                Go to Goals
                <ArrowRight size={16} />
              </Button>
              <Button variant="secondary" onClick={() => navigate("/tasks")}>
                Go to Tasks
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
      )}
    </div>
  );
}
