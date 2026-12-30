import { apiClient } from "./client";
import type {
  Task,
  TaskPayload,
  TaskPeriod,
  TaskStatus,
} from "../../types/api";

export interface TaskFilters {
  status?: TaskStatus;
  completed?: boolean;
  goalId?: string;
  milestoneId?: string;
  period?: TaskPeriod;
  date?: string;
  from?: string;
  to?: string;
  tzOffsetMinutes?: number;
}

export async function getTasks(filters?: TaskFilters): Promise<Task[]> {
  const params: Record<string, string | number> = {};

  if (filters?.status) params.status = filters.status;
  if (filters?.completed !== undefined) {
    params.completed = String(filters.completed);
  }
  if (filters?.goalId) params.goalId = filters.goalId;
  if (filters?.milestoneId) params.milestoneId = filters.milestoneId;
  if (filters?.period) params.period = filters.period;
  if (filters?.date) params.date = filters.date;
  if (filters?.from) params.from = filters.from;
  if (filters?.to) params.to = filters.to;
  if (filters?.tzOffsetMinutes !== undefined) {
    params.tzOffsetMinutes = filters.tzOffsetMinutes;
  }

  const { data } = await apiClient.get<Task[]>("/tasks", { params });
  return data;
}

export async function getTask(id: string): Promise<Task> {
  const { data } = await apiClient.get<Task>(`/tasks/${id}`);
  return data;
}

export async function createTask(payload: TaskPayload): Promise<Task> {
  const { data } = await apiClient.post<Task>("/tasks", payload);
  return data;
}

export async function updateTask(
  id: string,
  payload: TaskPayload,
): Promise<Task> {
  const { data } = await apiClient.patch<Task>(`/tasks/${id}`, payload);
  return data;
}

export async function deleteTask(id: string): Promise<{ id: string }> {
  const { data } = await apiClient.delete<{ id: string }>(`/tasks/${id}`);
  return data;
}

export async function reorderTasks(
  status: TaskStatus,
  taskIds: string[],
): Promise<Task[]> {
  const { data } = await apiClient.patch<Task[]>("/tasks/reorder", {
    status,
    taskIds,
  });
  return data;
}
