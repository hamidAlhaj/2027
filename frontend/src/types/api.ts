export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE" | "CANCELLED";

export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type GoalStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "ON_HOLD";

export type ScheduleStatus = "PLANNED" | "COMPLETED" | "CANCELLED";

export type RecurrenceFrequency = "DAILY" | "WEEKLY" | "MONTHLY";

export type ThemePreference = "light" | "dark";

export interface DashboardOverview {
  totalGoals: number;
  totalMilestones: number;
  totalTasks: number;
  completedTasks: number;
  completionRate: number;
}

export interface TaskStatusCount {
  status: TaskStatus;
  count: number;
}

export interface ActiveTimeEntry {
  id: string;
  startAt: string;
  task: {
    id: string;
    title: string;
  } | null;
}

export interface DashboardTimeTracking {
  loggedMinutes: number;
  activeMinutes: number;
  totalMinutes: number;
  activeEntry: ActiveTimeEntry | null;
}

export interface UpcomingTask {
  id: string;
  title: string;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
}

export interface UpcomingMilestone {
  id: string;
  title: string;
  dueDate: string;
  goal: {
    id: string;
    title: string;
  };
}

export interface DashboardSummary {
  year: number;
  overview: DashboardOverview;
  tasksByStatus: TaskStatusCount[];
  timeTracking: DashboardTimeTracking;
  upcomingTasks: UpcomingTask[];
  upcomingMilestones: UpcomingMilestone[];
}

export interface Settings {
  id: string;
  theme: ThemePreference;
  year: number;
  createdAt: string;
  updatedAt: string;
}

export interface GoalSummary {
  id: string;
  title: string;
}

export interface MilestoneSummary {
  id: string;
  title: string;
}

export interface Goal {
  id: string;
  title: string;
  description: string | null;
  status: GoalStatus;
  startDate: string | null;
  targetDate: string | null;
  targetMinutes: number | null;
  createdAt: string;
  updatedAt: string;
  loggedMinutes: number;
  remainingMinutes: number | null;
  _count: {
    tasks: number;
    milestones: number;
  };
}

export interface GoalDetail extends Goal {
  milestones: Milestone[];
  tasks: Task[];
}

export interface Milestone {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  isCompleted: boolean;
  sortOrder: number;
  goalId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  estimatedMinutes: number | null;
  sortOrder: number;
  goalId: string | null;
  milestoneId: string | null;
  parentId: string | null;
  recurringTaskId: string | null;
  occurrenceDate: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  goal?: GoalSummary | null;
  milestone?: MilestoneSummary | null;
  parent?: { id: string; title: string } | null;
  subtasks: Task[];
  _count?: {
    subtasks: number;
    timeEntries: number;
  };
  timeEntries?: TimeEntry[];
  schedules?: Schedule[];
}

export interface TimeEntry {
  id: string;
  taskId: string | null;
  startAt: string;
  endAt: string | null;
  durationMinutes: number | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  task?: {
    id: string;
    title: string;
    status?: TaskStatus;
  } | null;
}

export interface Schedule {
  id: string;
  title: string;
  description: string | null;
  startAt: string;
  endAt: string;
  status: ScheduleStatus;
  taskId: string | null;
  createdAt: string;
  updatedAt: string;
  task?: {
    id: string;
    title: string;
  } | null;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end?: string;
  allDay: boolean;
  type: "schedule" | "task" | "milestone";
  status?: ScheduleStatus | TaskStatus;
  priority?: TaskPriority;
  taskId?: string | null;
  isCompleted?: boolean;
  goalId?: string;
}

export interface RecurringTask {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  frequency: RecurrenceFrequency;
  interval: number;
  weekdays: number[];
  startDate: string;
  endDate: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: {
    tasks: number;
  };
  tasks?: Task[];
}

export interface GenerateRecurringResult {
  created: number;
  requested: number;
  skipped: number;
  message?: string;
}

export interface GoalPayload {
  title?: string;
  description?: string | null;
  status?: GoalStatus;
  startDate?: string | null;
  targetDate?: string | null;
  targetMinutes?: number | null;
}

export interface MilestonePayload {
  title?: string;
  description?: string | null;
  dueDate?: string | null;
  isCompleted?: boolean;
  sortOrder?: number;
}

export interface TaskPayload {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string | null;
  estimatedMinutes?: number | null;
  goalId?: string | null;
  milestoneId?: string | null;
  parentId?: string | null;
  sortOrder?: number;
}

export interface CreateTimeEntryPayload {
  startAt: string;
  endAt?: string | null;
  taskId?: string | null;
  note?: string | null;
}

export interface UpdateTimeEntryPayload {
  startAt?: string;
  endAt?: string | null;
  taskId?: string | null;
  note?: string | null;
}

export interface SchedulePayload {
  title?: string;
  description?: string | null;
  startAt?: string;
  endAt?: string;
  status?: ScheduleStatus;
  taskId?: string | null;
}

export interface RecurringTaskPayload {
  title?: string;
  description?: string | null;
  priority?: TaskPriority;
  frequency?: RecurrenceFrequency;
  interval?: number;
  weekdays?: number[];
  startDate?: string;
  endDate?: string | null;
  isActive?: boolean;
}

export interface PlannerBackup {
  metadata: {
    app: string;
    schemaVersion: number;
    exportedAt: string;
    plannerYear: number;
  };
  data: {
    goals: unknown[];
    milestones: unknown[];
    recurringTasks: unknown[];
    tasks: unknown[];
    timeEntries: unknown[];
    schedules: unknown[];
    settings: {
      theme: ThemePreference;
      year: number;
    };
  };
}

export interface RestoreCount {
  created: number;
  updated: number;
}

export interface RestoreBackupResult {
  message: string;
  summary: {
    goals: RestoreCount;
    milestones: RestoreCount;
    recurringTasks: RestoreCount;
    tasks: RestoreCount;
    timeEntries: RestoreCount;
    schedules: RestoreCount;
    settings: RestoreCount;
  };
  totals: RestoreCount;
}
