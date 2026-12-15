import type { AppConfig } from "./types.js";

const DEFAULT_API_BASE_URL = "https://app.autotouch.ai/api";

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") {
    return fallback;
  }
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

function parsePort(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 65535 ? parsed : fallback;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const apiKey = env.AUTOTOUCH_API_KEY?.trim() || null;
  const rawBaseUrl = env.AUTOTOUCH_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL;
  const apiBaseUrl = rawBaseUrl.replace(/\/+$/, "");
  const webhookSigningSecret =
    env.WEBHOOK_SIGNING_SECRET?.trim() || env.AUTOTOUCH_WEBHOOK_SECRET?.trim() || null;
  const syncCompanies = parseBoolean(env.SYNC_COMPANIES, true);
  const explicitDryRun = parseBoolean(env.DRY_RUN, false);

  return {
    apiKey,
    apiBaseUrl,
    webhookSigningSecret,
    syncCompanies,
    dryRun: explicitDryRun || !apiKey,
    port: parsePort(env.PORT, 3000),
  };
}
