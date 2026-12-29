import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { format, isValid, parseISO } from "date-fns";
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
  TriangleExclamationPoint,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { getApiErrorMessage } from "../../services/api/client";
import { getDashboard } from "../../services/api/dashboard";
import type {
  DashboardSummary,
  DashboardTimeTracking,
  TaskPriority,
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
  { label: string; icon: LucideIcon; tone: string; badge: string }
> = {
  TODO: {
    label: "To do",
    icon: Circle,
    tone: "text-slate-500",
    badge: "bg-slate-100 text-slate-700",
  },
  IN_PROGRESS: {
    label: "In progress",
    icon: CircleDot,
    tone: "text-blue-600",
    badge: "bg-blue-50 text-blue-700",
  },
  DONE: {
    label: "Done",
    icon: CircleCheck,
    tone: "text-emerald-600",
    badge: "bg-emerald-50 text-emerald-700",
  },
  CANCELLED: {
    label: "Cancelled",
    icon: CircleX,
    tone: "text-slate-400",
    badge: "bg-slate-100 text-slate-500",
  },
};

const TASK_PRIORITY_META: Record<
  TaskPriority,
  { label: string; badge: string }
> = {
  LOW: { label: "Low", badge: "bg-slate-100 text-slate-600" },
  MEDIUM: { label: "Medium", badge: "bg-sky-50 text-sky-700" },
  HIGH: { label: "High", badge: "bg-amber-50 text-amber-700" },
  URGENT: { label: "Urgent", badge: "bg-red-50 text-red-700" },
};

function formatDate(value: string): string {
  const date = parseISO(value);
  return isValid(date) ? format(date, "MMM d, yyyy") : "Date unavailable";
}

function formatDateTime(value: string): string {
  const date = parseISO(value);
  return isValid(date)
    ? format(date, "MMM d, yyyy 'at' h:mm a")
    : "Date unavailable";
}

function formatMinutes(minutes: number): string {
  const safeMinutes = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safeMinutes / 60);
  const remainingMinutes = safeMinutes % 60;

  if (hours === 0) {
    return `${remainingMinutes}m`;
  }

  if (remainingMinutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${remainingMinutes}m`;
}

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
    <article className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className="rounded-lg bg-slate-100 p-2 text-slate-600">
          <Icon size={18} />
        </span>
      </div>

      <div className="mt-3 text-3xl font-semibold tracking-tight text-slate-900">
        {value}
      </div>

      {children}

      <div className="mt-3 flex items-center justify-between gap-2 text-sm">
        <span className="text-slate-500">{detail}</span>
        <Link
          to={linkTo}
          aria-label={`View ${label.toLowerCase()}`}
          className="inline-flex shrink-0 items-center gap-1 font-medium text-slate-700 hover:text-slate-900"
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
            <span className="text-lg font-medium text-slate-400">
              {" "}
              / {overview.totalTasks}
            </span>
          </>
        }
        detail={`${overview.completionRate}% complete`}
        linkTo="/tasks"
      >
        <div
          className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-label="Task completion rate"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={overview.completionRate}
        >
          <div
            className="h-full rounded-full bg-emerald-500"
            style={{ width: `${completionRate}%` }}
          />
        </div>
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
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-slate-100 p-1.5 text-slate-600">
            <CalendarDays size={16} />
          </span>
          <h3 className="text-base font-semibold text-slate-900">
            Upcoming tasks
          </h3>
        </div>
        <Link
          to="/tasks"
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          View all
          <ArrowRight size={14} />
        </Link>
      </div>

      {tasks.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-slate-500">
          No upcoming tasks with a due date.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {tasks.map((task) => (
            <li key={task.id}>
              <Link
                to="/tasks"
                className="flex flex-col gap-2 px-5 py-3.5 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {task.title}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <CalendarDays size={13} />
                    {formatDate(task.dueDate)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${TASK_PRIORITY_META[task.priority].badge}`}
                  >
                    {TASK_PRIORITY_META[task.priority].label}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-medium ${TASK_STATUS_META[task.status].badge}`}
                  >
                    {TASK_STATUS_META[task.status].label}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function UpcomingMilestonesCard({
  milestones,
}: {
  milestones: UpcomingMilestone[];
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-slate-100 p-1.5 text-slate-600">
            <Milestone size={16} />
          </span>
          <h3 className="text-base font-semibold text-slate-900">
            Upcoming milestones
          </h3>
        </div>
        <Link
          to="/goals"
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          View goals
          <ArrowRight size={14} />
        </Link>
      </div>

      {milestones.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-slate-500">
          No upcoming milestones.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {milestones.map((milestone) => (
            <li key={milestone.id}>
              <Link
                to="/goals"
                className="flex flex-col gap-2 px-5 py-3.5 transition hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {milestone.title}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 truncate text-xs text-slate-500">
                    <Target size={13} />
                    {milestone.goal.title}
                  </p>
                </div>
                <p className="flex shrink-0 items-center gap-1.5 text-xs text-slate-500">
                  <CalendarDays size={13} />
                  {formatDate(milestone.dueDate)}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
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
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-slate-100 p-1.5 text-slate-600">
            <ListChecks size={16} />
          </span>
          <h3 className="text-base font-semibold text-slate-900">
            Task status
          </h3>
        </div>
        <span className="text-xs font-medium text-slate-400">
          {totalTasks} total
        </span>
      </div>

      <div className="p-5">
        {totalTasks === 0 ? (
          <p className="text-sm text-slate-500">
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
                  <span className="flex items-center gap-2 text-sm text-slate-600">
                    <StatusIcon size={15} className={meta.tone} />
                    {meta.label}
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {count}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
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
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-2">
          <span className="rounded-lg bg-slate-100 p-1.5 text-slate-600">
            <Timer size={16} />
          </span>
          <h3 className="text-base font-semibold text-slate-900">
            Time tracking
          </h3>
        </div>
        <Link
          to="/time-tracking"
          className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          Open
          <ArrowRight size={14} />
        </Link>
      </div>

      <div className="space-y-4 p-5">
        <dl className="space-y-3">
          <div className="flex items-center justify-between gap-3 text-sm">
            <dt className="text-slate-500">Logged time</dt>
            <dd className="font-semibold text-slate-900">
              {formatMinutes(loggedMinutes)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 text-sm">
            <dt className="text-slate-500">Active timer</dt>
            <dd className="font-semibold text-slate-900">
              {formatMinutes(activeMinutes)}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm">
            <dt className="font-medium text-slate-700">Total tracked</dt>
            <dd className="font-semibold text-slate-900">
              {formatMinutes(totalMinutes)}
            </dd>
          </div>
        </dl>

        {activeEntry ? (
          <div className="rounded-lg border border-blue-100 bg-blue-50 p-3">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-blue-700">
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              Timer running
            </p>
            <p className="mt-1.5 text-sm font-medium text-slate-900">
              {activeEntry.task
                ? activeEntry.task.title
                : "Unassigned time entry"}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Started {formatDateTime(activeEntry.startAt)}
            </p>
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            {loggedMinutes > 0
              ? "No timer is currently running."
              : "No time has been tracked yet."}
          </p>
        )}
      </div>
    </section>
  );
}

function DashboardLoading() {
  return (
    <div
      className="mx-auto max-w-7xl space-y-6"
      role="status"
      aria-live="polite"
    >
      <span className="sr-only">Loading dashboard...</span>

      <div>
        <div className="h-8 w-40 animate-pulse rounded bg-slate-200" />
        <div className="mt-2 h-4 w-64 max-w-full animate-pulse rounded bg-slate-200" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white"
          />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
        <div className="space-y-6">
          <div className="h-52 animate-pulse rounded-xl border border-slate-200 bg-white" />
          <div className="h-64 animate-pulse rounded-xl border border-slate-200 bg-white" />
        </div>
      </div>
    </div>
  );
}

function DashboardError({
  message,
  isRetrying,
  onRetry,
}: {
  message: string;
  isRetrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="mx-auto max-w-7xl">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight">Dashboard</h2>
        <p className="mt-1 text-sm text-slate-500">
          Live summary of your productivity plan.
        </p>
      </div>

      <section
        role="alert"
        className="mt-6 rounded-xl border border-red-200 bg-white p-8 text-center shadow-sm"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <TriangleExclamationPoint size={22} />
        </div>
        <h3 className="mt-4 text-lg font-semibold text-slate-900">
          Unable to load dashboard
        </h3>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
          {message}
        </p>
        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw size={16} className={isRetrying ? "animate-spin" : ""} />
          {isRetrying ? "Retrying..." : "Retry"}
        </button>
      </section>
    </div>
  );
}

export default function DashboardPage() {
  const { data, isPending, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["dashboard"],
    queryFn: getDashboard,
  });

  if (isPending) {
    return <DashboardLoading />;
  }

  if (isError) {
    return (
      <DashboardError
        message={getApiErrorMessage(error)}
        isRetrying={isFetching}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  const isEmpty = isEmptyDashboard(data);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Dashboard</h2>
          <p className="mt-1 text-sm text-slate-500">
            Live summary of your {data.year} productivity plan.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void refetch();
          }}
          disabled={isFetching}
          className="inline-flex w-fit items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw size={16} className={isFetching ? "animate-spin" : ""} />
          {isFetching ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {isEmpty ? (
        <section className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <ListChecks size={22} />
          </div>
          <h3 className="mt-4 text-lg font-semibold text-slate-900">
            Your planner is ready
          </h3>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
            No goals, tasks, milestones or time entries yet. Start by creating
            a goal or a task, and this dashboard will show your real progress.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link
              to="/goals"
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-800"
            >
              Go to Goals
              <ArrowRight size={16} />
            </Link>
            <Link
              to="/tasks"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Go to Tasks
            </Link>
          </div>
        </section>
      ) : (
        <>
          <OverviewCards data={data} />

          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6 lg:col-span-2">
              <UpcomingTasksCard tasks={data.upcomingTasks} />
              <UpcomingMilestonesCard
                milestones={data.upcomingMilestones}
              />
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
