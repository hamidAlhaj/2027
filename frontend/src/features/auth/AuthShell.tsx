import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useI18n } from "../i18n/I18nContext";

export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { t, language, setLanguage, isRTL } = useI18n();
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-app-bg px-4 py-10 text-text-primary">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-brand-soft blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-brand-soft-strong/70 blur-3xl"
      />

      <div className="relative w-full max-w-md">
        <div className={`mb-6 flex items-center ${isRTL ? "flex-row-reverse" : ""} justify-between gap-3`}>
          <Link
            to="/"
            className="flex items-center gap-3 rounded-xl px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <img
              src="/logo-icon.png"
              alt=""
              className="h-12 w-12 rounded-xl border border-border object-cover shadow-sm"
            />
            <span>
              <span className="block text-xl font-bold tracking-tight text-text-primary">
                2027
              </span>
              <span className="block text-xs text-text-muted">
                {t("Personal Planner")}
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={() => setLanguage(language === "en" ? "ar" : "en")}
            className="rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-text-secondary transition hover:bg-surface-hover hover:text-text-primary"
            aria-label={t("Switch language")}
          >
            {language === "en" ? "العربية" : "English"}
          </button>
        </div>

        <div className="rounded-2xl border border-border bg-surface p-6 shadow-xl sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-text-secondary">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>

        <p className="mt-6 text-center text-xs text-text-muted">
          <Link
            to="/"
            className="font-medium text-brand hover:underline"
          >
            ← {t("Back to home")}
          </Link>
        </p>
      </div>
    </div>
  );
}
