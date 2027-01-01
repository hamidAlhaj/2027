import { describe, expect, it } from "vitest";

import {
  PERMANENT_ANDROID_APK_URL,
  resolveMobileDownloads,
} from "./mobileDownloads";

describe("resolveMobileDownloads", () => {
  it("uses the permanent GitHub Releases APK URL by default", () => {
    expect(PERMANENT_ANDROID_APK_URL).toBe(
      "https://github.com/hamidAlhaj/2027/releases/download/mobile-v1.0.0/planner-2027.apk",
    );
    expect(resolveMobileDownloads().android?.url).toBe(
      PERMANENT_ANDROID_APK_URL,
    );
  });

  it("omits both platforms when nothing is configured", () => {
    expect(resolveMobileDownloads({})).toEqual({});
    expect(
      resolveMobileDownloads({
        VITE_ANDROID_APK_URL: "",
        VITE_IOS_APP_URL: "   ",
      }),
    ).toEqual({});
  });

  it("accepts a configured HTTPS APK link", () => {
    const result = resolveMobileDownloads({
      VITE_ANDROID_APK_URL:
        "https://downloads.example.com/2027-planner-v1.0.0.apk",
    });

    expect(result.android?.url).toBe(
      "https://downloads.example.com/2027-planner-v1.0.0.apk",
    );
    expect(result.ios).toBeUndefined();
  });

  it("rejects malformed, non-APK and insecure Android links", () => {
    expect(
      resolveMobileDownloads({ VITE_ANDROID_APK_URL: "not-a-url" }).android,
    ).toBeUndefined();
    expect(
      resolveMobileDownloads({
        VITE_ANDROID_APK_URL: "https://example.com/downloads/app.zip",
      }).android,
    ).toBeUndefined();
    expect(
      resolveMobileDownloads({
        VITE_ANDROID_APK_URL: "http://example.com/2027.apk",
      }).android,
    ).toBeUndefined();
  });

  it("accepts only HTTPS App Store links from Apple hosts", () => {
    const valid = resolveMobileDownloads({
      VITE_IOS_APP_URL: "https://apps.apple.com/app/2027-planner/id1234567890",
    });
    expect(valid.ios?.url).toBe(
      "https://apps.apple.com/app/2027-planner/id1234567890",
    );
    expect(valid.android).toBeUndefined();

    expect(
      resolveMobileDownloads({
        VITE_IOS_APP_URL: "https://example.com/app",
      }).ios,
    ).toBeUndefined();
    expect(
      resolveMobileDownloads({
        VITE_IOS_APP_URL: "http://apps.apple.com/app/2027-planner/id123",
      }).ios,
    ).toBeUndefined();
  });
});
