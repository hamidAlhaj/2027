export interface MobileDownloadEnv {
  VITE_ANDROID_APK_URL?: string;
  VITE_IOS_APP_URL?: string;
}

export interface MobileDownloadLink {
  platform: "android" | "ios";
  label: string;
  description: string;
  url: string;
}

export interface MobileDownloads {
  android?: MobileDownloadLink;
  ios?: MobileDownloadLink;
}

function parseConfiguredUrl(raw: string | undefined): URL | null {
  if (!raw) return null;

  const trimmed = raw.trim();

  if (!trimmed) return null;

  try {
    const url = new URL(trimmed);

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }

    if (
      url.protocol === "http:" &&
      url.hostname !== "localhost" &&
      url.hostname !== "127.0.0.1"
    ) {
      return null;
    }

    return url;
  } catch {
    return null;
  }
}

/**
 * Resolves store/download links from build-time environment configuration.
 * Unavailable or malformed links are omitted so the website never renders a
 * placeholder or fake download option.
 */
export function resolveMobileDownloads(
  env: MobileDownloadEnv = {
    VITE_ANDROID_APK_URL: import.meta.env.VITE_ANDROID_APK_URL,
    VITE_IOS_APP_URL: import.meta.env.VITE_IOS_APP_URL,
  },
): MobileDownloads {
  const result: MobileDownloads = {};
  const androidUrl = parseConfiguredUrl(env.VITE_ANDROID_APK_URL);

  if (
    androidUrl &&
    androidUrl.pathname.toLowerCase().endsWith(".apk") &&
    (androidUrl.protocol === "https:" ||
      androidUrl.hostname === "localhost" ||
      androidUrl.hostname === "127.0.0.1")
  ) {
    result.android = {
      platform: "android",
      label: "Download Android APK",
      description:
        "Install the 2027 Planner directly on your Android device.",
      url: androidUrl.toString(),
    };
  }

  const iosUrl = parseConfiguredUrl(env.VITE_IOS_APP_URL);

  if (
    iosUrl &&
    iosUrl.protocol === "https:" &&
    (iosUrl.hostname === "apps.apple.com" ||
      iosUrl.hostname === "itunes.apple.com")
  ) {
    result.ios = {
      platform: "ios",
      label: "View on the App Store",
      description: "Download 2027 Planner for iPhone and iPad.",
      url: iosUrl.toString(),
    };
  }

  return result;
}
