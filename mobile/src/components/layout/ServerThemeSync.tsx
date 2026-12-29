import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

import { getSettings } from "../../services/api/settings";
import { queryKeys } from "../../services/api/queryKeys";
import { useAppTheme } from "../../theme/ThemeContext";

export function ServerThemeSync() {
  const { setTheme } = useAppTheme();
  const { data } = useQuery({
    queryKey: queryKeys.settings,
    queryFn: getSettings,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (data?.theme === "light" || data?.theme === "dark") {
      setTheme(data.theme);
    }
  }, [data?.theme, setTheme]);

  return null;
}
