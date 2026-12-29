import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Globe, LoaderCircle, Moon, Sun } from "lucide-react";

import { PageHeader } from "../../components/ui/PageHeader";
import { ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import { applyTheme } from "../../lib/theme";
import { getApiErrorMessage } from "../../services/api/client";
import { getSettings, updateSettings } from "../../services/api/settings";
import { queryKeys } from "../../services/api/queryKeys";
import type { Language, Settings, ThemePreference } from "../../types/api";

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    value: "light",
    label: "Light",
    description: "Bright surfaces with deep green accents.",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Dark",
    description: "Low-light surfaces with the same semantic tokens.",
    icon: Moon,
  },
];

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t, setLanguage } = useI18n();
  const [saveError, setSaveError] = useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: queryKeys.settings,
    queryFn: getSettings,
  });

  const languageMutation = useMutation({
    mutationFn: (language: Language) => updateSettings({ language }),
    onMutate: () => setSaveError(null),
    onError: (error) => setSaveError(getApiErrorMessage(error)),
    onSuccess: async (data) => {
      queryClient.setQueryData(queryKeys.settings, data);
      setLanguage(data.language);
      notify(t("Language preference saved."));
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings });
    },
  });

  const themeMutation = useMutation({
    mutationFn: (theme: ThemePreference) => updateSettings({ theme }),
    onMutate: async (theme) => {
      setSaveError(null);
      await queryClient.cancelQueries({ queryKey: queryKeys.settings });
      const previous = queryClient.getQueryData<Settings>(queryKeys.settings);

      applyTheme(theme);
      queryClient.setQueryData<Settings>(queryKeys.settings, (old) =>
        old ? { ...old, theme } : old,
      );

      return { previous };
    },
    onError: (error, _theme, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.settings, context.previous);
        applyTheme(context.previous.theme);
      }
      setSaveError(getApiErrorMessage(error));
    },
    onSuccess: async (data) => {
      queryClient.setQueryData(queryKeys.settings, data);
      applyTheme(data.theme);
      notify(t("Theme preference saved."));
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings });
    },
  });

  const header = (
    <PageHeader
      title={t("Settings")}
      description={t("Preferences are stored in PostgreSQL through the Settings API and applied across the whole application.")}
    />
  );

  if (settingsQuery.isPending) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingState label={t("Loading settings...")} />
      </div>
    );
  }

  if (settingsQuery.isError) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorState
          title={t("Unable to load settings")}
          message={getApiErrorMessage(settingsQuery.error)}
          onRetry={() => void settingsQuery.refetch()}
          isRetrying={settingsQuery.isFetching}
        />
      </div>
    );
  }

  const settings = settingsQuery.data;
  const isSaving = themeMutation.isPending;
  const isSavingLanguage = languageMutation.isPending;

  return (
    <div className="space-y-6">
      {header}

      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-text-primary">
              {t("Appearance")}
            </h3>
            <p className="mt-1 text-sm text-text-secondary">
              {t("Choose a theme. Selecting one saves it immediately and applies it across every page and dialog.")}
            </p>
          </div>
          {isSaving ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary"
            >
              <LoaderCircle size={14} className="animate-spin text-brand" />
              {t("Saving theme...")}
            </span>
          ) : null}
        </div>

        <fieldset className="mt-4" disabled={isSaving}>
          <legend className="sr-only">Theme</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              const selected = settings.theme === option.value;

              return (
                <label
                  key={option.value}
                  className={`relative flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition focus-within:ring-2 focus-within:ring-focus-ring ${
                    selected
                      ? "border-brand bg-brand-soft"
                      : "border-border bg-surface hover:bg-surface-hover"
                  } ${isSaving ? "cursor-wait opacity-80" : ""}`}
                >
                  <input
                    type="radio"
                    name="theme"
                    value={option.value}
                    checked={selected}
                    onChange={() => {
                      if (!selected && !isSaving) {
                        themeMutation.mutate(option.value);
                      }
                    }}
                    className="sr-only"
                  />
                  <span
                    className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                      selected
                        ? "bg-brand text-on-brand"
                        : "bg-surface-muted text-text-secondary"
                    }`}
                  >
                    <Icon size={19} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-text-primary">
                        {t(option.label)}
                      </span>
                      {selected ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-on-brand">
                          <Check size={12} />
                          {t("Active")}
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1 block text-sm text-text-secondary">
                      {t(option.description)}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {saveError ? (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-crimson/30 bg-crimson-soft px-3 py-2 text-sm font-medium text-crimson"
          >
            <p>{t("Could not save theme:")} {saveError}</p>
            <p className="mt-1 text-xs font-normal">
              {t("Your previous theme was restored. Select a theme to try again.")}
            </p>
          </div>
        ) : null}

        <p className="mt-4 text-xs text-text-muted">
          {t("The preference is persisted via")} <code>PATCH /api/settings</code> {t("and restored from")} <code>GET /api/settings</code> {t("on load.")}
        </p>
      </section>


      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-text-secondary">
            <Globe size={19} />
          </span>
          <div>
            <h3 className="text-base font-semibold text-text-primary">{t("Language")}</h3>
            <p className="mt-1 text-sm text-text-secondary">
              {t("Choose your preferred language. Arabic switches the layout to right-to-left.")}
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {([
            { value: "en" as const, label: "English", description: "Left-to-right layout" },
            { value: "ar" as const, label: "Arabic", description: "Right-to-left layout" },
          ]).map((option) => {
            const selected = settings.language === option.value;
            return (
              <button
                key={option.value}
                type="button"
                disabled={isSavingLanguage}
                onClick={() => {
                  if (!selected) languageMutation.mutate(option.value);
                }}
                className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-start transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-wait disabled:opacity-70 ${
                  selected
                    ? "border-brand bg-brand-soft"
                    : "border-border bg-surface hover:bg-surface-hover"
                }`}
              >
                <span>
                  <span className="block text-sm font-semibold text-text-primary">{t(option.label)}</span>
                  <span className="mt-1 block text-xs text-text-secondary">{t(option.description)}</span>
                </span>
                {selected ? <Check size={18} className="text-brand" /> : null}
              </button>
            );
          })}
        </div>
        {isSavingLanguage ? (
          <p role="status" className="mt-3 text-xs text-text-secondary">{t("Saving language...")}</p>
        ) : null}
      </section>

      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <h3 className="text-base font-semibold text-text-primary">
          {t("Planner year")}
        </h3>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-3xl font-semibold tracking-tight text-brand tabular-nums">
              2027
            </p>
            <p className="mt-1 max-w-xl text-sm text-text-secondary">
              {t("This planner is scoped to 2027. The planner year stored by the settings API is")}{" "}
              <span className="font-semibold text-text-primary tabular-nums">
                {settings.year}
              </span>
              ; {t("changing to other years is intentionally not exposed.")}
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-semibold text-text-secondary">
            {t("Fixed for this planner")}
          </span>
        </div>
      </section>
    </div>
  );
}
