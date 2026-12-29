import {
  GOAL_STATUS_OPTIONS,
  SCHEDULE_STATUS_OPTIONS,
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
} from "../../lib/constants";
import type {
  GoalStatus,
  ScheduleStatus,
  TaskPriority,
  TaskStatus,
} from "../../types/api";
import { Badge } from "./Badge";
import { useI18n } from "../../features/i18n/I18nContext";

export function GoalStatusBadge({ status }: { status: GoalStatus }) {
  const option = GOAL_STATUS_OPTIONS.find((item) => item.value === status);
  const { t } = useI18n();
  return <Badge tone={option?.tone ?? "neutral"}>{t(option?.label ?? status)}</Badge>;
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const option = TASK_STATUS_OPTIONS.find((item) => item.value === status);
  const { t } = useI18n();
  return <Badge tone={option?.tone ?? "neutral"}>{t(option?.label ?? status)}</Badge>;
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
