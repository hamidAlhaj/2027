import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  endOfWeek,
  format,
  startOfMonth,
  startOfWeek,
} from "date-fns";

import { parseDateOnly, toDateInputValue, todayDateOnly } from "./dates";

export type TaskPeriod = "day" | "week" | "month";

export interface TaskPeriodBounds {
  startDate: string;
  endDate: string;
  label: string;
  title: string;
}

const WEEK_OPTIONS = { weekStartsOn: 0 as const };

export function getTaskPeriodBounds(
  period: TaskPeriod,
  anchorDate: string,
  translate: (value: string) => string = (value) => value,
): TaskPeriodBounds {
  const parsed =
    parseDateOnly(anchorDate) ?? parseDateOnly(todayDateOnly()) ?? new Date();
  const start =
    period === "day"
      ? parsed
      : period === "week"
        ? startOfWeek(parsed, WEEK_OPTIONS)
        : startOfMonth(parsed);
  const end =
    period === "day"
      ? parsed
      : period === "week"
        ? endOfWeek(parsed, WEEK_OPTIONS)
        : endOfMonth(parsed);

  const startDate = format(start, "yyyy-MM-dd");
  const endDate = format(end, "yyyy-MM-dd");
  const label =
    period === "day"
      ? format(start, "EEEE, MMM d, yyyy")
      : period === "week"
        ? startDate === endDate
          ? format(start, "MMM d, yyyy")
          : `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`
        : format(start, "MMMM yyyy");

  return {
    startDate,
    endDate,
    label,
    title: format(
      start,
      period === "day"
        ? "EEEE, MMM d"
        : period === "week"
          ? translate("'Week of' MMM d")
          : "MMMM yyyy",
    ),
  };
}

export function shiftTaskPeriodAnchor(
  period: TaskPeriod,
  anchorDate: string,
  direction: -1 | 1,
): string {
  const parsed =
    parseDateOnly(anchorDate) ?? parseDateOnly(todayDateOnly()) ?? new Date();
  const next =
    period === "day"
      ? addDays(parsed, direction)
      : period === "week"
        ? addWeeks(parsed, direction)
        : addMonths(startOfMonth(parsed), direction);
  return format(next, "yyyy-MM-dd");
}

export function taskPeriodDate(task: { dueDate?: string | null; occurrenceDate?: string | null }): string {
  return toDateInputValue(task.dueDate ?? task.occurrenceDate);
}

export function isDateInPeriod(
  dateValue: string,
  bounds: Pick<TaskPeriodBounds, "startDate" | "endDate">,
): boolean {
  return Boolean(dateValue) && dateValue >= bounds.startDate && dateValue <= bounds.endDate;
}
