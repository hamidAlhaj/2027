import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, LoaderCircle, Moon, Sun } from "lucide-react";

import { PageHeader } from "../../components/ui/PageHeader";
import { ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { applyTheme } from "../../lib/theme";
import { getApiErrorMessage } from "../../services/api/client";
import { getSettings, updateSettings } from "../../services/api/settings";
import { queryKeys } from "../../services/api/queryKeys";
import type { Settings, ThemePreference } from "../../types/api";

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
  const [saveError, setSaveError] = useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: queryKeys.settings,
    queryFn: getSettings,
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
      notify("Theme preference saved.");
      await queryClient.invalidateQueries({ queryKey: queryKeys.settings });
    },
  });

  const header = (
    <PageHeader
      title="Settings"
      description="Preferences are stored in PostgreSQL through the Settings API and applied across the whole application."
    />
  );

  if (settingsQuery.isPending) {
    return (
      <div className="space-y-6">
        {header}
        <LoadingState label="Loading settings..." />
      </div>
    );
  }

  if (settingsQuery.isError) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorState
          title="Unable to load settings"
          message={getApiErrorMessage(settingsQuery.error)}
          onRetry={() => void settingsQuery.refetch()}
          isRetrying={settingsQuery.isFetching}
        />
      </div>
    );
  }

  const settings = settingsQuery.data;
  const isSaving = themeMutation.isPending;

  return (
    <div className="space-y-6">
      {header}

      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-text-primary">
              Appearance
            </h3>
            <p className="mt-1 text-sm text-text-secondary">
              Choose a theme. Selecting one saves it immediately and applies it
              across every page and dialog.
            </p>
          </div>
          {isSaving ? (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary"
            >
              <LoaderCircle size={14} className="animate-spin text-brand" />
              Saving theme...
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
                        {option.label}
                      </span>
                      {selected ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-on-brand">
                          <Check size={12} />
                          Active
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1 block text-sm text-text-secondary">
                      {option.description}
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
            <p>Could not save theme: {saveError}</p>
            <p className="mt-1 text-xs font-normal">
              Your previous theme was restored. Select a theme to try again.
            </p>
          </div>
        ) : null}

        <p className="mt-4 text-xs text-text-muted">
          The preference is persisted via <code>PATCH /api/settings</code> and
          restored from <code>GET /api/settings</code> on load.
        </p>
      </section>

      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <h3 className="text-base font-semibold text-text-primary">
          Planner year
        </h3>
        <div className="mt-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-3xl font-semibold tracking-tight text-brand tabular-nums">
              2027
            </p>
            <p className="mt-1 max-w-xl text-sm text-text-secondary">
              This planner is scoped to 2027. The planner year stored by the
              settings API is{" "}
              <span className="font-semibold text-text-primary tabular-nums">
                {settings.year}
              </span>
              ; changing to other years is intentionally not exposed.
            </p>
          </div>
          <span className="shrink-0 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-semibold text-text-secondary">
            Fixed for this planner
          </span>
        </div>
      </section>
    </div>
  );
}
