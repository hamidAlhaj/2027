import type {
  GoalPeriod,
  GoalStatus,
  RecurrenceFrequency,
  ScheduleStatus,
  TaskPriority,
  TaskStatus,
  TimeEntrySource,
} from "../types/api";

export type BadgeTone =
  | "neutral"
  | "brand"
  | "success"
  | "warning"
  | "danger"
  | "info";

export const GOAL_STATUS_OPTIONS: Array<{
  value: GoalStatus;
  label: string;
  tone: BadgeTone;
}> = [
  { value: "NOT_STARTED", label: "Not started", tone: "neutral" },
  { value: "IN_PROGRESS", label: "In progress", tone: "brand" },
  { value: "COMPLETED", label: "Completed", tone: "success" },
  { value: "ON_HOLD", label: "On hold", tone: "warning" },
];

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  ON_HOLD: "On hold",
};

export const GOAL_PERIOD_OPTIONS: Array<{
  value: GoalPeriod;
  label: string;
}> = [
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "SIX_MONTH", label: "Six-month" },
  { value: "YEARLY", label: "Yearly" },
  { value: "CUSTOM", label: "Custom" },
];

export const GOAL_PERIOD_LABELS: Record<GoalPeriod, string> = {
  DAILY: "Daily",
  WEEKLY: "Weekly",
  MONTHLY: "Monthly",
  SIX_MONTH: "Six-month",
  YEARLY: "Yearly",
  CUSTOM: "Custom",
};

export const TIME_ENTRY_SOURCE_OPTIONS: Array<{
  value: TimeEntrySource;
  label: string;
  tone: BadgeTone;
}> = [
  { value: "MANUAL", label: "Manual adjustment", tone: "warning" },
  { value: "TIMER", label: "Timer", tone: "brand" },
  { value: "POMODORO", label: "Pomodoro", tone: "info" },
];

export const TIME_ENTRY_SOURCE_LABELS: Record<TimeEntrySource, string> = {
  MANUAL: "Manual adjustment",
  TIMER: "Timer",
  POMODORO: "Pomodoro",
};

// User-facing task states are strictly binary (completed / not completed).
// Legacy IN_PROGRESS / CANCELLED records remain readable for API compatibility
// and are displayed as "Not completed".
export const TASK_STATUS_OPTIONS: Array<{
  value: TaskStatus;
  label: string;
  tone: BadgeTone;
}> = [
  { value: "TODO", label: "Not completed", tone: "neutral" },
  { value: "DONE", label: "Completed", tone: "success" },
];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "Not completed",
  IN_PROGRESS: "Not completed",
  DONE: "Completed",
  CANCELLED: "Not completed",
};

export const TASK_PRIORITY_OPTIONS: Array<{
  value: TaskPriority;
  label: string;
  tone: BadgeTone;
}> = [
  { value: "LOW", label: "Low", tone: "neutral" },
  { value: "MEDIUM", label: "Medium", tone: "info" },
  { value: "HIGH", label: "High", tone: "warning" },
  { value: "URGENT", label: "Urgent", tone: "danger" },
];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

export const SCHEDULE_STATUS_OPTIONS: Array<{
  value: ScheduleStatus;
  label: string;
  tone: BadgeTone;
}> = [
  { value: "PLANNED", label: "Planned", tone: "brand" },
  { value: "COMPLETED", label: "Completed", tone: "success" },
  { value: "CANCELLED", label: "Cancelled", tone: "neutral" },
];

export const SCHEDULE_STATUS_LABELS: Record<ScheduleStatus, string> = {
  PLANNED: "Planned",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export const RECURRENCE_FREQUENCY_OPTIONS: Array<{
  value: RecurrenceFrequency;
  label: string;
}> = [
  { value: "DAILY", label: "Daily" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
];

export const RECURRENCE_FREQUENCY_LABELS: Record<RecurrenceFrequency, string> =
  {
    DAILY: "Daily",
    WEEKLY: "Weekly",
    MONTHLY: "Monthly",
  };

export const WEEKDAY_OPTIONS = [
  { value: 0, label: "Sunday", short: "Sun" },
  { value: 1, label: "Monday", short: "Mon" },
  { value: 2, label: "Tuesday", short: "Tue" },
  { value: 3, label: "Wednesday", short: "Wed" },
  { value: 4, label: "Thursday", short: "Thu" },
  { value: 5, label: "Friday", short: "Fri" },
  { value: 6, label: "Saturday", short: "Sat" },
];

export function formatWeekdays(weekdays: number[]): string {
  if (weekdays.length === 0) return "Start weekday";
  return [...weekdays]
    .sort((a, b) => a - b)
    .map(
      (day) =>
        WEEKDAY_OPTIONS.find((option) => option.value === day)?.short ?? day,
    )
    .join(", ");
}
