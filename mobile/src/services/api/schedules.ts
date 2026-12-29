import { apiClient } from "./client";
import type { Schedule } from "../../types/api";

export interface SchedulePayload {
  title: string;
  description?: string | null;
  startAt: string;
  endAt: string;
  taskId?: string | null;
}

export async function createSchedule(
  payload: SchedulePayload,
): Promise<Schedule> {
  const { data } = await apiClient.post<Schedule>("/schedules", payload);
  return data;
}
