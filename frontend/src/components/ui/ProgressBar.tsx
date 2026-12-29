export function ProgressBar({
  value,
  max = 100,
  label,
  tone = "brand",
  className = "",
}: {
  value: number;
  max?: number;
  label: string;
  tone?: "brand" | "crimson" | "info";
  className?: string;
}) {
  const safeMax = max > 0 ? max : 100;
  const actualPercent = (value / safeMax) * 100;
  const visualPercent = Math.min(100, Math.max(0, actualPercent));
  const toneClass =
    tone === "crimson"
      ? "bg-crimson"
      : tone === "info"
        ? "bg-info"
        : "bg-brand";

  return (
    <div
      className={`h-2 w-full overflow-hidden rounded-full bg-surface-muted ${className}`}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(safeMax)}
      aria-valuenow={Math.round(value)}
    >
      <div
        className={`h-full rounded-full transition-[width] ${toneClass}`}
        style={{ width: `${visualPercent}%` }}
      />
    </div>
  );
}
