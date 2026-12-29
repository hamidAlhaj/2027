import { apiClient } from "./client";
import type { Settings, ThemePreference } from "../../types/api";

export async function getSettings(): Promise<Settings> {
  const { data } = await apiClient.get<Settings>("/settings");
  return data;
}

export async function updateSettings(payload: {
  theme?: ThemePreference;
  year?: number;
}): Promise<Settings> {
  const { data } = await apiClient.patch<Settings>("/settings", payload);
  return data;
}
