export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE" | "CANCELLED";

export type TaskPeriod = "daily" | "weekly" | "monthly";

export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

export type GoalStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "ON_HOLD";

export type GoalPeriod =
  | "DAILY"
  | "WEEKLY"
  | "MONTHLY"
  | "SIX_MONTH"
  | "YEARLY"
  | "CUSTOM";

export type ScheduleStatus = "PLANNED" | "COMPLETED" | "CANCELLED";

export type RecurrenceFrequency = "DAILY" | "WEEKLY" | "MONTHLY";

export type ThemePreference = "light" | "dark";

export type Language = "en" | "ar";

export type TimeEntrySource = "MANUAL" | "TIMER" | "POMODORO";

export interface AuthUser {
  id: string;
  email: string;
  createdAt: string;
}

export interface AuthSessionResponse {
  user: AuthUser;
  accessToken: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  email: string;
  password: string;
}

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
  accumulatedSeconds?: number;
  runningSince?: string | null;
  pausedAt?: string | null;
  plannedSeconds?: number | null;
  source?: TimeEntrySource;
  goal?: {
    id: string;
    title: string;
  } | null;
  task: {
    id: string;
    title: string;
  } | null;
}

export interface DashboardTimeTracking {
  loggedMinutes: number;
  activeMinutes: number;
  totalMinutes: number;
  todayMinutes?: number;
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
  completionCredits?: {
    totalMinutes: number;
    totalHours: number;
  };
  goalProgress?: {
    actualTrackedMinutes: number;
    completionCreditMinutes: number;
    totalMinutes: number;
    totalHours: number;
  };
  upcomingTasks: UpcomingTask[];
  upcomingMilestones: UpcomingMilestone[];
}

export interface Settings {
  id: string;
  theme: ThemePreference;
  language: Language;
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
  period: GoalPeriod;
  startDate: string | null;
  targetDate: string | null;
  targetMinutes: number | null;
  createdAt: string;
  updatedAt: string;
  loggedMinutes: number;
  actualMinutes?: number;
  completionCreditMinutes?: number;
  manualMinutes?: number;
  timerMinutes?: number;
  pomodoroMinutes?: number;
  remainingMinutes: number | null;
  progressPercent: number | null;
  targetHours?: number | null;
  loggedHours?: number;
  actualHours?: number;
  completionCreditHours?: number;
  remainingHours?: number | null;
  _count: {
    tasks: number;
    milestones: number;
  };
}

export interface GoalDetail extends Goal {
  milestones: Milestone[];
  tasks: Task[];
}

export interface RoadmapTask {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  estimatedMinutes: number | null;
  milestoneId: string | null;
  goalId: string | null;
}

export interface RoadmapMilestone extends Milestone {
  tasks: RoadmapTask[];
  isOverdue: boolean;
  isUpcoming: boolean;
  taskSummary: {
    total: number;
    completed: number;
    active: number;
  };
}

export interface RoadmapGoal extends Goal {
  milestones: RoadmapMilestone[];
  unlinkedTasks: RoadmapTask[];
  milestoneSummary: {
    total: number;
    completed: number;
    upcoming: number;
    overdue: number;
  };
  taskSummary: {
    total: number;
    completed: number;
    active: number;
  };
}

export interface RoadmapData {
  generatedAt: string;
  summary: {
    totalGoals: number;
    totalMilestones: number;
    completedMilestones: number;
    upcomingMilestones: number;
    overdueMilestones: number;
  };
  goals: RoadmapGoal[];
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
  goalId: string | null;
  taskId: string | null;
  startAt: string;
  endAt: string | null;
  durationMinutes: number | null;
  accumulatedSeconds?: number;
  runningSince?: string | null;
  pausedAt?: string | null;
  plannedSeconds?: number | null;
  source: TimeEntrySource;
  activityDate: string | null;
  clientSessionId: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  goal?: GoalSummary | null;
  task?: {
    id: string;
    title: string;
    status?: TaskStatus;
    goalId?: string | null;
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
  period?: GoalPeriod;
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
  startAt?: string;
  endAt?: string | null;
  durationMinutes?: number;
  activityDate?: string;
  goalId?: string | null;
  taskId?: string | null;
  source?: TimeEntrySource;
  plannedSeconds?: number | null;
  clientSessionId?: string | null;
  note?: string | null;
}

export interface UpdateTimeEntryPayload {
  startAt?: string;
  endAt?: string | null;
  durationMinutes?: number;
  activityDate?: string;
  goalId?: string | null;
  taskId?: string | null;
  source?: TimeEntrySource;
  plannedSeconds?: number | null;
  note?: string | null;
}

export interface DailyActivity {
  date: string;
  totalMinutes: number;
  completedMinutes: number;
  activeMinutes: number;
  entries: Array<TimeEntry & {
    isRunning: boolean;
    isPaused?: boolean;
    elapsedSeconds?: number | null;
    elapsedMinutes: number | null;
    minutes: number;
  }>;
  byGoal: Array<{
    goalId: string | null;
    goalTitle: string | null;
    totalMinutes: number;
    entryCount: number;
  }>;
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
      language: Language;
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
