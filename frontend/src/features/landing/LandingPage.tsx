import { Link } from "react-router-dom";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckSquare,
  Clock3,
  Download,
  Monitor,
  Repeat2,
  ShieldCheck,
  Smartphone,
  Target,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { resolveDesktopDownloads } from "../../lib/desktopDownloads";
import { resolveMobileDownloads } from "../../lib/mobileDownloads";
import { useI18n } from "../i18n/I18nContext";

const FEATURES: Array<{
  icon: LucideIcon;
  title: string;
  description: string;
}> = [
  {
    icon: Target,
    title: "Goals & milestones",
    description:
      "Turn big ambitions into measurable targets and track progress automatically.",
  },
  {
    icon: CheckSquare,
    title: "Tasks & subtasks",
    description:
      "Organise work by status, priority, due date and custom order with nested subtasks.",
  },
  {
    icon: CalendarDays,
    title: "Calendar & schedules",
    description:
      "See deadlines, milestones and planned time blocks together in one clear view.",
  },
  {
    icon: Clock3,
    title: "Time tracking",
    description:
      "Start a timer or log past sessions. Tracked minutes roll up into your goals.",
  },
  {
    icon: Repeat2,
    title: "Recurring tasks",
    description:
      "Generate daily, weekly or monthly occurrences without duplicates.",
  },
  {
    icon: ShieldCheck,
    title: "Private workspace",
    description:
      "Every account has its own isolated goals, tasks, time entries and settings.",
  },
];

const HERO_HIGHLIGHTS = [
  "Goals, milestones and tasks in one place",
  "Calendar, schedules and time tracking together",
  "Private account with secure session handling",
];

