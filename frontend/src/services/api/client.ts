import axios from "axios";

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:3000/api",
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10_000,
});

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
