import { apiClient } from "./client";
import type { Milestone, MilestonePayload } from "../../types/api";

export async function createMilestone(
  goalId: string,
  payload: MilestonePayload & { title: string },
): Promise<Milestone> {
  const { data } = await apiClient.post<Milestone>(
    `/goals/${goalId}/milestones`,
    payload,
  );
  return data;
}

export async function updateMilestone(
  id: string,
  payload: MilestonePayload,
): Promise<Milestone> {
  const { data } = await apiClient.patch<Milestone>(
    `/milestones/${id}`,
    payload,
  );
  return data;
}

export async function deleteMilestone(id: string): Promise<void> {
  await apiClient.delete(`/milestones/${id}`);
}
