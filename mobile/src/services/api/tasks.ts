import { apiClient } from "./client";
import type { Task, TaskPayload, TaskStatus } from "../../types/api";

export async function getTasks(status?: TaskStatus): Promise<Task[]> {
  const { data } = await apiClient.get<Task[]>("/tasks", {
    params: status ? { status } : undefined,
  });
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

export async function deleteTask(id: string): Promise<void> {
  await apiClient.delete(`/tasks/${id}`);
}
