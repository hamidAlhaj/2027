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

function NavigationLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="space-y-1" aria-label="Main navigation">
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
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppLayout({ children }: { children: ReactNode }) {
  const [menuOpenPath, setMenuOpenPath] = useState<string | null>(null);
  const location = useLocation();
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
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-sm font-bold text-on-brand">
              27
            </span>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-text-primary">
                2027
              </h1>
              <p className="text-xs text-text-muted">Personal Planner</p>
            </div>
          </div>
        </div>

        <div className="mt-8 flex-1">
          <NavigationLinks />
        </div>

        <p className="px-3 text-xs text-text-muted">
          Focused planning for 2027
        </p>
      </aside>

      <div className="md:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-xs font-bold text-on-brand">
              27
            </span>
            <div>
              <p className="text-base font-bold leading-tight text-text-primary">
                2027
              </p>
              <p className="text-[11px] leading-tight text-text-muted">
                Personal Planner
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMenuOpenPath(location.pathname)}
            aria-label="Open navigation menu"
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
            aria-label="Navigation menu"
            className="flex h-full w-72 max-w-[85vw] flex-col border-r border-border bg-surface p-4 shadow-xl"
          >
            <div className="flex items-center justify-between px-2 pb-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-xs font-bold text-on-brand">
                  27
                </span>
                <span className="text-lg font-bold text-text-primary">
                  2027
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpenPath(null)}
                aria-label="Close navigation menu"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary hover:bg-surface-hover hover:text-text-primary"
              >
                <X size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <NavigationLinks onNavigate={() => setMenuOpenPath(null)} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
