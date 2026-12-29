import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueries, useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import {
  ArrowRight,
  CalendarDays,
  Map as MapIcon,
  Milestone as MilestoneIcon,
  Target,
} from "lucide-react";

import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { GoalStatusBadge } from "../../components/ui/EntityBadges";
import { Select } from "../../components/ui/Form";
import { PageHeader } from "../../components/ui/PageHeader";
import { EmptyState, ErrorState, LoadingState } from "../../components/ui/States";
import {
  formatDateOnly,
  isPastDateOnly,
  parseDateOnly,
  toDateInputValue,
} from "../../lib/dates";
import { GOAL_STATUS_OPTIONS } from "../../lib/constants";
import { useI18n } from "../i18n/I18nContext";
import { getApiErrorMessage } from "../../services/api/client";
import { getGoal, getGoals } from "../../services/api/goals";
import { queryKeys } from "../../services/api/queryKeys";
import type {
  Goal,
  GoalStatus,
  Milestone,
} from "../../types/api";

type TimelineKind = "goal-start" | "goal-target" | "milestone";
type TypeFilter = "all" | "goal" | "milestone";

interface TimelineItem {
  id: string;
  date: string;
  kind: TimelineKind;
  label: string;
  title: string;
  goalId: string;
  goalTitle: string;
  goalStatus: GoalStatus;
  isCompleted?: boolean;
}

function itemKindLabel(kind: TimelineKind): string {
  if (kind === "goal-start") return "Goal start";
  if (kind === "goal-target") return "Goal target";
  return "Milestone";
}

function itemTone(kind: TimelineKind, goalStatus: GoalStatus, isCompleted?: boolean) {
  if (kind === "milestone") {
    return isCompleted ? "success" : "warning";
  }
  if (kind === "goal-start") return "info";
  return goalStatus === "COMPLETED" ? "success" : "brand";
}

