import { apiClient } from "./client";
import type {
  CreateTimeEntryPayload,
  TimeEntry,
  UpdateTimeEntryPayload,
} from "../../types/api";

export async function getTimeEntries(): Promise<TimeEntry[]> {
  const { data } = await apiClient.get<TimeEntry[]>("/time-entries");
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

export async function deleteTimeEntry(id: string): Promise<void> {
  await apiClient.delete(`/time-entries/${id}`);
}
