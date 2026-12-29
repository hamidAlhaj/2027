export type ThemePreference = "light" | "dark";

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceMuted: string;
  surfaceHover: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderStrong: string;
  brand: string;
  brandHover: string;
  brandSoft: string;
  brandSoftStrong: string;
  onBrand: string;
  crimson: string;
  crimsonHover: string;
  crimsonSoft: string;
  onCrimson: string;
  success: string;
  warning: string;
  warningSoft: string;
  onWarning: string;
  info: string;
  infoSoft: string;
  onInfo: string;
  focusRing: string;
  overlay: string;
  track: string;
}

export const lightColors: ThemeColors = {
  background: "#f6f8f6",
  surface: "#ffffff",
  surfaceMuted: "#f1f5f2",
  surfaceHover: "#eaf1ec",
  textPrimary: "#17231b",
  textSecondary: "#58665d",
  textMuted: "#78847c",
  border: "#dce5de",
  borderStrong: "#c5d2c8",
  brand: "#166534",
  brandHover: "#14532d",
  brandSoft: "#eaf5ed",
  brandSoftStrong: "#d5eadb",
  onBrand: "#ffffff",
  crimson: "#9f1239",
  crimsonHover: "#881337",
  crimsonSoft: "#fff1f2",
  onCrimson: "#ffffff",
  success: "#15803d",
  warning: "#a16207",
  warningSoft: "#fef9c3",
  onWarning: "#ffffff",
  info: "#0369a1",
  infoSoft: "#e0f2fe",
  onInfo: "#ffffff",
  focusRing: "#22c55e",
  overlay: "rgba(15, 23, 42, 0.48)",
  track: "#e5ebe6",
};

export const darkColors: ThemeColors = {
  background: "#101713",
  surface: "#17211b",
  surfaceMuted: "#1e2b23",
  surfaceHover: "#26372b",
  textPrimary: "#edf5ef",
  textSecondary: "#bdcbbf",
  textMuted: "#91a095",
  border: "#2d3d32",
  borderStrong: "#425748",
  brand: "#4ade80",
  brandHover: "#86efac",
  brandSoft: "#183524",
  brandSoftStrong: "#21452e",
  onBrand: "#102116",
  crimson: "#fda4af",
  crimsonHover: "#fecdd3",
  crimsonSoft: "#3a2028",
  onCrimson: "#2a1119",
  success: "#4ade80",
  warning: "#facc15",
  warningSoft: "#3a3414",
  onWarning: "#1a1300",
  info: "#7dd3fc",
  infoSoft: "#163244",
  onInfo: "#0b1a24",
  focusRing: "#4ade80",
  overlay: "rgba(0, 0, 0, 0.64)",
  track: "#2a3a2f",
};
