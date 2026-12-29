import { ConfigService } from "@nestjs/config";

import { getRefreshTokenTtlDays, isProduction } from "./auth.config";

export const REFRESH_COOKIE_NAME = "planner_refresh";
export const REFRESH_COOKIE_PATH = "/api/auth";

interface RequestLike {
  headers: {
    cookie?: string;
  };
}

interface ResponseLike {
  cookie(name: string, value: string, options: Record<string, unknown>): unknown;
  clearCookie(name: string, options: Record<string, unknown>): unknown;
}

type SameSite = "lax" | "strict" | "none";

export function readRefreshCookie(request: RequestLike): string | null {
  const header = request.headers.cookie;

  if (!header) return null;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");

    if (separator === -1) continue;

    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();

    if (name === REFRESH_COOKIE_NAME && value) {
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }

  return null;
}

function resolveSameSite(config: ConfigService): SameSite {
  const configured = config
    .get<string>("REFRESH_COOKIE_SAME_SITE")
    ?.trim()
    .toLowerCase();

  if (
    configured === "lax" ||
    configured === "strict" ||
    configured === "none"
  ) {
    return configured;
  }

  // A production web app and API are commonly hosted on different sites, so
  // cross-site credentialed requests need SameSite=None (with Secure).
  return isProduction(config) ? "none" : "lax";
}

function baseCookieOptions(config: ConfigService): Record<string, unknown> {
  const sameSite = resolveSameSite(config);

  return {
    httpOnly: true,
    secure: isProduction(config) || sameSite === "none",
    sameSite,
    path: REFRESH_COOKIE_PATH,
  };
}

export function setRefreshCookie(
  response: ResponseLike,
  token: string,
  config: ConfigService,
): void {
  const maxAge = getRefreshTokenTtlDays(config) * 24 * 60 * 60 * 1000;

  response.cookie(REFRESH_COOKIE_NAME, encodeURIComponent(token), {
    ...baseCookieOptions(config),
    maxAge,
  });
}

export function clearRefreshCookie(
  response: ResponseLike,
  config: ConfigService,
): void {
  response.clearCookie(REFRESH_COOKIE_NAME, baseCookieOptions(config));
}
