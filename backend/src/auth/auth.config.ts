import { randomBytes } from "node:crypto";
import { ConfigService } from "@nestjs/config";

const DEV_ACCESS_SECRET = "dev-only-2027-access-secret-change-in-production";
let ephemeralProdSecret: string | null = null;

export function getAccessTokenSecret(config: ConfigService): string {
  const secret = config.get<string>("JWT_ACCESS_SECRET")?.trim();

  if (secret) {
    return secret;
  }

  if (config.get<string>("NODE_ENV") === "production") {
    if (!ephemeralProdSecret) {
      ephemeralProdSecret = randomBytes(32).toString("hex");
      console.warn(
        "[AI Studio] JWT_ACCESS_SECRET not set — using an ephemeral secret for this process.",
      );
    }
    return ephemeralProdSecret;
  }

  return DEV_ACCESS_SECRET;
}

export function getAccessTokenTtlSeconds(config: ConfigService): number {
  const raw = Number(config.get<string>("JWT_ACCESS_TTL_SECONDS"));

  if (Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }

  return 15 * 60;
}

export function getRefreshTokenTtlDays(config: ConfigService): number {
  const raw = Number(config.get<string>("REFRESH_TOKEN_TTL_DAYS"));

  if (Number.isFinite(raw) && raw > 0) {
    return Math.floor(raw);
  }

  return 30;
}

export function isProduction(config: ConfigService): boolean {
  return config.get<string>("NODE_ENV") === "production";
}
