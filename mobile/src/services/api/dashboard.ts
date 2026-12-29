import { apiClient } from "./client";
import type { DashboardSummary } from "../../types/api";

export async function getDashboard(): Promise<DashboardSummary> {
  const { data } = await apiClient.get<DashboardSummary>("/dashboard", {
    params: { tzOffsetMinutes: new Date().getTimezoneOffset() },
  });
  return data;
}
