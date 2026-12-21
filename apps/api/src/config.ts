import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().positive().default(12002),
  PUBLIC_ORIGIN: z.string().url().default("http://localhost:12000"),
  DATABASE_URL: z.string().default("postgresql://lume:lume@127.0.0.1:5432/lume?schema=public"),
  REDIS_URL: z.string().default("redis://127.0.0.1:6379"),
  STORAGE_DRIVER: z.enum(["fs", "s3"]).default("fs"),
  STORAGE_ROOT: z.string().default("./storage"),
  STORAGE_PUBLIC_PREFIX: z.string().default("/storage"),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default("auto"),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  UPLOAD_SIGNING_SECRET: z.string().min(16).default("dev-upload-secret-change-me"),
  JWT_SECRET: z.string().min(16).default("dev-jwt-secret-change-me"),
  ACCESS_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TTL_SECONDS: z.coerce.number().int().positive().default(2_592_000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
});

export type Config = z.infer<typeof schema>;

let cached: Config | null = null;

export function config(): Config {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`invalid environment: ${detail}`);
  }
  cached = parsed.data;
  return cached;
}

export const isProd = (): boolean => config().NODE_ENV === "production";
