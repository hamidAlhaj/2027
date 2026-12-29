import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "ghost" | "secondary" | "dangerGhost";

const variantClasses: Record<Variant, string> = {
  ghost: "text-text-secondary hover:bg-surface-hover hover:text-text-primary",
  secondary:
    "border border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary",
  dangerGhost: "text-text-muted hover:bg-crimson-soft hover:text-crimson",
};

export interface IconButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: Variant;
  size?: "sm" | "md";
  children: ReactNode;
}

export function IconButton({
  label,
  variant = "ghost",
  size = "md",
  className = "",
  children,
  type = "button",
  ...props
}: IconButtonProps) {
  const sizeClass = size === "sm" ? "h-8 w-8" : "h-9 w-9";

  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`inline-flex shrink-0 items-center justify-center rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring disabled:pointer-events-none disabled:opacity-50 ${variantClasses[variant]} ${sizeClass} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
