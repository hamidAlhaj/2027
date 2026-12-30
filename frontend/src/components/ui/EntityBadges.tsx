import {
  GOAL_PERIOD_LABELS,
  GOAL_STATUS_OPTIONS,
  SCHEDULE_STATUS_OPTIONS,
  TASK_PRIORITY_OPTIONS,
  TIME_ENTRY_SOURCE_OPTIONS,
} from "../../lib/constants";
import type {
  GoalPeriod,
  GoalStatus,
  ScheduleStatus,
  TaskPriority,
  TaskStatus,
  TimeEntrySource,
} from "../../types/api";
import { Badge } from "./Badge";
import { useI18n } from "../../features/i18n/I18nContext";

export function GoalStatusBadge({ status }: { status: GoalStatus }) {
  const option = GOAL_STATUS_OPTIONS.find((item) => item.value === status);
  const { t } = useI18n();
  return <Badge tone={option?.tone ?? "neutral"}>{t(option?.label ?? status)}</Badge>;
}

export function GoalPeriodBadge({ period }: { period?: GoalPeriod | null }) {
  const { t } = useI18n();
  const label = period ? GOAL_PERIOD_LABELS[period] : "Custom";
  return <Badge tone="neutral">{t(label)}</Badge>;
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const { t } = useI18n();
  const isCompleted = status === "DONE";
  return (
    <Badge tone={isCompleted ? "success" : "neutral"}>
      {t(isCompleted ? "Completed" : "Not completed")}
    </Badge>
  );
}

export function TimeEntrySourceBadge({ source }: { source: TimeEntrySource }) {
  const { t } = useI18n();
  const option = TIME_ENTRY_SOURCE_OPTIONS.find(
    (item) => item.value === source,
  );
  return (
    <Badge tone={option?.tone ?? "neutral"}>
      {t(option?.label ?? source)}
    </Badge>
  );
}

export function TaskPriorityBadge({ priority }: { priority: TaskPriority }) {
  const option = TASK_PRIORITY_OPTIONS.find(
    (item) => item.value === priority,
  );
  const { t } = useI18n();
  return (
    <Badge tone={option?.tone ?? "neutral"}>{t(option?.label ?? priority)}</Badge>
  );
}

export function ScheduleStatusBadge({ status }: { status: ScheduleStatus }) {
  const option = SCHEDULE_STATUS_OPTIONS.find(
    (item) => item.value === status,
  );
  const { t } = useI18n();
  return <Badge tone={option?.tone ?? "neutral"}>{t(option?.label ?? status)}</Badge>;
}
