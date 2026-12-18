import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

export function parseCorsOrigins(value: string): string[] {
  return value.split(",").map((origin) => origin.trim()).filter(Boolean);
}

// Load the environment file that matches the current mode. Real environment
// variables (as set on Render/Vercel) always win, so this is a no-op in
// production where no .env file is present.
const envFile = process.env.NODE_ENV === "test" ? ".env.test" : ".env";
dotenv.config({ path: path.resolve(process.cwd(), envFile), override: false });

const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(4000),

  // Number of proxy hops in front of the API, passed to Express `trust proxy`.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  REDIS_URL: z.string().url().optional(),
  REDIS_READ_TIMEOUT_MS: z.coerce.number().int().positive().default(100),
  REDIS_WRITE_TIMEOUT_MS: z.coerce.number().int().positive().default(250),
  REDIS_CONNECT_WAIT_MS: z.coerce.number().int().positive().default(3000),
  REDIS_ALERT_AFTER_RETRIES: z.coerce.number().int().positive().default(10),

  // The signing key for access tokens. A short secret is a real security hole,
  // so the app refuses to start without a strong one.
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  ACCESS_TOKEN_TTL: z.string().default("15m"),
  // Sliding lifetime: how long a single refresh token is valid before it must be
  // rotated. REFRESH_TOKEN_ABSOLUTE_TTL_DAYS is the hard ceiling for the whole
  // token family (sign-in to forced re-login), regardless of how often it rotates.
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  REFRESH_TOKEN_ABSOLUTE_TTL_DAYS: z.coerce.number().int().positive().default(30),

  // bcrypt cost factor. 12 in production; tests lower it for speed.
  BCRYPT_COST: z.coerce.number().int().min(4).max(15).default(12),

  // Comma-separated allowlist of frontend origins (CORS + the Origin check).
  CORS_ORIGIN: z.string().default("http://localhost:5173"),

  // Rate limit for sensitive auth routes (login, register, refresh).
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  RATE_LIMIT_WINDOW_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(15 * 60 * 1000),
  GLOBAL_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),

  // Only needed by the seed script.
  SEED_ADMIN_EMAIL: z.string().email().optional(),
  SEED_ADMIN_PASSWORD: z.string().optional(),

  // Email (SMTP). Optional: when unset, codes are logged instead of sent, which
  // keeps local development and CI working without a mail server.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  EMAIL_USER: z.string().optional(),
  EMAIL_PASS: z.string().optional(),
  EMAIL_FROM: z.string().optional(),

  // Verification codes and reset tokens.
  CODE_TTL_MINUTES: z.coerce.number().int().positive().default(10),
  CODE_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  RESET_TOKEN_TTL_MINUTES: z.coerce.number().int().positive().default(15),
}).superRefine((value, context) => {
  if (value.REFRESH_TOKEN_ABSOLUTE_TTL_DAYS < value.REFRESH_TOKEN_TTL_DAYS) {
    context.addIssue({
      code: "custom",
      path: ["REFRESH_TOKEN_ABSOLUTE_TTL_DAYS"],
      message: "Absolute refresh lifetime must be >= REFRESH_TOKEN_TTL_DAYS",
    });
  }
  if (value.NODE_ENV === "production" && !value.REDIS_URL) {
    context.addIssue({ code: "custom", path: ["REDIS_URL"], message: "REDIS_URL is required in production for shared cache and rate limits" });
  }
  if (value.NODE_ENV === "production" && value.REDIS_URL) {
    try {
      if (new URL(value.REDIS_URL).protocol !== "rediss:") throw new Error();
    } catch {
      context.addIssue({ code: "custom", path: ["REDIS_URL"], message: "Production Redis must use TLS (rediss://)" });
    }
  }
  if (value.NODE_ENV === "production" && value.TRUST_PROXY === 0) {
    context.addIssue({ code: "custom", path: ["TRUST_PROXY"], message: "Set TRUST_PROXY to the trusted TLS proxy hop count in production" });
  }
  if (value.NODE_ENV === "production") {
    const origins = parseCorsOrigins(value.CORS_ORIGIN);
    if (origins.length === 0) {
      context.addIssue({ code: "custom", path: ["CORS_ORIGIN"], message: "Configure at least one exact HTTPS frontend origin" });
    }
    for (const origin of origins) {
      try {
        if (new URL(origin).protocol !== "https:" || new URL(origin).origin !== origin) throw new Error();
      } catch {
        context.addIssue({ code: "custom", path: ["CORS_ORIGIN"], message: "Production CORS origins must be exact HTTPS origins without paths" });
        break;
      }
    }
  }
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  // Never log values, only which keys are wrong.
  const issues = parsed.error.issues
    .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("\n");
  // eslint-disable-next-line no-console
  console.error(`Invalid environment configuration:\n${issues}`);
  process.exit(1);
}

const raw = parsed.data;

export const env = {
  ...raw,
  isProduction: raw.NODE_ENV === "production",
  isTest: raw.NODE_ENV === "test",
  isDevelopment: raw.NODE_ENV === "development",
  // Parsed allowlist used by CORS and the Origin check.
  corsOrigins: parseCorsOrigins(raw.CORS_ORIGIN),
  // Email is "configured" only when the SMTP host and credentials are present.
  emailConfigured: Boolean(raw.SMTP_HOST && raw.EMAIL_USER && raw.EMAIL_PASS),
} as const;

export type Env = typeof env;
