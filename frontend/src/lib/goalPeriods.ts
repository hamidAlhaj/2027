import { addDays, addMonths, addYears, format } from "date-fns";

import { parseDateOnly, todayDateOnly } from "./dates";

export type GoalPeriodPreset =
  | "daily"
  | "weekly"
  | "monthly"
  | "six_months"
  | "yearly"
  | "custom";

export const GOAL_PERIOD_OPTIONS: Array<{
  value: GoalPeriodPreset;
  label: string;
}> = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "six_months", label: "6 months" },
  { value: "yearly", label: "Yearly" },
  { value: "custom", label: "Custom range" },
];

/** Returns an inclusive YYYY-MM-DD target date computed from a start date. */
export function computeGoalPeriodTarget(
  preset: GoalPeriodPreset,
  startDateValue: string,
): string {
  if (preset === "custom") return "";

  const start = parseDateOnly(startDateValue) ?? parseDateOnly(todayDateOnly());
  if (!start) return "";

  const target = (() => {
    switch (preset) {
      case "daily":
        return start;
      case "weekly":
        return addDays(start, 6);
      case "monthly":
        return addDays(addMonths(start, 1), -1);
      case "six_months":
        return addDays(addMonths(start, 6), -1);
      case "yearly":
        return addDays(addYears(start, 1), -1);
      default:
        return start;
    }
  })();

  return format(target, "yyyy-MM-dd");
}

export function detectGoalPeriod(
  startDate?: string | null,
  targetDate?: string | null,
): GoalPeriodPreset {
  const start = startDate ? startDate.slice(0, 10) : "";
  const target = targetDate ? targetDate.slice(0, 10) : "";
  if (!start || !target) return "custom";

  for (const option of GOAL_PERIOD_OPTIONS) {
    if (option.value === "custom") continue;
    if (computeGoalPeriodTarget(option.value, start) === target) {
      return option.value;
    }
  }
  return "custom";
}

export function getGoalPeriodLabel(
  startDate?: string | null,
  targetDate?: string | null,
  translate: (value: string) => string = (value) => value,
): string {
  const preset = detectGoalPeriod(startDate, targetDate);
  const option = GOAL_PERIOD_OPTIONS.find((item) => item.value === preset);
  return translate(option?.label ?? "Custom range");
}
