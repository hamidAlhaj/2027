import axios, { type InternalAxiosRequestConfig } from "axios";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import type { MobileSessionResponse } from "../../types/api";

const configuredUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, "");

export const IS_API_URL_CONFIGURED = Boolean(configuredUrl);

export const API_BASE_URL =
  configuredUrl ||
  (__DEV__
    ? Platform.OS === "android"
      ? "http://10.0.2.2:3000/api"
      : "http://localhost:3000/api"
    : "");

const REFRESH_TOKEN_KEY = "planner.refreshToken";

const requestConfig = {
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
    "X-Client-Platform": "mobile",
  },
  timeout: 15_000,
};

export const apiClient = axios.create(requestConfig);

// Dedicated client for token refresh calls so auth endpoints never recurse
// through the response interceptor.
const refreshClient = axios.create(requestConfig);

let accessToken: string | null = null;
let refreshPromise: Promise<MobileSessionResponse | null> | null = null;
let authFailureHandler: (() => void) | null = null;

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function setAuthFailureHandler(handler: (() => void) | null): void {
  authFailureHandler = handler;
}

export async function saveRefreshToken(token: string | null): Promise<void> {
  try {
    if (token) {
      await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
    }
  } catch {
    // SecureStore may be unavailable in some non-native environments; the
    // active session still works in memory until the app is restarted.
  }
}

export async function readRefreshToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
  } catch {
    return null;
  }
}

/**
 * Rotates the refresh token stored in Expo SecureStore and keeps the new
 * short-lived access token in memory. Concurrent callers share one in-flight
 * request so a rotating refresh token is never replayed.
 */
export function refreshMobileSession(): Promise<MobileSessionResponse | null> {
  if (!refreshPromise) {
    const current = (async (): Promise<MobileSessionResponse | null> => {
      const stored = await readRefreshToken();

      if (!stored) return null;

      try {
        const { data } = await refreshClient.post<
          Partial<MobileSessionResponse>
        >("/auth/refresh", { refreshToken: stored });

        if (
          !data.user ||
          typeof data.accessToken !== "string" ||
          typeof data.refreshToken !== "string"
        ) {
          return null;
        }

        accessToken = data.accessToken;
        await saveRefreshToken(data.refreshToken);

        return {
          user: data.user,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
        };
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 401) {
          accessToken = null;
          await saveRefreshToken(null);
        }

        return null;
      }
    })();

    refreshPromise = current.finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

apiClient.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error) || error.response?.status !== 401) {
      return Promise.reject(error);
    }

    const original = error.config as RetryableRequestConfig | undefined;

    if (!original || original._retry) {
      return Promise.reject(error);
    }

    const url = original.url ?? "";

    if (url.startsWith("/auth/")) {
      return Promise.reject(error);
    }

    original._retry = true;

    const session = await refreshMobileSession();

    if (!session) {
      authFailureHandler?.();
      return Promise.reject(error);
    }

    original.headers.Authorization = `Bearer ${session.accessToken}`;

    return apiClient.request(original);
  },
);

export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const responseData: unknown = error.response?.data;

    if (typeof responseData === "object" && responseData !== null) {
      const message = (responseData as { message?: unknown }).message;

      if (typeof message === "string" && message.trim().length > 0) {
        return message;
      }

      if (
        Array.isArray(message) &&
        message.length > 0 &&
        message.every((item): item is string => typeof item === "string")
      ) {
        return message.join(", ");
      }
    }

    if (error.code === "ECONNABORTED") {
      return "The request timed out. Please try again.";
    }

    if (!error.response) {
      return "Unable to reach the API server. Check your connection and that EXPO_PUBLIC_API_URL points to the backend.";
    }

    if (error.response.status >= 500) {
      return "The server encountered an error. Please try again.";
    }

    return `Request failed with status ${error.response.status}.`;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "An unexpected error occurred while loading data.";
}
