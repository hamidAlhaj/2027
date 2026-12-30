import { ConfigService } from "@nestjs/config";

import { getRefreshTokenTtlDays, isProduction } from "./auth.config";

export const REFRESH_COOKIE_NAME = "planner_refresh";
export const REFRESH_COOKIE_PATH = "/api/auth";

interface RequestLike {
  headers: {
    cookie?: string;
    "x-forwarded-proto"?: string | string[];
  };
  secure?: boolean;
}

interface ResponseLike {
  cookie(name: string, value: string, options: Record<string, unknown>): unknown;
  clearCookie(name: string, options: Record<string, unknown>): unknown;
}

type SameSite = "lax" | "strict" | "none";

function isHttpsRequest(request?: RequestLike): boolean {
  if (!request) return false;
  if (request.secure) return true;
  const proto = request.headers["x-forwarded-proto"];
  const value = Array.isArray(proto) ? proto[0] : proto;
  return value?.split(",")[0]?.trim().toLowerCase() === "https";
}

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

function resolveSameSite(config: ConfigService, request?: RequestLike): SameSite {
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

  // Use SameSite=None over HTTPS so cookies work inside cross-site iframes
  // and cross-origin deployments; keep Lax on local plain HTTP.
  return isProduction(config) || isHttpsRequest(request) ? "none" : "lax";
}

function baseCookieOptions(
  config: ConfigService,
  request?: RequestLike,
): Record<string, unknown> {
  const sameSite = resolveSameSite(config, request);

  return {
    httpOnly: true,
    secure: isProduction(config) || sameSite === "none" || isHttpsRequest(request),
    sameSite,
    path: REFRESH_COOKIE_PATH,
  };
}

export function setRefreshCookie(
  response: ResponseLike,
  token: string,
  config: ConfigService,
  request?: RequestLike,
): void {
  const maxAge = getRefreshTokenTtlDays(config) * 24 * 60 * 60 * 1000;

  response.cookie(REFRESH_COOKIE_NAME, encodeURIComponent(token), {
    ...baseCookieOptions(config, request),
    maxAge,
  });
}

export function clearRefreshCookie(
  response: ResponseLike,
  config: ConfigService,
  request?: RequestLike,
): void {
  response.clearCookie(REFRESH_COOKIE_NAME, baseCookieOptions(config, request));
}