function itemDotClass(
  kind: TimelineKind,
  goalStatus: GoalStatus,
  isCompleted?: boolean,
  isPast?: boolean,
) {
  if (kind === "milestone") {
    if (isCompleted) return "bg-success";
    return isPast ? "bg-crimson" : "bg-warning";
  }
  if (kind === "goal-target") {
    if (goalStatus === "COMPLETED") return "bg-success";
    return isPast ? "bg-crimson" : "bg-brand";
  }
  return "bg-info";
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

export default function RoadmapPage() {
  const navigate = useNavigate();
  const { t, isRTL } = useI18n();

  const goalsQuery = useQuery({
    queryKey: queryKeys.goals,
    queryFn: getGoals,
  });

  const goals = goalsQuery.data ?? [];

  const detailQueries = useQueries({
    queries: goals.map((goal) => ({
      queryKey: queryKeys.goal(goal.id),
      queryFn: () => getGoal(goal.id),
      enabled: goalsQuery.isSuccess,
    })),
  });

  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<GoalStatus | "ALL">("ALL");

  const isRetrying =
    goalsQuery.isFetching ||
    detailQueries.some((query) => query.isFetching);

  const refetchAll = () => {
    void goalsQuery.refetch();
    for (const query of detailQueries) {
      void query.refetch();
    }
  };

  const header = (
    <PageHeader
      title={t("Roadmap")}
      description={t("A chronological timeline of actual goal start dates, target dates and milestone due dates. Items without dates are listed separately without inventing dates.")}
    />
  );

  if (goalsQuery.isPending) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingState label={t("Loading roadmap...")} />
      </div>
    );
  }

  const goalLoadError = goalsQuery.isError ? goalsQuery.error : null;
  const detailLoadError = detailQueries.find((query) => query.isError)?.error;

  if (goalLoadError || detailLoadError) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorState
          title={t("Unable to load roadmap")}
          message={getApiErrorMessage(goalLoadError ?? detailLoadError)}
          onRetry={refetchAll}
          isRetrying={isRetrying}
        />
      </div>
    );
  }

  const detailsPending =
    goals.length > 0 && detailQueries.some((query) => query.isPending);

  if (detailsPending) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingState label={t("Loading milestones...")} />
      </div>
    );
  }

  const detailByGoalId = new Map<string, Goal & { milestones: Milestone[] }>();
  goals.forEach((goal, index) => {
    const detail = detailQueries[index]?.data;
    if (detail) {
      detailByGoalId.set(goal.id, detail);
    }
  });

  const allDated: TimelineItem[] = [];
  const allUndatedGoals: Goal[] = [];
  const allUndatedMilestones: { milestone: Milestone; goal: Goal }[] = [];

  for (const goal of goals) {
    const start = toDateInputValue(goal.startDate);
    const target = toDateInputValue(goal.targetDate);

    if (start) {
      allDated.push({
        id: `goal-start-${goal.id}`,
        date: start,
        kind: "goal-start",
        label: t(itemKindLabel("goal-start")),
        title: goal.title,
        goalId: goal.id,
        goalTitle: goal.title,
        goalStatus: goal.status,
      });
    }

    if (target) {
      allDated.push({
        id: `goal-target-${goal.id}`,
        date: target,
        kind: "goal-target",
        label: t(itemKindLabel("goal-target")),
        title: goal.title,
        goalId: goal.id,
        goalTitle: goal.title,
        goalStatus: goal.status,
      });
    }

    if (!start && !target) {
      allUndatedGoals.push(goal);
    }

    const milestones = detailByGoalId.get(goal.id)?.milestones ?? [];
    for (const milestone of milestones) {
      const due = toDateInputValue(milestone.dueDate);
      if (due) {
        allDated.push({
          id: `milestone-${milestone.id}`,
          date: due,
          kind: "milestone",
          label: t(itemKindLabel("milestone")),
          title: milestone.title,
          goalId: goal.id,
          goalTitle: goal.title,
          goalStatus: goal.status,
          isCompleted: milestone.isCompleted,
        });
      } else {
        allUndatedMilestones.push({ milestone, goal });
      }
    }
  }

  const matchesFilters = (
    goalStatus: GoalStatus,
    kind: TimelineKind | "goal" | "milestone",
  ) => {
    if (statusFilter !== "ALL" && goalStatus !== statusFilter) return false;
    if (typeFilter === "goal" && kind === "milestone") return false;
    if (
      typeFilter === "milestone" &&
      kind !== "milestone"
    ) {
      return false;
    }
    return true;
  };

  const filteredDated = allDated
    .filter((item) => matchesFilters(item.goalStatus, item.kind))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.kind.localeCompare(b.kind) ||
        a.title.localeCompare(b.title),
    );

  const filteredUndatedGoals = allUndatedGoals.filter((goal) =>
    matchesFilters(goal.status, "goal"),
  );
  const filteredUndatedMilestones = allUndatedMilestones.filter(
    ({ goal }) => matchesFilters(goal.status, "milestone"),
  );

  const hasFilters = typeFilter !== "all" || statusFilter !== "ALL";
  const clearFilters = () => {
    setTypeFilter("all");
    setStatusFilter("ALL");
  };

  const monthGroups = new Map<string, TimelineItem[]>();
  for (const item of filteredDated) {
    const key = item.date.slice(0, 7);
    const list = monthGroups.get(key) ?? [];
    list.push(item);
    monthGroups.set(key, list);
  }

  const totalVisible =
    filteredDated.length +
    filteredUndatedGoals.length +
    filteredUndatedMilestones.length;

  const content =
    goals.length === 0 ? (
      <EmptyState
        icon={MapIcon}
        title={t("No roadmap items yet")}
        description={t("Create goals with start or target dates, or add due dates to milestones, and they will appear here chronologically.")}
        action={
          <Button onClick={() => navigate("/goals")}>
            {t("Go to Goals")}
            <ArrowRight size={16} className={isRTL ? "rotate-180" : undefined} />
          </Button>
        }
      />
    ) : (
      <>
        <section
          aria-label={t("Roadmap filters")}
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm sm:flex-row sm:flex-wrap sm:items-end sm:justify-between"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="sm:w-44">
              <label
                htmlFor="roadmap-type"
                className="mb-1.5 block text-xs font-medium text-text-secondary"
              >
                {t("Item type")}
              </label>
              <Select
                id="roadmap-type"
                value={typeFilter}
                onChange={(event) =>
                  setTypeFilter(event.target.value as TypeFilter)
                }
              >
                <option value="all">{t("Goals and milestones")}</option>
                <option value="goal">{t("Goal dates only")}</option>
                <option value="milestone">{t("Milestones only")}</option>
              </Select>
            </div>

            <div className="sm:w-44">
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
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <p className="text-xs text-text-muted tabular-nums">
              {totalVisible} of{" "}
              {allDated.length +
                allUndatedGoals.length +
                allUndatedMilestones.length}{" "}
              {t("item")}
              {allDated.length +
                allUndatedGoals.length +
                allUndatedMilestones.length ===
              1
                ? ""
                : "s"}{" "}
              {t("shown")}
            </p>
            {hasFilters ? (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                {t("Clear filters")}
              </Button>
            ) : null}
          </div>
        </section>

        {totalVisible === 0 ? (
          <EmptyState
            icon={MapIcon}
            title={t("No roadmap items match your filters")}
            description={t("Try another goal status or item type, or clear the filters to see the full timeline.")}
            action={
              <Button variant="secondary" onClick={clearFilters}>
                {t("Clear filters")}
              </Button>
            }
          />
        ) : (
          <>
            {monthGroups.size > 0 ? (
              <div className="space-y-7">
                {[...monthGroups.entries()].map(([monthKey, items]) => {
                  const monthDate = parseDateOnly(`${monthKey}-01`);
                  const monthLabel = monthDate
                    ? formatMonthLabel(monthDate, isRTL)
                    : monthKey;

                  return (
                    <section key={monthKey} aria-label={`Timeline ${monthLabel}`}>
                      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-text-muted">
                        <CalendarDays size={15} aria-hidden="true" />
                        {monthLabel}
                      </h3>

                      <ol className={`relative space-y-4 border-${isRTL ? "r" : "l"}-2 border-border ${isRTL ? "pr-5 sm:pr-6" : "pl-5 sm:pl-6"}`}>
                        {items.map((item) => {
                          const overdue =
                            !item.isCompleted &&
                            item.goalStatus !== "COMPLETED" &&
                            item.goalStatus !== "ON_HOLD" &&
                            isPastDateOnly(item.date);

                          return (
                            <li key={item.id} className="relative">
                              <span
                                aria-hidden="true"
                                className={`absolute top-5 ${isRTL ? "-right-[1.72rem] sm:-right-[1.97rem]" : "-left-[1.72rem] sm:-left-[1.97rem]"} h-3.5 w-3.5 rounded-full ring-4 ring-app-bg ${itemDotClass(
                                  item.kind,
                                  item.goalStatus,
                                  item.isCompleted,
                                  overdue,
                                )}`}
                              />
                              <Link
                                to={`/goals/${item.goalId}`}
                                className="block rounded-xl border border-border bg-surface p-4 shadow-sm transition hover:border-brand/60 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                              >
                                <div className="flex flex-wrap items-center gap-2">
                                  <Badge
                                    tone={itemTone(
                                      item.kind,
                                      item.goalStatus,
                                      item.isCompleted,
                                    )}
                                  >
                                    {item.kind === "milestone" ? (
                                      <MilestoneIcon size={12} />
                                    ) : (
                                      <Target size={12} />
                                    )}
                                    {item.label}
                                  </Badge>
                                  <GoalStatusBadge status={item.goalStatus} />
                                  {item.kind === "milestone" ? (
                                    <Badge
                                      tone={
                                        item.isCompleted ? "success" : "neutral"
                                      }
                                    >
                                      {item.isCompleted
                                        ? t("Completed")
                                        : t("Not completed")}
                                    </Badge>
                                  ) : null}
                                  {overdue ? (
                                    <span className="text-xs font-semibold text-crimson">
                                      {t("Past due")}
                                    </span>
                                  ) : null}
                                  <span
                                    className={`ml-auto text-xs font-medium tabular-nums ${
                                      overdue
                                        ? "text-crimson"
                                        : "text-text-muted"
                                    }`}
                                  >
                                    {formatDateOnly(item.date)}
                                  </span>
                                </div>

                                <p className="mt-2 break-words text-sm font-semibold text-text-primary">
                                  {item.kind === "milestone"
                                    ? item.title
                                    : item.goalTitle}
                                </p>
                                <p className="mt-1 break-words text-xs text-text-secondary">
                                  {item.kind === "milestone"
                                    ? `Milestone in goal "${item.goalTitle}"`
                                    : item.kind === "goal-start"
                                      ? "Goal start date"
                                      : "Goal target date"}
                                </p>
                                <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand">
                                  {t("Open goal details")}
                                  <ArrowRight size={13} />
                                </span>
                              </Link>
                            </li>
                          );
                        })}
                      </ol>
                    </section>
                  );
                })}
              </div>
            ) : (
              <section className="rounded-xl border border-dashed border-border bg-surface px-5 py-8 text-center">
                <p className="text-sm font-medium text-text-primary">
                  {t("No dated roadmap items")}
                </p>
                <p className="mx-auto mt-1 max-w-md text-sm text-text-secondary">
                  {t("None of the visible goals or milestones have an actual start, target or due date. Undated items are shown below without invented dates.")}
                </p>
              </section>
            )}

            {filteredUndatedGoals.length > 0 ||
            filteredUndatedMilestones.length > 0 ? (
              <section
                aria-label={t("Undated items")}
                className="rounded-xl border border-border bg-surface p-5 shadow-sm"
              >
                <h3 className="text-base font-semibold text-text-primary">
                  {t("Undated items")}
                </h3>
                <p className="mt-1 text-xs text-text-muted">
                  {t("These records have no actual date set. Add dates on the goal details page to place them on the timeline.")}
                </p>

                {filteredUndatedGoals.length > 0 ? (
                  <div className="mt-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                      {t("Goals")}
                    </h4>
                    <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                      {filteredUndatedGoals.map((goal) => (
                        <li key={goal.id}>
                          <Link
                            to={`/goals/${goal.id}`}
                            className="flex flex-col gap-2 px-4 py-3 transition hover:bg-surface-hover sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <p className="break-words text-sm font-medium text-text-primary">
                                {goal.title}
                              </p>
                              <p className="mt-0.5 text-xs text-text-muted">
                                {t("No start or target date")}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <GoalStatusBadge status={goal.status} />
                              <ArrowRight
                                className={isRTL ? "rotate-180" : undefined}
                                size={14}
                                className="text-text-muted"
                                aria-hidden="true"
                              />
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {filteredUndatedMilestones.length > 0 ? (
                  <div className="mt-4">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                      {t("Milestones")}
                    </h4>
                    <ul className="mt-2 divide-y divide-border rounded-lg border border-border">
                      {filteredUndatedMilestones.map(({ milestone, goal }) => (
                        <li key={milestone.id}>
                          <Link
                            to={`/goals/${goal.id}`}
                            className="flex flex-col gap-2 px-4 py-3 transition hover:bg-surface-hover sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="min-w-0">
                              <p className="break-words text-sm font-medium text-text-primary">
                                {milestone.title}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-text-muted">
                                {t("Goal:")} {goal.title} · {t("No due date")}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <Badge
                                tone={
                                  milestone.isCompleted ? "success" : "neutral"
                                }
                              >
                                {milestone.isCompleted
                                  ? t("Completed")
                                  : t("Not completed")}
                              </Badge>
                              <GoalStatusBadge status={goal.status} />
                              <ArrowRight
                                size={14}
                                className="text-text-muted"
                                aria-hidden="true"
                              />
                            </div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>
            ) : null}
          </>
        )}
      </>
    );
  return (
    <div className="space-y-6">
      {header}
      {content}
    </div>
  );
}
