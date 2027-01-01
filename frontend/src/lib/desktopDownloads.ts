export const DESKTOP_APP_VERSION = "1.0.0";
export const DESKTOP_RELEASE_TAG = `desktop-v${DESKTOP_APP_VERSION}`;
export const DESKTOP_RELEASE_URL = `https://github.com/hamidAlhaj/2027/releases/tag/${DESKTOP_RELEASE_TAG}`;
export const PERMANENT_WINDOWS_INSTALLER_URL =
  `https://github.com/hamidAlhaj/2027/releases/download/${DESKTOP_RELEASE_TAG}/2027-Map-Setup-${DESKTOP_APP_VERSION}.exe`;
export const PERMANENT_WINDOWS_PORTABLE_URL =
  `https://github.com/hamidAlhaj/2027/releases/download/${DESKTOP_RELEASE_TAG}/2027-Map-Portable-${DESKTOP_APP_VERSION}.zip`;

// Updated with the published installer artifact so the website can show the
// download size without depending on the rate-limited GitHub API at runtime.
export const DESKTOP_INSTALLER_SIZE_BYTES = 122_571_211;

export interface DesktopDownloadEnv {
  VITE_DESKTOP_VERSION?: string;
  VITE_DESKTOP_INSTALLER_URL?: string;
  VITE_DESKTOP_PORTABLE_URL?: string;
  VITE_DESKTOP_INSTALLER_SIZE?: string;
}

export interface DesktopDownloadLink {
  label: string;
  url: string;
}

export interface DesktopDownloads {
  version: string;
  releaseUrl: string;
  installer?: DesktopDownloadLink;
  installerSizeLabel?: string;
  portable?: DesktopDownloadLink;
}

export function formatDownloadSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  const megabytes = bytes / (1024 * 1024);
  const rounded = megabytes >= 10 ? Math.round(megabytes) : Number(megabytes.toFixed(1));
  return `${rounded} MB`;
}

function parseHttpsUrl(raw: string | undefined): URL | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const url = new URL(trimmed);
    if (url.protocol !== "https:") return null;
    return url;
  } catch {
    return null;
  }
}

function hasFileExtension(url: URL, extension: string): boolean {
  return url.pathname.toLowerCase().endsWith(extension);
}

/**
 * Resolves public Windows download links. Defaults point at the published
 * GitHub Release assets so the button works without extra deployment config;
 * VITE_DESKTOP_* variables can override version, links and size.
 */
export function resolveDesktopDownloads(
  env: DesktopDownloadEnv = {
    VITE_DESKTOP_VERSION: import.meta.env.VITE_DESKTOP_VERSION,
    VITE_DESKTOP_INSTALLER_URL: import.meta.env.VITE_DESKTOP_INSTALLER_URL,
    VITE_DESKTOP_PORTABLE_URL: import.meta.env.VITE_DESKTOP_PORTABLE_URL,
    VITE_DESKTOP_INSTALLER_SIZE: import.meta.env.VITE_DESKTOP_INSTALLER_SIZE,
  },
): DesktopDownloads {
  const version = env.VITE_DESKTOP_VERSION?.trim() || DESKTOP_APP_VERSION;
  const releaseTag = `desktop-v${version}`;
  const defaultInstallerUrl = `https://github.com/hamidAlhaj/2027/releases/download/${releaseTag}/2027-Map-Setup-${version}.exe`;
  const defaultPortableUrl = `https://github.com/hamidAlhaj/2027/releases/download/${releaseTag}/2027-Map-Portable-${version}.zip`;
  const result: DesktopDownloads = {
    version,
    releaseUrl: `https://github.com/hamidAlhaj/2027/releases/tag/${releaseTag}`,
  };

  const rawInstallerUrl =
    env.VITE_DESKTOP_INSTALLER_URL === undefined
      ? defaultInstallerUrl
      : env.VITE_DESKTOP_INSTALLER_URL;
  const installerUrl = parseHttpsUrl(rawInstallerUrl);
  if (installerUrl && hasFileExtension(installerUrl, ".exe")) {
    result.installer = {
      label: "Download for Windows",
      url: installerUrl.toString(),
    };
  }

  const rawPortableUrl =
    env.VITE_DESKTOP_PORTABLE_URL === undefined
      ? defaultPortableUrl
      : env.VITE_DESKTOP_PORTABLE_URL;
  const portableUrl = parseHttpsUrl(rawPortableUrl);
  if (portableUrl && hasFileExtension(portableUrl, ".zip")) {
    result.portable = {
      label: "Download portable ZIP",
      url: portableUrl.toString(),
    };
  }

  const configuredSize = env.VITE_DESKTOP_INSTALLER_SIZE?.trim();
  const sizeLabel = configuredSize || formatDownloadSize(DESKTOP_INSTALLER_SIZE_BYTES);
  if (result.installer && sizeLabel) {
    result.installerSizeLabel = sizeLabel;
  }

  return result;
}
