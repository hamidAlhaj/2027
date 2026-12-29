import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";

import { useI18n } from "../../features/i18n/I18nContext";
import { getSettings } from "../../services/api/settings";
import { queryKeys } from "../../services/api/queryKeys";
import { useAppTheme } from "../../theme/ThemeContext";
import type { Language } from "../../types/api";

export function ServerThemeSync() {
  const { setTheme } = useAppTheme();
  const { language, setLanguage } = useI18n();
  const appliedServerLanguage = useRef<Language | null>(null);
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

  useEffect(() => {
    const remoteLanguage = data?.language;

    if (remoteLanguage !== "en" && remoteLanguage !== "ar") return;
    if (appliedServerLanguage.current === remoteLanguage) return;

    appliedServerLanguage.current = remoteLanguage;

    if (remoteLanguage !== language) {
      void setLanguage(remoteLanguage);
    }
  }, [data?.language, language, setLanguage]);

  return null;
}
