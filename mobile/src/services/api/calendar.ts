import { apiClient } from "./client";
import type { CalendarEvent } from "../../types/api";

export async function getCalendarEvents(
  from: string,
  to: string,
): Promise<CalendarEvent[]> {
  const { data } = await apiClient.get<CalendarEvent[]>("/calendar", {
    params: { from, to },
  });
  return data;
}
