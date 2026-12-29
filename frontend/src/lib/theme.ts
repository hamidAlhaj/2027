import type { ThemePreference } from "../types/api";

export function applyTheme(theme: ThemePreference) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem("planner-theme", theme);
  } catch {
    /* localStorage may be unavailable */
  }
}
