import type { ReactNode } from "react";
import { LoaderCircle, RefreshCw, TriangleExclamationPoint } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Button } from "./Button";

export function LoadingState({ label = "Loading..." }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-sm text-text-secondary"
    >
      <LoaderCircle size={18} className="animate-spin text-brand" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({
  title = "Unable to load data",
  message,
  onRetry,
  isRetrying = false,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  isRetrying?: boolean;
}) {
  return (
    <section
      role="alert"
      className="rounded-xl border border-border bg-surface p-8 text-center shadow-sm"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-crimson-soft text-crimson">
        <TriangleExclamationPoint size={22} />
      </div>
      <h3 className="mt-4 text-lg font-semibold text-text-primary">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-text-secondary">
        {message}
      </p>
      {onRetry ? (
        <Button
          variant="primary"
          className="mt-5"
          onClick={onRetry}
          loading={isRetrying}
        >
          {!isRetrying ? <RefreshCw size={16} /> : null}
          Retry
        </Button>
      ) : null}
    </section>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-surface p-8 text-center shadow-sm">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-muted text-text-secondary">
        <Icon size={22} />
      </div>
      <h3 className="mt-4 text-lg font-semibold text-text-primary">{title}</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-text-secondary">
        {description}
      </p>
      {action ? (
        <div className="mt-5 flex flex-wrap justify-center gap-3">{action}</div>
      ) : null}
    </section>
  );
}
