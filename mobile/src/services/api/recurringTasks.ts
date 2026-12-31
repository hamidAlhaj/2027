import { apiClient } from "./client";
import type {
  GenerateRecurringResult,
  RecurringTask,
  RecurringTaskPayload,
} from "../../types/api";

export async function getRecurringTasks(): Promise<RecurringTask[]> {
  const { data } = await apiClient.get<RecurringTask[]>("/recurring-tasks");
  return data;
}

export async function createRecurringTask(
  payload: RecurringTaskPayload,
): Promise<RecurringTask> {
  const { data } = await apiClient.post<RecurringTask>(
    "/recurring-tasks",
    payload,
  );
  return data;
}

export async function updateRecurringTask(
  id: string,
  payload: RecurringTaskPayload,
): Promise<RecurringTask> {
  const { data } = await apiClient.patch<RecurringTask>(
    `/recurring-tasks/${id}`,
    payload,
  );
  return data;
}

export async function deleteRecurringTask(id: string): Promise<void> {
  await apiClient.delete(`/recurring-tasks/${id}`);
}

export async function generateRecurringTask(
  id: string,
  from: string,
  to: string,
): Promise<GenerateRecurringResult> {
  const { data } = await apiClient.post<GenerateRecurringResult>(
    `/recurring-tasks/${id}/generate`,
    {},
    { params: { from, to } },
  );
  return data;
}
