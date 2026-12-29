import { apiClient } from "./client";
import type { PlannerBackup, RestoreBackupResult } from "../../types/api";

export async function exportBackup(): Promise<PlannerBackup> {
  const { data } = await apiClient.get<PlannerBackup>("/backup", {
    timeout: 30_000,
  });
  return data;
}

export async function restoreBackup(
  payload: unknown,
): Promise<RestoreBackupResult> {
  const { data } = await apiClient.post<RestoreBackupResult>(
    "/backup/restore",
    payload,
    { timeout: 60_000 },
  );
  return data;
}
