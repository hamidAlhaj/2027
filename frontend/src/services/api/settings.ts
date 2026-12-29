import { apiClient } from "./client";
import type { Settings } from "../../types/api";

export async function getSettings(): Promise<Settings> {
  const { data } = await apiClient.get<Settings>("/settings");
  return data;
}
