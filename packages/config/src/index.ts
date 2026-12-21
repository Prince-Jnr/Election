/** Shared environment parsing (no secrets committed; reads process.env + .env at runtime). */
import fs from "node:fs";
import path from "node:path";

let dotEnvLoaded = false;

/** Load nearest .env up the directory tree without overriding existing env vars. */
function loadNearestDotEnv(): void {
  if (dotEnvLoaded) return;
  dotEnvLoaded = true;
  let dir = process.cwd();
  for (let i = 0; i < 5; i++) {
    const candidate = path.join(dir, ".env");
    if (fs.existsSync(candidate)) {
      const content = fs.readFileSync(candidate, "utf8");
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith("#")) continue;
        const eq = line.indexOf("=");
        if (eq <= 0) continue;
        const key = line.slice(0, eq).trim();
        let val = line.slice(eq + 1).trim();
        if ((val.startsWith("\"") && val.endsWith("\"")) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (process.env[key] === undefined) {
          process.env[key] = val;
        }
      }
      return;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
}

export interface ServerEnv {
  nodeEnv: string;
  port: number;
  databaseUrl: string;
  jwtSecret: string;
  jwtAccessTtlSeconds: number;
  jwtRefreshTtlSeconds: number;
  corsOrigins: string[];
  storageDriver: "local" | "s3";
  storageLocalDir: string;
  s3Bucket?: string;
  s3Region?: string;
  s3Endpoint?: string;
  publicBaseUrl: string;
  realtimeEnabled: boolean;
  /** Prototype mode: treat every request as the platform owner. Dev only. */
  authOpen: boolean;
  logLevel: string;
  smsProvider: "africas_talking" | "noop";
  smsWebhookSecret?: string;
  smsRateLimitMax: number;
  smsRateLimitWindowMs: number;
  atApiKey?: string;
  atUsername?: string;
  atSenderId?: string;
  atApiBaseUrl?: string;
}

const INSECURE_DEFAULTS = new Set([
  "",
  "dev-only-insecure-secret-change-me",
  "replace-with-long-random-secret",
  "change-me-in-production",
]);

export function loadServerEnv(env: NodeJS.ProcessEnv = process.env): ServerEnv {
  if (env === process.env) loadNearestDotEnv();
  const nodeEnv = env.NODE_ENV ?? "development";
  const smsProvider = env.SMS_PROVIDER ?? "africas_talking";
  if (smsProvider !== "africas_talking" && smsProvider !== "noop") {
    throw new Error(`Unsupported SMS_PROVIDER '${smsProvider}'. Supported values: africas_talking, noop`);
  }
  const isProd = nodeEnv === "production";
  const jwtSecret = env.JWT_SECRET ?? (isProd ? "" : "dev-only-insecure-secret-change-me");
  if (isProd && (INSECURE_DEFAULTS.has(jwtSecret) || jwtSecret.length < 16)) {
    throw new Error("A strong JWT_SECRET (>= 16 chars, not a placeholder) is required in production");
  }
  return {
    nodeEnv,
    port: Number(env.PORT ?? 4000),
    databaseUrl: env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/election_watch",
    jwtSecret,
    jwtAccessTtlSeconds: Number(env.JWT_ACCESS_TTL_SECONDS ?? 900),
    jwtRefreshTtlSeconds: Number(env.JWT_REFRESH_TTL_SECONDS ?? 60 * 60 * 24 * 14),
    corsOrigins: (env.CORS_ORIGINS ?? "http://localhost:3000,http://localhost:3001,http://127.0.0.1:3000,http://127.0.0.1:3001")
      .split(",")
      .map((s) => s.trim().replace(/\/$/, ""))
      .filter(Boolean)
      .map((s) => (s.startsWith("http://") || s.startsWith("https://") ? s : `https://${s}`)),
    storageDriver: env.STORAGE_DRIVER === "s3" ? "s3" : "local",
    storageLocalDir: env.STORAGE_LOCAL_DIR ?? ".storage/evidence",
    s3Bucket: env.S3_BUCKET,
    s3Region: env.S3_REGION,
    s3Endpoint: env.S3_ENDPOINT,
    publicBaseUrl: (() => {
      const raw = (env.PUBLIC_BASE_URL ?? env.RENDER_EXTERNAL_URL ?? `http://localhost:${env.PORT ?? 4000}`).trim().replace(/\/$/, "");
      return raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`;
    })(),
    realtimeEnabled: env.REALTIME_ENABLED !== "false",
    authOpen: !isProd && env.AUTH_OPEN === "true",
    logLevel: env.LOG_LEVEL ?? "info",
    smsProvider,
    smsWebhookSecret: env.SMS_WEBHOOK_SECRET || undefined,
    smsRateLimitMax: Number(env.SMS_RATE_LIMIT_MAX ?? 10),
    smsRateLimitWindowMs: Number(env.SMS_RATE_LIMIT_WINDOW_MS ?? 60_000),
    atApiKey: env.AFRICAS_TALKING_API_KEY || undefined,
    atUsername: env.AFRICAS_TALKING_USERNAME || undefined,
    atSenderId: env.AFRICAS_TALKING_SENDER_ID || undefined,
    atApiBaseUrl: env.AFRICAS_TALKING_BASE_URL || undefined,
  };
}
