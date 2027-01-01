import { useEffect } from "react";
import { AppState } from "react-native";
import { useQueryClient } from "@tanstack/react-query";

const SYNC_INTERVAL_MS = 10_000;

/**
 * Keeps open mobile views aligned with the shared PostgreSQL-backed API.
 * Timer screens additionally poll faster; this catches task, goal, recurring
 * and time-entry changes made from another device while a screen stays open.
 */
export function ServerSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let inFlight = false;
    const refreshActiveQueries = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        await queryClient.invalidateQueries({ refetchType: "active" });
      } finally {
        inFlight = false;
      }
    };

    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        void refreshActiveQueries();
      }
    });

    const interval = setInterval(() => {
      if (AppState.currentState === "active") {
        void refreshActiveQueries();
      }
    }, SYNC_INTERVAL_MS);

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [queryClient]);

  return null;
}
