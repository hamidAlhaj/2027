import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  CalendarDays,
  CheckSquare,
  Clock3,
  LayoutDashboard,
  Map,
  Menu,
  Repeat2,
  Settings,
  Target,
  X,
} from "lucide-react";

import { AccountMenu } from "./AccountMenu";
import { useI18n } from "../../features/i18n/I18nContext";

const navigation = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/goals", label: "Goals", icon: Target },
  { to: "/tasks", label: "Tasks", icon: CheckSquare },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/time-tracking", label: "Time Tracking", icon: Clock3 },
  { to: "/recurring-tasks", label: "Recurring Tasks", icon: Repeat2 },
  { to: "/roadmap", label: "Roadmap", icon: Map },
  { to: "/settings", label: "Settings", icon: Settings },
];

function BrandMark({
  size = "md",
  alt = "2027 Planner logo",
}: {
  size?: "sm" | "md";
  alt?: string;
}) {
  return (
    <img
      src="/logo-icon.png"
      alt={alt}
      className={`shrink-0 border border-border object-cover shadow-sm ${
        size === "md"
          ? "h-10 w-10 rounded-xl"
          : "h-9 w-9 rounded-lg"
      }`}
    />
  );
}

function NavigationLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n();
  return (
    <nav className="space-y-1" aria-label={t("Main navigation")}>
      {navigation.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              isActive
                ? "bg-brand-soft font-semibold text-brand"
                : "text-text-secondary hover:bg-surface-hover hover:text-text-primary"
            }`
          }
        >
          <Icon size={18} aria-hidden="true" />
          {t(label)}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const [menuOpenPath, setMenuOpenPath] = useState<string | null>(null);
  const location = useLocation();
  const { t } = useI18n();
  const menuOpen = menuOpenPath === location.pathname;

  useEffect(() => {
    if (!menuOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpenPath(null);
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <div className="min-h-screen bg-app-bg text-text-primary">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-surface px-4 py-6 md:flex">
        <div className="px-2">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <div>
              <h1 className="text-xl font-bold tracking-tight text-text-primary">
                2027
              </h1>
              <p className="text-xs text-text-muted">{t("Personal Planner")}</p>
            </div>
          </div>
        </div>

        <div className="mt-8 flex-1 overflow-y-auto">
          <NavigationLinks />
        </div>

        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <p className="px-1 text-xs text-text-muted">
            {t("Focused planning for 2027")}
          </p>
          <AccountMenu />
        </div>
      </aside>

      <div className="md:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <BrandMark size="sm" />
            <div>
              <p className="text-base font-bold leading-tight text-text-primary">
                2027
              </p>
              <p className="text-[11px] leading-tight text-text-muted">
                {t("Personal Planner")}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMenuOpenPath(location.pathname)}
            aria-label={t("Open navigation menu")}
            aria-expanded={menuOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary"
          >
            <Menu size={20} />
          </button>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>

      {menuOpen ? (
        <div
          className="fixed inset-0 z-40 bg-[var(--overlay)] md:hidden"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setMenuOpenPath(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t("Navigation menu")}
            className="flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-surface p-4 shadow-xl"
          >
            <div className="flex items-center justify-between px-2 pb-4">
              <div className="flex items-center gap-2">
                <BrandMark size="sm" />
                <span className="text-lg font-bold text-text-primary">
                  2027
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpenPath(null)}
                aria-label={t("Close navigation menu")}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary hover:bg-surface-hover hover:text-text-primary"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <NavigationLinks onNavigate={() => setMenuOpenPath(null)} />
            </div>
            <div className="mt-4 border-t border-border pt-4">
              <AccountMenu onNavigate={() => setMenuOpenPath(null)} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
