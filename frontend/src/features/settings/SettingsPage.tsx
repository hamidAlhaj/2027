import { useRef, useState, type ChangeEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Briefcase,
  Check,
  Code,
  Download,
  Globe,
  LayoutDashboard,
  LoaderCircle,
  Mail,
  Monitor,
  Moon,
  Phone,
  Sun,
  Upload,
} from "lucide-react";

import { Button } from "../../components/ui/Button";
import { ConfirmDialog } from "../../components/ui/ConfirmDialog";
import { PageHeader } from "../../components/ui/PageHeader";
import { ErrorState, LoadingState } from "../../components/ui/States";
import { useToast } from "../../components/ui/Toast";
import { useI18n } from "../i18n/I18nContext";
import { DashboardContent } from "../dashboard/DashboardPage";
import { applyTheme } from "../../lib/theme";
import { resolveDesktopDownloads } from "../../lib/desktopDownloads";
import { resolveMobileDownloads } from "../../lib/mobileDownloads";
import { exportBackup, restoreBackup } from "../../services/api/backup";
import { getApiErrorMessage } from "../../services/api/client";
import { getSettings, updateSettings } from "../../services/api/settings";
import { queryKeys } from "../../services/api/queryKeys";
import type { Language, PlannerBackup, Settings, ThemePreference } from "../../types/api";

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

