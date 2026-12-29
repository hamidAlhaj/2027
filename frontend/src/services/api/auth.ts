import { apiClient } from "./client";
import type {
  AuthSessionResponse,
  AuthUser,
  LoginPayload,
  RegisterPayload,
} from "../../types/api";

export async function registerAccount(
  payload: RegisterPayload,
): Promise<AuthSessionResponse> {
  const { data } = await apiClient.post<AuthSessionResponse>(
    "/auth/register",
    payload,
  );
  return data;
}

export async function loginAccount(
  payload: LoginPayload,
): Promise<AuthSessionResponse> {
  const { data } = await apiClient.post<AuthSessionResponse>(
    "/auth/login",
    payload,
  );
  return data;
}

export async function refreshSession(): Promise<AuthSessionResponse> {
  const { data } = await apiClient.post<AuthSessionResponse>(
    "/auth/refresh",
    {},
  );
  return data;
}

export async function logoutAccount(): Promise<void> {
  await apiClient.post("/auth/logout", {});
}

export async function getCurrentUser(): Promise<AuthUser> {
  const { data } = await apiClient.get<AuthUser>("/auth/me");
  return data;
}
