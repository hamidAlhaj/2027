import { apiClient } from "./client";
import type { Schedule, SchedulePayload } from "../../types/api";

export interface ScheduleFilters {
  from?: string;
  to?: string;
  taskId?: string;
}

export async function getSchedules(
  filters?: ScheduleFilters,
): Promise<Schedule[]> {
  const params: Record<string, string> = {};

  if (filters?.from) params.from = filters.from;
  if (filters?.to) params.to = filters.to;
  if (filters?.taskId) params.taskId = filters.taskId;

  const { data } = await apiClient.get<Schedule[]>("/schedules", { params });
  return data;
}

export async function getSchedule(id: string): Promise<Schedule> {
  const { data } = await apiClient.get<Schedule>(`/schedules/${id}`);
  return data;
}

export async function createSchedule(
  payload: SchedulePayload,
): Promise<Schedule> {
  const { data } = await apiClient.post<Schedule>("/schedules", payload);
  return data;
}

export async function updateSchedule(
  id: string,
  payload: SchedulePayload,
): Promise<Schedule> {
  const { data } = await apiClient.patch<Schedule>(
    `/schedules/${id}`,
    payload,
  );
  return data;
}

export async function deleteSchedule(id: string): Promise<{ id: string }> {
  const { data } = await apiClient.delete<{ id: string }>(`/schedules/${id}`);
  return data;
}