interface PendingRestore {
  fileName: string;
  payload: PlannerBackup;
}

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const { t, setLanguage } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get("tab");
  type SettingsTab = "dashboard" | "appearance" | "language" | "data" | "desktop";
  const activeTab: SettingsTab =
    requestedTab === "appearance" ||
    requestedTab === "language" ||
    requestedTab === "data" ||
    requestedTab === "desktop"
      ? requestedTab
      : "dashboard";
  const setActiveTab = (tab: SettingsTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === "dashboard") {
      next.delete("tab");
    } else {
      next.set("tab", tab);
    }
    setSearchParams(next, { replace: true });
  };

  const settingsQuery = useQuery({
    queryKey: queryKeys.settings,
    queryFn: getSettings,
  });

  const exportMutation = useMutation({
    mutationFn: exportBackup,
    onMutate: () => setBackupError(null),
    onSuccess: (backup) => {
      downloadBackupJson(backup);
      notify(t("Backup downloaded."));
    },
    onError: (error) => setBackupError(getApiErrorMessage(error)),
  });

  const restoreMutation = useMutation({
    mutationFn: (payload: PlannerBackup) => restoreBackup(payload),
    onMutate: () => setRestoreError(null),
    onSuccess: async (result, payload) => {
      const restoredTheme = payload.data.settings.theme;
      const restoredLanguage = payload.data.settings.language ?? "en";
      if (restoredTheme === "light" || restoredTheme === "dark") {
        applyTheme(restoredTheme);
      }
      setLanguage(restoredLanguage);
      setPendingRestore(null);
      setBackupError(null);
      setRestoreError(null);
      notify(
        t("Backup restored:") + ` ${result.totals.created} ` +
        t("records added,") + ` ${result.totals.updated} ` +
        t("records updated. Existing records were kept."),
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
      const content = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(content);
      } catch {
        setBackupError(t("The selected file is not valid JSON."));
        return;
      }

      if (!isPlannerBackupShape(parsed)) {
        setBackupError(t("The selected file is not a supported 2027 Map backup."));
        return;
      }

      setPendingRestore({ fileName: file.name, payload: parsed });
    } catch {
      setBackupError(t("Unable to read the selected file. Please try again."));
    }
  };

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

  const settings = settingsQuery.data;
  const downloads = resolveMobileDownloads();
  const desktopDownloads = resolveDesktopDownloads();
  const isSaving = themeMutation.isPending;
  const isSavingLanguage = languageMutation.isPending;

  const tabs: Array<{
    id: SettingsTab;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "appearance", label: "Appearance", icon: Sun },
    { id: "language", label: "Language", icon: Globe },
    { id: "data", label: "Data backup", icon: Download },
    { id: "desktop", label: "Desktop app", icon: Monitor },
  ];

  const settingsBody = settingsQuery.isPending ? (
    <LoadingState label={t("Loading settings...")} />
  ) : settingsQuery.isError ? (
    <ErrorState
      title={t("Unable to load settings")}
      message={getApiErrorMessage(settingsQuery.error)}
      onRetry={() => void settingsQuery.refetch()}
      isRetrying={settingsQuery.isFetching}
    />
  ) : settings ? (
    <>
      {activeTab === "appearance" ? (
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
            <p>{t("Could not save preference:")} {saveError}</p>
            <p className="mt-1 text-xs font-normal">
              {t("Your previous preference was kept. Please try again.")}
            </p>
          </div>
        ) : null}

        <p className="mt-4 text-xs text-text-muted">
          {t("The preference is persisted via")} <code>PATCH /api/settings</code> {t("and restored from")} <code>GET /api/settings</code> {t("on load.")}
        </p>
      </section>
      ) : null}

      {activeTab === "language" ? (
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
      ) : null}

      {activeTab === "desktop" ? (
      <section
        aria-label={t("Windows desktop app")}
        className="rounded-xl border border-border bg-surface p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <Monitor size={19} />
            </span>
            <div>
              <h3 className="text-base font-semibold text-text-primary">
                {t("Windows desktop app")}
              </h3>
              <p className="mt-1 max-w-2xl text-sm text-text-secondary">
                {t("Download the Windows installer for the full desktop experience, or use the portable ZIP without installation.")}
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-border bg-surface-muted px-3 py-1 text-xs font-semibold text-text-secondary tabular-nums">
            {t("Version")} {desktopDownloads.version}
          </span>
        </div>

        {desktopDownloads.installer ? (
          <div className="mt-5 grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
            <div className="rounded-xl border border-border bg-surface-muted p-4">
              <p className="text-sm font-semibold text-text-primary">
                {t("Windows installer")}
              </p>
              <p className="mt-1 text-sm text-text-secondary">
                {t("Includes desktop and Start menu shortcuts plus an uninstaller.")}
              </p>
              <p className="mt-3 text-xs font-medium text-text-muted">
                {t("Windows 10/11 (64-bit)")}
                {desktopDownloads.installerSizeLabel
                  ? ` · ${desktopDownloads.installerSizeLabel}`
                  : ""}
              </p>
              <a
                href={desktopDownloads.installer.url}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover"
              >
                <Download size={16} />
                {t("Download for Windows")}
              </a>
              <p className="mt-3 text-xs text-text-muted">
                {t("Direct link to the public GitHub Release installer.")}
              </p>
            </div>

            <div className="rounded-xl border border-border p-4">
              <p className="text-sm font-semibold text-text-primary">
                {t("Portable ZIP")}
              </p>
              <p className="mt-1 text-sm text-text-secondary">
                {t("Unzip and run 2027Map.exe without installing.")}
              </p>
              {desktopDownloads.portable ? (
                <a
                  href={desktopDownloads.portable.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-text-primary shadow-sm transition hover:bg-surface-hover"
                >
                  <Download size={16} />
                  {t("Download portable ZIP")}
                </a>
              ) : null}
              <p className="mt-3 text-xs text-text-muted">
                {t("Same account, backend and PostgreSQL data as the website and mobile app.")}
              </p>
            </div>
          </div>
        ) : null}

        <p className="mt-4 text-xs text-text-muted">
          <a
            href={desktopDownloads.releaseUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-brand underline-offset-2 hover:underline"
          >
            {t("View release notes on GitHub")}
          </a>
          {" · "}
          {t("Windows may show a SmartScreen prompt because the installer is not code-signed; choose More info → Run anyway.")}
        </p>
      </section>
      ) : null}

      {activeTab === "data" ? (
      <>
      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <div>
          <h3 className="text-base font-semibold text-text-primary">{t("Data backup")}</h3>
          <p className="mt-1 max-w-2xl text-sm text-text-secondary">
            {t("Download a JSON copy of your goals, tasks, milestones, time entries, schedules and settings. Restoring merges records and does not delete other existing records.")}
          </p>
        </div>

        {backupError ? (
          <p role="alert" className="mt-4 rounded-lg border border-crimson/30 bg-crimson-soft px-3 py-2 text-sm font-medium text-crimson">
            {backupError}
          </p>
        ) : null}

        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Button
            variant="secondary"
            onClick={() => exportMutation.mutate()}
            loading={exportMutation.isPending}
            disabled={restoreMutation.isPending}
          >
            <Download size={16} />
            {t("Download backup JSON")}
          </Button>
          <Button
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={exportMutation.isPending || restoreMutation.isPending}
          >
            <Upload size={16} />
            {t("Restore from file")}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label={t("Choose backup JSON file")}
            tabIndex={-1}
            onChange={(event) => void handleBackupFileChange(event)}
          />
        </div>

        <p className="mt-4 text-xs text-text-muted">
          {t("Restoring updates matching records, adds missing records and keeps records not present in the file. If validation fails, the transaction is rolled back.")}
        </p>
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
        title={t("Restore backup?")}
        description={
          pendingRestore
            ? t("Restore backup file:") + ` ${pendingRestore.fileName}?`
            : ""
        }
        confirmLabel={t("Restore backup")}
        cancelLabel={t("Cancel")}
        tone="primary"
        isPending={restoreMutation.isPending}
        error={restoreError}
      >
        <ul className="list-disc space-y-1 ps-5 text-xs">
          <li>{t("Records with matching IDs are updated and missing records are added.")}</li>
          <li>{t("Existing records not included in the backup are kept.")}</li>
          <li>{t("Your theme and language preferences are restored.")}</li>
          <li>{t("A restore conflict or validation error rolls back the whole operation.")}</li>
        </ul>
      </ConfirmDialog>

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
      </>
      ) : null}
    </>
  ) : null;

  return (
    <div className="space-y-6">
      {header}

      <nav
        role="tablist"
        aria-label={t("Settings sections")}
        className="flex flex-wrap gap-2 rounded-xl border border-border bg-surface p-2 shadow-sm"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring ${
                selected
                  ? "bg-brand text-on-brand shadow-sm"
                  : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
              }`}
            >
              <Icon size={16} />
              {t(tab.label)}
            </button>
          );
        })}
      </nav>

      {activeTab === "dashboard" ? (
        <section
          role="tabpanel"
          aria-label={t("Dashboard")}
          className="rounded-xl border border-border bg-surface p-5 shadow-sm"
        >
          <div className="mb-4 flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <LayoutDashboard size={19} />
            </span>
            <div>
              <h2 className="text-base font-semibold text-text-primary">
                {t("Dashboard")}
              </h2>
              <p className="mt-1 text-sm text-text-secondary">
                {t("View your overview summary of goals, tasks, tracked time and upcoming milestones.")}
              </p>
            </div>
          </div>
          <DashboardContent embedded />
        </section>
      ) : (
        <div role="tabpanel">{settingsBody}</div>
      )}

      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <div>
          <h3 className="text-base font-semibold text-text-primary">
            {t("Developer & Contact")}
          </h3>
          <p className="mt-1 text-sm text-text-secondary">
            {t("Hamid Alhaj")} · {t("Full-Stack Developer")}
          </p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <a
            href="mailto:hamid2alden2alhaj@gmail.com"
            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-text-secondary transition hover:bg-surface-hover hover:text-text-primary"
          >
            <Mail size={16} /> hamid2alden2alhaj@gmail.com
          </a>
          <a
            href="tel:+963937990517"
            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-text-secondary transition hover:bg-surface-hover hover:text-text-primary"
          >
            <Phone size={16} /> +963 937 990 517
          </a>
          <a
            href="https://github.com/hamidAlhaj"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-text-secondary transition hover:bg-surface-hover hover:text-text-primary"
          >
            <Code size={16} /> {t("GitHub")}
          </a>
          <a
            href="https://www.linkedin.com/in/hamid-al-haj-63437b410/"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-text-secondary transition hover:bg-surface-hover hover:text-text-primary"
          >
            <Briefcase size={16} /> {t("LinkedIn")}
          </a>
          <a
            href="https://x.com/HamidAlhaj_JS"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-text-secondary transition hover:bg-surface-hover hover:text-text-primary"
          >
            {t("X")} · @HamidAlhaj_JS
          </a>
          <a
            href="https://hamid-portfolio-11.onrender.com"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm text-text-secondary transition hover:bg-surface-hover hover:text-text-primary"
          >
            {t("Portfolio")}
          </a>
        </div>
        <a
          href="https://wa.me/963937990517"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand transition hover:bg-brand-hover"
        >
          {t("Contact on WhatsApp")}
        </a>
        {downloads.android || desktopDownloads.installer ? (
          <div className="mt-5 border-t border-border pt-4">
            <h4 className="text-sm font-semibold text-text-primary">
              {t("Apps & downloads")}
            </h4>
            <p className="mt-1 text-sm text-text-secondary">
              {t("Install the latest 2027 Map on Android or Windows.")}
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              {downloads.android ? (
                <a
                  href={downloads.android.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand transition hover:bg-brand-hover"
                >
                  <Download size={16} aria-hidden="true" /> {t("Download Android APK")}
                </a>
              ) : null}
              {desktopDownloads.installer ? (
                <a
                  href={desktopDownloads.installer.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-text-primary transition hover:bg-surface-hover"
                >
                  <Monitor size={16} aria-hidden="true" /> {t("Download Windows (.exe)")}
                </a>
              ) : null}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-text-muted">
            {t(
              "Android download will appear here when the APK release is available.",
            )}
          </p>
        )}
      </section>
    </div>
  );
}
