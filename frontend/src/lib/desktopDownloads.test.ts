import { describe, expect, it } from "vitest";

import {
  DESKTOP_APP_VERSION,
  DESKTOP_RELEASE_TAG,
  PERMANENT_WINDOWS_INSTALLER_URL,
  PERMANENT_WINDOWS_PORTABLE_URL,
  formatDownloadSize,
  resolveDesktopDownloads,
} from "./desktopDownloads";

describe("resolveDesktopDownloads", () => {
  it("uses the permanent GitHub Releases Windows URLs by default", () => {
    expect(DESKTOP_RELEASE_TAG).toBe("desktop-v1.0.0");
    expect(PERMANENT_WINDOWS_INSTALLER_URL).toBe(
      "https://github.com/hamidAlhaj/2027/releases/download/desktop-v1.0.0/2027-Map-Setup-1.0.0.exe",
    );
    expect(PERMANENT_WINDOWS_PORTABLE_URL).toBe(
      "https://github.com/hamidAlhaj/2027/releases/download/desktop-v1.0.0/2027-Map-Portable-1.0.0.zip",
    );

    const downloads = resolveDesktopDownloads();
    expect(downloads.version).toBe(DESKTOP_APP_VERSION);
    expect(downloads.installer?.url).toBe(PERMANENT_WINDOWS_INSTALLER_URL);
    expect(downloads.installer?.label).toBe("Download for Windows");
    expect(downloads.portable?.url).toBe(PERMANENT_WINDOWS_PORTABLE_URL);
    expect(downloads.installerSizeLabel).toBe("117 MB");
  });

  it("supports overriding version, links and size through Vite env", () => {
    const downloads = resolveDesktopDownloads({
      VITE_DESKTOP_VERSION: "1.2.3",
      VITE_DESKTOP_INSTALLER_URL:
        "https://github.com/hamidAlhaj/2027/releases/download/desktop-v1.2.3/2027-Map-Setup-1.2.3.exe",
      VITE_DESKTOP_PORTABLE_URL:
        "https://github.com/hamidAlhaj/2027/releases/download/desktop-v1.2.3/2027-Map-Portable-1.2.3.zip",
      VITE_DESKTOP_INSTALLER_SIZE: "125 MB",
    });

    expect(downloads.version).toBe("1.2.3");
    expect(downloads.releaseUrl).toBe(
      "https://github.com/hamidAlhaj/2027/releases/tag/desktop-v1.2.3",
    );
    expect(downloads.installer?.url).toContain("2027-Map-Setup-1.2.3.exe");
    expect(downloads.portable?.url).toContain("2027-Map-Portable-1.2.3.zip");
    expect(downloads.installerSizeLabel).toBe("125 MB");
  });

  it("derives default asset URLs from an overridden version", () => {
    const downloads = resolveDesktopDownloads({
      VITE_DESKTOP_VERSION: "2.0.0",
    });

    expect(downloads.installer?.url).toBe(
      "https://github.com/hamidAlhaj/2027/releases/download/desktop-v2.0.0/2027-Map-Setup-2.0.0.exe",
    );
    expect(downloads.portable?.url).toBe(
      "https://github.com/hamidAlhaj/2027/releases/download/desktop-v2.0.0/2027-Map-Portable-2.0.0.zip",
    );
    expect(downloads.releaseUrl).toBe(
      "https://github.com/hamidAlhaj/2027/releases/tag/desktop-v2.0.0",
    );
  });

  it("omits malformed, non-Windows and insecure links", () => {
    const downloads = resolveDesktopDownloads({
      VITE_DESKTOP_INSTALLER_URL: "http://example.com/setup.exe",
      VITE_DESKTOP_PORTABLE_URL: "https://example.com/setup.exe",
    });

    expect(downloads.installer).toBeUndefined();
    expect(downloads.portable).toBeUndefined();
    expect(downloads.installerSizeLabel).toBeUndefined();

    const notUrl = resolveDesktopDownloads({
      VITE_DESKTOP_INSTALLER_URL: "not-a-url",
      VITE_DESKTOP_PORTABLE_URL: "https://example.com/app.dmg",
    });
    expect(notUrl.installer).toBeUndefined();
    expect(notUrl.portable).toBeUndefined();
  });

  it("formats installer sizes for display", () => {
    expect(formatDownloadSize(122_569_620)).toBe("117 MB");
    expect(formatDownloadSize(5 * 1024 * 1024)).toBe("5 MB");
    expect(formatDownloadSize(0)).toBe("");
  });
});
