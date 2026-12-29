import type { ReactNode } from "react";

import type { BadgeTone } from "../../lib/constants";

const toneClasses: Record<BadgeTone, string> = {
  neutral: "border-border bg-surface-muted text-text-secondary",
  brand: "border-transparent bg-brand-soft text-brand",
  success: "border-transparent bg-brand-soft text-success",
  warning: "border-transparent bg-warning-soft text-warning",
  danger: "border-transparent bg-crimson-soft text-crimson",
  info: "border-transparent bg-info-soft text-info",
};

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${toneClasses[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
