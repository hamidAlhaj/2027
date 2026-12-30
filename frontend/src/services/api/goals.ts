import { apiClient } from "./client";
import type {
  Goal,
  GoalDetail,
  GoalPayload,
  RoadmapData,
} from "../../types/api";

export async function getGoals(): Promise<Goal[]> {
  const { data } = await apiClient.get<Goal[]>("/goals");
  return data;
}

export async function getRoadmap(): Promise<RoadmapData> {
  const { data } = await apiClient.get<RoadmapData>("/goals/roadmap");
  return data;
}

export async function getGoal(id: string): Promise<GoalDetail> {
  const { data } = await apiClient.get<GoalDetail>(`/goals/${id}`);
  return data;
}

export async function createGoal(payload: GoalPayload): Promise<Goal> {
  const { data } = await apiClient.post<Goal>("/goals", payload);
  return data;
}

export async function updateGoal(
  id: string,
  payload: GoalPayload,
): Promise<Goal> {
  const { data } = await apiClient.patch<Goal>(`/goals/${id}`, payload);
  return data;
}

export async function deleteGoal(id: string): Promise<{ id: string }> {
  const { data } = await apiClient.delete<{ id: string }>(`/goals/${id}`);
  return data;
}
