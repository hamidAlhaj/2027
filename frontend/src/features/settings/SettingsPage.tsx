import { useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Download,
  LoaderCircle,
  Moon,
  Sun,
  Upload,
} from "lucide-react";

import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { PageHeader } from "../../components/ui/PageHeader";
import { ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { applyTheme } from "../../lib/theme";
import { exportBackup, restoreBackup } from "../../services/api/backup";
import { getApiErrorMessage } from "../../services/api/client";
import { getSettings, updateSettings } from "../../services/api/settings";
import { queryKeys } from "../../services/api/queryKeys";
import type {
  PlannerBackup,
  Settings,
  ThemePreference,
} from "../../types/api";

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

function downloadBackupJson(backup: PlannerBackup) {
  const blob = new Blob([JSON.stringify(backup, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `planner-2027-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function isPlannerBackupShape(value: unknown): value is PlannerBackup {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const candidate = value as { metadata?: unknown; data?: unknown };
  if (
    typeof candidate.metadata !== "object" ||
    candidate.metadata === null ||
    typeof candidate.data !== "object" ||
    candidate.data === null
  ) {
    return false;
  }

  const metadata = candidate.metadata as {
    app?: unknown;
    schemaVersion?: unknown;
  };

  return (
    metadata.app === "2027 Productivity Planner" &&
    metadata.schemaVersion === 1
  );
}

function restoredThemeFrom(payload: PlannerBackup): ThemePreference | null {
  const theme = payload.data?.settings?.theme;
  return theme === "light" || theme === "dark" ? theme : null;
}

interface PendingRestore {
  fileName: string;
  payload: PlannerBackup;
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(
    null,
  );

  const settingsQuery = useQuery({
    queryKey: queryKeys.settings,
    queryFn: getSettings,
  });

  const exportMutation = useMutation({
    mutationFn: exportBackup,
    onMutate: () => setBackupError(null),
    onSuccess: (backup) => {
      downloadBackupJson(backup);
      notify("Backup downloaded.");
    },
    onError: (error) => setBackupError(getApiErrorMessage(error)),
  });

  const restoreMutation = useMutation({
    mutationFn: (payload: PlannerBackup) => restoreBackup(payload),
    onMutate: () => setRestoreError(null),
    onSuccess: async (result, payload) => {
      const restoredTheme = restoredThemeFrom(payload);
      if (restoredTheme) applyTheme(restoredTheme);

      setPendingRestore(null);
      setBackupError(null);
      setRestoreError(null);
      notify(
        `Backup restored: ${result.totals.created} added, ${result.totals.updated} updated. Existing records not in the file were kept.`,
      );
      await queryClient.invalidateQueries();
    },
    onError: (error) => setRestoreError(getApiErrorMessage(error)),
  });

  const handleBackupFileChange = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;

    setBackupError(null);
    setRestoreError(null);

    try {
      const text = await file.text();
      let parsed: unknown;

      try {
        parsed = JSON.parse(text);
      } catch {
        setBackupError("The selected file is not valid JSON.");
        return;
      }

      if (!isPlannerBackupShape(parsed)) {
        setBackupError(
          "The selected file is not a version 1 backup exported from this planner.",
        );
        return;
      }

      setPendingRestore({ fileName: file.name, payload: parsed });
    } catch {
      setBackupError("Unable to read the selected file. Please try again.");
    }
  };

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

      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <div>
          <h3 className="text-base font-semibold text-text-primary">
            Data backup
          </h3>
          <p className="mt-1 max-w-2xl text-sm text-text-secondary">
            Download a complete JSON backup of goals, milestones, tasks,
            recurring templates, time entries, schedules and settings. Restoring
            merges records by ID and never deletes records that are already in
            the planner.
          </p>
        </div>

        {backupError ? (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-crimson/30 bg-crimson-soft px-3 py-2 text-sm font-medium text-crimson"
          >
            {backupError}
          </div>
        ) : null}

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Button
            variant="secondary"
            onClick={() => exportMutation.mutate()}
            loading={exportMutation.isPending}
            disabled={restoreMutation.isPending}
          >
            <Download size={16} />
            Download backup JSON
          </Button>
          <Button
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            loading={restoreMutation.isPending}
            disabled={exportMutation.isPending}
          >
            <Upload size={16} />
            Restore from file
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="Choose backup JSON file"
            tabIndex={-1}
            onChange={(event) => void handleBackupFileChange(event)}
          />
        </div>

        <div className="mt-4 rounded-lg border border-border bg-surface-muted/60 px-3 py-2 text-xs text-text-secondary">
          <p className="font-semibold text-text-primary">How restore works</p>
          <p className="mt-1">
            Records with the same ID are updated from the backup, missing records
            are added, and records that exist only in the planner are kept.
            Restore is transactional: if validation or a running-timer conflict
            fails, no data is changed.
          </p>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(pendingRestore)}
        onClose={() => {
          if (!restoreMutation.isPending) {
            setPendingRestore(null);
            setRestoreError(null);
          }
        }}
        onConfirm={() => {
          if (pendingRestore) restoreMutation.mutate(pendingRestore.payload);
        }}
        title="Restore backup?"
        description={
          pendingRestore
            ? `Restore "${pendingRestore.fileName}" into this planner?`
            : ""
        }
        confirmLabel="Restore backup"
        tone="primary"
        isPending={restoreMutation.isPending}
        error={restoreError}
      >
        <ul className="list-disc space-y-1 pl-5 text-xs">
          <li>
            Records with the same ID are updated from the backup and missing
            records are added.
          </li>
          <li>
            Records that already exist in the planner but are not in this file
            are kept; nothing is deleted.
          </li>
          <li>Settings from the backup, including the theme, are applied.</li>
          <li>
            If the restore fails validation or conflicts with a running timer,
            no changes are written.
          </li>
        </ul>
      </ConfirmDialog>
    </div>
  );
}
