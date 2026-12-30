import { apiClient } from "./client";
import type { Schedule, SchedulePayload } from "../../types/api";

export async function createSchedule(
  payload: SchedulePayload & { title: string; startAt: string; endAt: string },
): Promise<Schedule> {
  const { data } = await apiClient.post<Schedule>("/schedules", payload);
  return data;
}

export async function getSchedule(id: string): Promise<Schedule> {
  const { data } = await apiClient.get<Schedule>(`/schedules/${id}`);
  return data;
}

export async function updateSchedule(
  id: string,
  payload: SchedulePayload,
): Promise<Schedule> {
  const { data } = await apiClient.patch<Schedule>(`/schedules/${id}`, payload);
  return data;
}

export async function deleteSchedule(id: string): Promise<void> {
  await apiClient.delete(`/schedules/${id}`);
}
