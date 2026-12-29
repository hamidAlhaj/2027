import { apiClient } from "./client";
import type { Language, Settings, ThemePreference } from "../../types/api";

export async function getSettings(): Promise<Settings> {
  const { data } = await apiClient.get<Settings>("/settings");
  return data;
}

export async function updateSettings(payload: {
  theme?: ThemePreference;
  language?: Language;
  year?: number;
}): Promise<Settings> {
  const { data } = await apiClient.patch<Settings>("/settings", payload);
  return data;
}
