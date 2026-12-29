import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { I18nManager } from "react-native";
import { reloadAppAsync } from "expo";
import * as SecureStore from "expo-secure-store";

import type { Language } from "../../types/api";
import { ARABIC_TRANSLATIONS } from "./translations";

const LANGUAGE_KEY = "planner.language";

I18nManager.allowRTL(true);

interface I18nContextValue {
  language: Language;
  isRTL: boolean;
  t: (text: string, params?: Record<string, string | number>) => string;
  setLanguage: (
    language: Language,
    options?: { persist?: boolean; reload?: boolean },
  ) => Promise<void>;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function applyNativeDirection(language: Language, shouldReload: boolean) {
  const shouldRtl = language === "ar";

  if (I18nManager.isRTL !== shouldRtl) {
    I18nManager.allowRTL(shouldRtl);
    I18nManager.forceRTL(shouldRtl);

    if (shouldReload) {
      void reloadAppAsync().catch(() => undefined);
    }
  }
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>("en");

  useEffect(() => {
    let cancelled = false;

    void SecureStore.getItemAsync(LANGUAGE_KEY)
      .then((stored) => {
        if (cancelled || (stored !== "ar" && stored !== "en")) return;

        setLanguageState(stored);
        applyNativeDirection(stored, true);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, []);

  const setLanguage = useCallback(
    async (
      nextLanguage: Language,
      options?: { persist?: boolean; reload?: boolean },
    ) => {
      setLanguageState(nextLanguage);

      if (options?.persist !== false) {
        try {
          await SecureStore.setItemAsync(LANGUAGE_KEY, nextLanguage);
        } catch {
          // Keep the in-memory preference when SecureStore is unavailable.
        }
      }

      applyNativeDirection(nextLanguage, options?.reload !== false);
    },
    [],
  );

  const t = useCallback(
    (text: string, params?: Record<string, string | number>) => {
      let translated =
        language === "ar" ? (ARABIC_TRANSLATIONS[text] ?? text) : text;

      if (params) {
        for (const [key, value] of Object.entries(params)) {
          translated = translated.replaceAll(`{${key}}`, String(value));
        }
      }

      return translated;
    },
    [language],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      isRTL: language === "ar",
      t,
      setLanguage,
    }),
    [language, t, setLanguage],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);

  if (!context) {
    throw new Error("useI18n must be used inside I18nProvider");
  }

  return context;
}