export default function LandingPage() {
  const { t, language, setLanguage, isRTL } = useI18n();
  const downloads = resolveMobileDownloads();
  const desktopDownloads = resolveDesktopDownloads();
  const hasDownloads = Boolean(downloads.android || downloads.ios);

  return (
    <div dir={isRTL ? "rtl" : "ltr"} className="min-h-screen bg-app-bg text-text-primary">
      <header className="sticky top-0 z-40 border-b border-border/80 bg-surface/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            <img
              src="/logo-icon.png"
              alt={t("2027 Map logo")}
              className="h-9 w-9 rounded-lg border border-border object-cover shadow-sm"
            />
            <span className="text-base font-bold leading-tight text-text-primary">
              {t("2027 Map")}
            </span>
          </Link>

          <nav
            aria-label={t("Landing navigation")}
            className="hidden items-center gap-6 text-sm font-medium text-text-secondary md:flex"
          >
            <a href="#features" className="transition hover:text-text-primary">
              {t("Features")}
            </a>
            <a href="#desktop" className="transition hover:text-text-primary">
              {t("Desktop app")}
            </a>
            {hasDownloads ? (
              <a href="#mobile" className="transition hover:text-text-primary">
                {t("Mobile app")}
              </a>
            ) : null}
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setLanguage(language === "en" ? "ar" : "en")}
              className="rounded-lg border border-border px-2.5 py-2 text-xs font-semibold text-text-secondary transition hover:bg-surface-hover"
              aria-label={t("Switch language")}
            >
              {language === "en" ? "العربية" : "English"}
            </button>
            <Link
              to="/login"
              className="rounded-lg px-2.5 py-2 text-sm font-semibold text-text-secondary transition hover:bg-surface-hover hover:text-text-primary sm:px-3"
            >
              {t("Sign in")}
            </Link>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover"
            >
              {t("Get started")}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-28 top-0 h-80 w-80 rounded-full bg-brand-soft blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 top-24 h-96 w-96 rounded-full bg-brand-soft-strong/60 blur-3xl"
          />

          <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-12 lg:px-8 lg:py-24">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
                <Target size={14} aria-hidden="true" />
                {t("Plan your year, one focused day at a time")}
              </span>
              <h1 className="mt-5 text-4xl font-bold tracking-tight text-text-primary sm:text-5xl lg:text-6xl">
                {t("Own your")} <span className="text-brand">2027</span>.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-text-secondary sm:text-lg">
                {t("A focused productivity planner that brings your goals, milestones, tasks, calendar and time tracking together — with a private workspace for every account.")}
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover"
                >
                  {t("Create your free account")}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-4 py-2.5 text-sm font-semibold text-text-primary shadow-sm transition hover:bg-surface-hover"
                >
                  {t("Sign in to your planner")}
                </Link>
              </div>

              <ul className="mt-8 space-y-2.5 text-sm text-text-secondary">
                {HERO_HIGHLIGHTS.map((highlight) => (
                  <li key={highlight} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                      <Check size={13} aria-hidden="true" />
                    </span>
                    {t(highlight)}
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative mx-auto w-full max-w-md">
              <div
                aria-hidden="true"
                className="absolute inset-4 rotate-3 rounded-3xl bg-brand-soft-strong"
              />
              <div className="relative rounded-3xl border border-border bg-surface p-6 shadow-2xl sm:p-8">
                <div className="flex flex-col items-center text-center">
                  <img
                    src="/logo-icon.png"
                    alt={t("2027 Map app icon")}
                    className="h-28 w-28 rounded-3xl border border-border object-cover shadow-lg sm:h-32 sm:w-32"
                  />
                  <h2 className="mt-5 text-xl font-bold tracking-tight text-text-primary">
                    {t("A calmer way to plan 2027")}
                  </h2>
                  <p className="mt-2 max-w-sm text-sm text-text-secondary">
                    {t("Everything you need to set direction, plan the work and see where your time actually goes.")}
                  </p>
                </div>

                <div className="mt-6 space-y-2.5">
                  {[
                    { icon: Target, label: "Goal progress from real tracked time" },
                    { icon: CalendarDays, label: "Schedules and deadlines on one calendar" },
                    { icon: Clock3, label: "One-tap timers and session history" },
                  ].map(({ icon: Icon, label }) => (
                    <div
                      key={label}
                      className="flex items-center gap-3 rounded-xl border border-border bg-surface-muted px-3.5 py-3"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                        <Icon size={16} aria-hidden="true" />
                      </span>
                      <span className="text-sm font-medium text-text-primary">
                        {t(label)}
                      </span>
                    </div>
                  ))}
                </div>

                <p className="mt-5 text-center text-xs text-text-muted">
                  {t("Private by default · Light and dark themes")}
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          id="features"
          className="border-t border-border bg-surface-muted/60 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand">
                {t("Everything in one planner")}
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">
                {t("From yearly vision to daily focus")}
              </h2>
              <p className="mt-3 text-base text-text-secondary">
                {t("Keep the big picture and the next action in the same place. Progress stays connected from goals all the way down to tracked minutes.")}
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <article
                  key={title}
                  className="rounded-2xl border border-border bg-surface p-5 shadow-sm transition hover:border-border-strong"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <Icon size={19} aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-text-primary">
                    {t(title)}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-text-secondary">
                    {t(description)}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section
          id="desktop"
          className="border-t border-border bg-surface-muted/60 py-16 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
                  <Monitor size={14} aria-hidden="true" />
                  {t("Windows desktop app")}
                </span>
                <h2 className="mt-3 text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">
                  {t("Plan on your Windows desktop")}
                </h2>
                <p className="mt-3 max-w-xl text-base text-text-secondary">
                  {t("Native Windows app connected to the same account, backend and PostgreSQL data as the website and mobile app.")}
                </p>
                <p className="mt-2 text-sm text-text-muted">
                  {t("Version")} {desktopDownloads.version}
                  {desktopDownloads.installerSizeLabel
                    ? ` · ${desktopDownloads.installerSizeLabel}`
                    : ""}
                </p>
              </div>

              <div className="flex flex-col rounded-2xl border border-border bg-surface p-5 shadow-sm">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                  <Monitor size={19} aria-hidden="true" />
                </span>
                <h3 className="mt-4 text-base font-semibold text-text-primary">
                  {t("2027 Map for Windows")}
                </h3>
                <p className="mt-1 flex-1 text-sm text-text-secondary">
                  {t("Download the Windows installer for the full desktop experience, or use the portable ZIP without installation.")}
                </p>
                <p className="mt-3 text-xs font-medium text-text-muted">
                  {t("Windows 10/11 (64-bit)")}
                  {desktopDownloads.installerSizeLabel
                    ? ` · ${t("Installer")} · ${desktopDownloads.installerSizeLabel}`
                    : ""}
                </p>
                <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  {desktopDownloads.installer ? (
                    <a
                      href={desktopDownloads.installer.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover"
                    >
                      <Download size={16} aria-hidden="true" />
                      {t("Download for Windows")}
                    </a>
                  ) : null}
                  {desktopDownloads.portable ? (
                    <a
                      href={desktopDownloads.portable.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-semibold text-text-primary shadow-sm transition hover:bg-surface-hover"
                    >
                      <Download size={16} aria-hidden="true" />
                      {t("Download portable ZIP")}
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </section>

        {hasDownloads ? (
          <section id="mobile" className="py-16 sm:py-20">
            <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
              <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
                    <Smartphone size={14} aria-hidden="true" />
                    {t("Mobile app")}
                  </span>
                  <h2 className="mt-3 text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">
                    {t("Take your 2027 Map with you")}
                  </h2>
                  <p className="mt-3 text-base text-text-secondary">
                    {t("The native mobile app uses the same secure API as the website, so your goals, tasks, calendar and tracked time stay in sync wherever you plan.")}
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {downloads.android ? (
                    <div className="flex flex-col rounded-2xl border border-border bg-surface p-5 shadow-sm">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                        <Smartphone size={19} aria-hidden="true" />
                      </span>
                      <h3 className="mt-4 text-base font-semibold text-text-primary">
                        {t("Android")}
                      </h3>
                      <p className="mt-1 flex-1 text-sm text-text-secondary">
                        {t(downloads.android.description)}
                      </p>
                      <a
                        href={downloads.android.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover"
                      >
                        <Download size={16} aria-hidden="true" />
                        {t(downloads.android.label)}
                      </a>
                    </div>
                  ) : null}

                  {downloads.ios ? (
                    <div className="flex flex-col rounded-2xl border border-border bg-surface p-5 shadow-sm">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand">
                        <Smartphone size={19} aria-hidden="true" />
                      </span>
                      <h3 className="mt-4 text-base font-semibold text-text-primary">
                        {t("iPhone & iPad")}
                      </h3>
                      <p className="mt-1 flex-1 text-sm text-text-secondary">
                        {t(downloads.ios.description)}
                      </p>
                      <a
                        href={downloads.ios.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand shadow-sm transition hover:bg-brand-hover"
                      >
                        <Download size={16} aria-hidden="true" />
                        {t(downloads.ios.label)}
                      </a>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        <section className="pb-16 sm:pb-24">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="relative overflow-hidden rounded-3xl bg-brand px-6 py-10 text-on-brand shadow-xl sm:px-10 sm:py-12">
              <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                    {t("Ready to plan your 2027?")}
                  </h2>
                  <p className="mt-2 max-w-xl text-sm opacity-90 sm:text-base">
                    {t("Create an account in seconds and start turning your goals into focused, trackable progress.")}
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Link
                    to="/register"
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-surface px-4 py-2.5 text-sm font-semibold text-text-primary shadow-sm transition hover:bg-surface-hover"
                  >
                    {t("Create your account")}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                  <Link
                    to="/login"
                    className="inline-flex items-center justify-center rounded-lg border border-on-brand/40 px-4 py-2.5 text-sm font-semibold text-on-brand transition hover:bg-on-brand/10"
                  >
                    {t("Sign in")}
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface py-8">
        <div className="mx-auto flex max-w-6xl flex-col gap-5 px-4 text-sm text-text-muted sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo-icon.png"
                alt=""
                className="h-7 w-7 rounded-lg border border-border object-cover"
              />
              <span className="font-semibold text-text-secondary">
                {t("2027 Map")}
              </span>
            </div>
            <p>{t("Focused planning for 2027. Your data belongs to you.")}</p>
            <div className="flex items-center gap-4">
              <Link to="/login" className="transition hover:text-text-primary">
                {t("Sign in")}
              </Link>
              <Link to="/register" className="transition hover:text-text-primary">
                {t("Create account")}
              </Link>
            </div>
          </div>
          <div className="flex flex-col items-center justify-between gap-3 border-t border-border pt-4 sm:flex-row">
            <div className="text-center sm:text-start">
              <p className="font-semibold text-text-primary">{t("Hamid Alhaj")}</p>
              <p className="mt-0.5 text-xs text-text-muted">
                {t("Full-Stack Developer")} · {t("Salamiyah, Syria")}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
              <a href="mailto:hamid2alden2alhaj@gmail.com" className="hover:text-text-primary">
                {t("Email")}
              </a>
              <a href="https://wa.me/963937990517" target="_blank" rel="noopener noreferrer" className="hover:text-text-primary">
                {t("WhatsApp")}
              </a>
              <a href="tel:+963937990517" className="hover:text-text-primary">
                +963 937 990 517
              </a>
              <a href="https://github.com/hamidAlhaj" target="_blank" rel="noopener noreferrer" className="hover:text-text-primary">
                {t("GitHub")}
              </a>
              <a href="https://www.linkedin.com/in/hamid-al-haj-63437b410/" target="_blank" rel="noopener noreferrer" className="hover:text-text-primary">
                {t("LinkedIn")}
              </a>
              <a href="https://x.com/HamidAlhaj_JS" target="_blank" rel="noopener noreferrer" className="hover:text-text-primary">
                {t("X")}
              </a>
              <a href="https://hamid-portfolio-11.onrender.com" target="_blank" rel="noopener noreferrer" className="hover:text-text-primary">
                {t("Portfolio")}
              </a>
              {downloads.android ? (
                <a
                  href={downloads.android.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-2 font-semibold text-on-brand transition hover:bg-brand-hover"
                >
                  <Download size={14} aria-hidden="true" />
                  {t("Download Android APK")}
                </a>
              ) : null}
              {desktopDownloads.installer ? (
                <a
                  href={desktopDownloads.installer.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 font-semibold text-text-primary transition hover:bg-surface-hover"
                >
                  <Monitor size={14} aria-hidden="true" />
                  {t("Download Windows (.exe)")}
                </a>
              ) : null}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
