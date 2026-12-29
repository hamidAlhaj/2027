import { apiClient } from "./client";
import type { Milestone, MilestonePayload } from "../../types/api";

export async function getMilestones(goalId: string): Promise<Milestone[]> {
  const { data } = await apiClient.get<Milestone[]>(
    `/goals/${goalId}/milestones`,
  );
  return data;
}

export async function createMilestone(
  goalId: string,
  payload: MilestonePayload,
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

export async function deleteMilestone(id: string): Promise<{ id: string }> {
  const { data } = await apiClient.delete<{ id: string }>(
    `/milestones/${id}`,
  );
  return data;
}

export async function reorderMilestones(
  goalId: string,
  milestoneIds: string[],
): Promise<Milestone[]> {
  const { data } = await apiClient.patch<Milestone[]>(
    `/goals/${goalId}/milestones/reorder`,
    { milestoneIds },
  );
  return data;
}
