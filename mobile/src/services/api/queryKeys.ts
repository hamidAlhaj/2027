import type { TaskPeriod } from "../../types/api";

export const queryKeys = {
  dashboard: ["dashboard"] as const,
  goals: ["goals"] as const,
  roadmap: ["goals", "roadmap"] as const,
  goal: (id: string) => ["goals", id] as const,
  milestones: (goalId: string) => ["goals", goalId, "milestones"] as const,
  tasks: ["tasks"] as const,
  recurringTasks: ["recurring-tasks"] as const,
  tasksList: (status?: string) => ["tasks", status ?? "ALL"] as const,
  tasksPeriod: (period: TaskPeriod, date: string) =>
    ["tasks", period, date] as const,
  task: (id: string) => ["tasks", id] as const,
  calendar: (from: string, to: string) => ["calendar", from, to] as const,
  schedule: (id: string) => ["schedules", id] as const,
  timeEntries: ["time-entries"] as const,
  dailyActivity: (date: string) => ["time-entries", "daily", date] as const,
  settings: ["settings"] as const,
};
