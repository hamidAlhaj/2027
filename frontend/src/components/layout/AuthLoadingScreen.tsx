import { LoaderCircle } from "lucide-react";

export function AuthLoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-app-bg px-4 text-text-primary">
      <img
        src="/logo-icon.png"
        alt="2027 Planner"
        className="h-16 w-16 rounded-2xl border border-border object-cover shadow-sm"
      />
      <div
        role="status"
        aria-live="polite"
        className="flex items-center gap-2 text-sm font-medium text-text-secondary"
      >
        <LoaderCircle size={16} className="animate-spin text-brand" />
        Loading your planner...
      </div>
    </div>
  );
}
