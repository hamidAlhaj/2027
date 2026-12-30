import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, LoaderCircle, LogOut, Settings } from "lucide-react";

import { useAuth } from "../../features/auth/AuthContext";
import { useI18n } from "../../features/i18n/I18nContext";

export function AccountMenu({ onNavigate }: { onNavigate?: () => void }) {
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const initial = user.email.slice(0, 1).toUpperCase();

  const handleLogout = async () => {
    setLoggingOut(true);

    try {
      await logout();
      navigate("/", { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-surface px-2.5 py-2 text-start shadow-sm transition hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-bold text-brand">
          {initial}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-text-muted">
            {t("Signed in as")}
          </span>
          <span className="block truncate text-sm font-medium text-text-primary">
            {user.email}
          </span>
        </span>
        <ChevronDown
          size={16}
          className={`shrink-0 text-text-muted transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label={t("Account menu")}
          className="absolute bottom-full start-0 z-50 mb-2 w-full min-w-56 overflow-hidden rounded-lg border border-border bg-surface p-1.5 shadow-xl"
        >
          <div className="border-b border-border px-2.5 pb-2 pt-1">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
              {t("Account")}
            </p>
            <p className="mt-0.5 truncate text-sm font-medium text-text-primary">
              {user.email}
            </p>
          </div>
          <Link
            to="/settings"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onNavigate?.();
            }}
            className="mt-1 flex items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium text-text-secondary transition hover:bg-surface-hover hover:text-text-primary"
          >
            <Settings size={16} aria-hidden="true" />
            {t("Settings")}
          </Link>
          <button
            type="button"
            role="menuitem"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm font-medium text-crimson transition hover:bg-crimson-soft disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loggingOut ? (
              <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <LogOut size={16} aria-hidden="true" />
            )}
            {loggingOut ? t("Signing out...") : t("Sign out")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
