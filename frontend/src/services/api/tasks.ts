import { apiClient } from "./client";
import type { Task, TaskPayload, TaskStatus } from "../../types/api";

export async function getTasks(): Promise<Task[]> {
  const { data } = await apiClient.get<Task[]>("/tasks");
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
