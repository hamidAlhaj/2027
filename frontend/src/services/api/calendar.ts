import { apiClient } from "./client";
import type { CalendarEvent } from "../../types/api";

export async function getCalendarEvents(
  from?: string,
  to?: string,
): Promise<CalendarEvent[]> {
  const params: Record<string, string> = {};
  if (from) params.from = from;
  if (to) params.to = to;

  const { data } = await apiClient.get<CalendarEvent[]>("/calendar", {
    params,
  });
  return data;
}
