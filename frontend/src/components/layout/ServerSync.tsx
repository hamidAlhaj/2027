import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

const SYNC_INTERVAL_MS = 10_000;

/**
 * Keeps open web/desktop views aligned with the shared PostgreSQL-backed API.
 * Timer pages additionally poll faster; this catches task, goal, recurring and
 * time-entry changes made from another device while a page stays mounted.
 */
export function ServerSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let inFlight = false;
    const refreshActiveQueries = async () => {
      if (inFlight || document.visibilityState !== "visible") return;
      inFlight = true;
      try {
        await queryClient.invalidateQueries({ refetchType: "active" });
      } finally {
        inFlight = false;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void refreshActiveQueries();
      }
    };

    const handleFocus = () => {
      void refreshActiveQueries();
    };

    const interval = window.setInterval(() => {
      void refreshActiveQueries();
    }, SYNC_INTERVAL_MS);

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [queryClient]);

  return null;
}
