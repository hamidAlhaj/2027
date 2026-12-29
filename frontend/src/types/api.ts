export type TaskStatus = "TODO" | "IN_PROGRESS" | "DONE" | "CANCELLED";

export type TaskPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";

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
