import { apiClient } from "./client";
import type {
  CreateTimeEntryPayload,
  DailyActivity,
  TimeEntry,
  TimeEntrySource,
  UpdateTimeEntryPayload,
} from "../../types/api";

export interface TimeEntryFilters {
  taskId?: string;
  goalId?: string;
  source?: TimeEntrySource;
  from?: string;
  to?: string;
  active?: boolean;
}


export async function getDailyActivity(
  date: string,
  tzOffsetMinutes = new Date().getTimezoneOffset(),
): Promise<DailyActivity> {
  const { data } = await apiClient.get<DailyActivity>("/time-entries/daily", {
    params: { date, tzOffsetMinutes },
  });
  return data;
}

export async function getTimeEntries(
  filters?: TimeEntryFilters,
): Promise<TimeEntry[]> {
  const params: Record<string, string> = {};

  if (filters?.taskId) params.taskId = filters.taskId;
  if (filters?.goalId) params.goalId = filters.goalId;
  if (filters?.source) params.source = filters.source;
  if (filters?.from) params.from = filters.from;
  if (filters?.to) params.to = filters.to;
  if (filters?.active) params.active = "true";

  const { data } = await apiClient.get<TimeEntry[]>("/time-entries", {
    params,
  });
  return data;
}

export async function createTimeEntry(
  payload: CreateTimeEntryPayload,
): Promise<TimeEntry> {
  const { data } = await apiClient.post<TimeEntry>("/time-entries", payload);
  return data;
}

export async function updateTimeEntry(
  id: string,
  payload: UpdateTimeEntryPayload,
): Promise<TimeEntry> {
  const { data } = await apiClient.patch<TimeEntry>(
    `/time-entries/${id}`,
    payload,
  );
  return data;
}

export async function pauseTimeEntry(id: string): Promise<TimeEntry> {
  const { data } = await apiClient.post<TimeEntry>(`/time-entries/${id}/pause`);
  return data;
}

export async function resumeTimeEntry(id: string): Promise<TimeEntry> {
  const { data } = await apiClient.post<TimeEntry>(`/time-entries/${id}/resume`);
  return data;
}

export async function stopTimeEntry(id: string): Promise<TimeEntry> {
  const { data } = await apiClient.post<TimeEntry>(`/time-entries/${id}/stop`);
  return data;
}

export async function deleteTimeEntry(id: string): Promise<{ id: string }> {
  const { data } = await apiClient.delete<{ id: string }>(
    `/time-entries/${id}`,
  );
  return data;
}
