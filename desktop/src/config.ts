export const APP_SCHEME = "app";
export const APP_HOST = "bundle";
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
export const APP_ENTRY_URL = `${APP_ORIGIN}/`;

// Keep in sync with frontend/vite.desktop.config.ts (DESKTOP_API_URL can
// override both at build/run time).
export const DEFAULT_API_URL = "https://2027-six-cyan.vercel.app/api";

export function getApiUrl(): string {
  return (process.env.DESKTOP_API_URL || DEFAULT_API_URL).replace(/\/+$/, "");
}

export function getApiOrigin(): string {
  return new URL(getApiUrl()).origin;
}

export function getDevServerUrl(): string | null {
  const raw = process.env.DESKTOP_DEV_SERVER_URL?.trim();

  if (!raw) {
    return null;
  }

  try {
    const parsed = new URL(raw);

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }

    return raw.replace(/\/+$/, "");
  } catch {
    return null;
  }
}
