import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

import { applyTheme } from "../../lib/theme";
import { getSettings } from "../../services/api/settings";
import { queryKeys } from "../../services/api/queryKeys";

export function ThemeSync() {
  const { data } = useQuery({
    queryKey: queryKeys.settings,
    queryFn: getSettings,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (data?.theme === "light" || data?.theme === "dark") {
      applyTheme(data.theme);
    }
  }, [data?.theme]);

  return null;
}
