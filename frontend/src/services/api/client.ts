import axios, { type InternalAxiosRequestConfig } from "axios";

const baseURL = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api";

const requestConfig = {
  baseURL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10_000,
};

export const apiClient = axios.create({
  ...requestConfig,
  withCredentials: true,
});

// Dedicated client for cookie-based refresh calls so auth endpoints never
// recurse through the response interceptor.
const refreshClient = axios.create({
  ...requestConfig,
  withCredentials: true,
});

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let authFailureHandler: (() => void) | null = null;

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAuthFailureHandler(handler: (() => void) | null): void {
  authFailureHandler = handler;
}

/**
 * Rotates the HttpOnly refresh cookie and stores the new short-lived access
 * token in memory. Concurrent callers share one in-flight request so a
 * rotating refresh token is never replayed.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = refreshClient
      .post<{ accessToken?: unknown }>("/auth/refresh", {})
      .then((response) => {
        const token =
          typeof response.data?.accessToken === "string"
            ? response.data.accessToken
            : null;
        accessToken = token;
        return token;
      })
      .catch(() => {
        accessToken = null;
        return null;
      })
      .finally(() => {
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

    // Login, register, refresh and logout failures are handled by their
    // callers instead of triggering a refresh loop.
    if (url.startsWith("/auth/")) {
      return Promise.reject(error);
    }

    original._retry = true;

    const token = await refreshAccessToken();

    if (!token) {
      authFailureHandler?.();
      return Promise.reject(error);
    }

    original.headers.Authorization = `Bearer ${token}`;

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
      return "Unable to reach the API server. Check that the backend is running and try again.";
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
