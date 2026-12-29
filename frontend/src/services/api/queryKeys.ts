export const queryKeys = {
  dashboard: ["dashboard"] as const,
  settings: ["settings"] as const,
  goals: ["goals"] as const,
  goal: (id: string) => ["goals", id] as const,
  milestones: (goalId: string) => ["milestones", goalId] as const,
  tasks: ["tasks"] as const,
  task: (id: string) => ["tasks", id] as const,
  timeEntries: ["time-entries"] as const,
  schedules: ["schedules"] as const,
  calendar: ["calendar"] as const,
  calendarRange: (from: string, to: string) =>
    ["calendar", from, to] as const,
  recurringTasks: ["recurring-tasks"] as const,
  recurringTask: (id: string) => ["recurring-tasks", id] as const,
  roadmap: ["roadmap"] as const,
};
