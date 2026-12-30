import type {
  GoalPeriod,
  GoalStatus,
  ScheduleStatus,
  TaskPriority,
  TaskStatus,
  TimeEntrySource,
} from "../types/api";

// Matches latest web app: two visible task states across views & forms.
export const TASK_COMPLETION_OPTIONS: Array<{
  value: "ACTIVE" | "COMPLETED";
  label: string;
  status: TaskStatus;
}> = [
  { value: "ACTIVE", label: "Not completed", status: "TODO" },
  { value: "COMPLETED", label: "Completed", status: "DONE" },
];

export const TASK_STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: "TODO", label: "Not completed" },
  { value: "DONE", label: "Completed" },
];

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "Not completed",
  IN_PROGRESS: "Not completed",
  DONE: "Completed",
  CANCELLED: "Not completed",
};

export function isTaskCompleted(status: TaskStatus): boolean {
  return status === "DONE";
}

export const TASK_PRIORITY_OPTIONS: Array<{
  value: TaskPriority;
  label: string;
}> = [
  { value: "LOW", label: "Low" },
  { value: "MEDIUM", label: "Medium" },
  { value: "HIGH", label: "High" },
  { value: "URGENT", label: "Urgent" },
];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Low",
  MEDIUM: "Medium",
  HIGH: "High",
  URGENT: "Urgent",
};

export const GOAL_STATUS_OPTIONS: Array<{ value: GoalStatus; label: string }> = [
  { value: "NOT_STARTED", label: "Not Started" },
  { value: "IN_PROGRESS", label: "In Progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "ON_HOLD", label: "On Hold" },
];

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  NOT_STARTED: "Not Started",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
  ON_HOLD: "On Hold",
};

export const GOAL_PERIOD_OPTIONS: Array<{ value: GoalPeriod; label: string }> = [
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

export const SCHEDULE_STATUS_OPTIONS: Array<{
  value: ScheduleStatus;
  label: string;
}> = [
  { value: "PLANNED", label: "Planned" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const TIME_ENTRY_SOURCE_LABELS: Record<TimeEntrySource, string> = {
  MANUAL: "Manual",
  TIMER: "Timer",
  POMODORO: "Pomodoro",
};
