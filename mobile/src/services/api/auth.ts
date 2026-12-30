import { apiClient, refreshMobileSession, saveRefreshToken, setAccessToken, readRefreshToken } from "./client";
import type {
  LoginPayload,
  MobileSessionResponse,
  RegisterPayload,
} from "../../types/api";

function assertSession(
  data: Partial<MobileSessionResponse>,
): MobileSessionResponse {
  if (
    !data.user ||
    typeof data.accessToken !== "string" ||
    typeof data.refreshToken !== "string"
  ) {
    throw new Error("The server did not return a complete mobile session.");
  }

  return {
    user: data.user,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
  };
}

async function acceptSession(
  data: Partial<MobileSessionResponse>,
): Promise<MobileSessionResponse> {
  const session = assertSession(data);
  setAccessToken(session.accessToken);
  await saveRefreshToken(session.refreshToken);
  return session;
}

export async function loginAccount(
  payload: LoginPayload,
): Promise<MobileSessionResponse> {
  const { data } = await apiClient.post<Partial<MobileSessionResponse>>(
    "/auth/login",
    payload,
  );
  return acceptSession(data);
}

export async function registerAccount(
  payload: RegisterPayload,
): Promise<MobileSessionResponse> {
  const { data } = await apiClient.post<Partial<MobileSessionResponse>>(
    "/auth/register",
    payload,
  );
  return acceptSession(data);
}

let bootstrapPromise: Promise<MobileSessionResponse | null> | null = null;

export function bootstrapSession(): Promise<MobileSessionResponse | null> {
  if (!bootstrapPromise) {
    bootstrapPromise = refreshMobileSession().finally(() => {
      bootstrapPromise = null;
    });
  }

  return bootstrapPromise;
}

export async function logoutAccount(): Promise<void> {
  const refreshToken = await readRefreshToken();
  bootstrapPromise = null;

  try {
    await apiClient.post(
      "/auth/logout",
      refreshToken ? { refreshToken } : {},
    );
  } catch {
    // Always clear the local session even if the revoke request fails.
  } finally {
    await saveRefreshToken(null);
    setAccessToken(null);
  }
}
