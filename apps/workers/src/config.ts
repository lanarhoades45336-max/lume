import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().default("postgresql://lume:lume@127.0.0.1:5432/lume?schema=public"),
  REDIS_URL: z.string().default("redis://127.0.0.1:6379"),
  STORAGE_DRIVER: z.enum(["fs", "s3"]).default("fs"),
  STORAGE_ROOT: z.string().default("../api/storage"),
  STORAGE_PUBLIC_PREFIX: z.string().default("/storage"),
  PUBLIC_ORIGIN: z.string().default("http://localhost:12000"),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().default("auto"),
  S3_ENDPOINT: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  WORKER_PORT: z.coerce.number().int().positive().default(12003),
  MEDIA_CONCURRENCY: z.coerce.number().int().positive().default(2),
  FFMPEG_PATH: z.string().default("ffmpeg"),
  FFPROBE_PATH: z.string().default("ffprobe"),
  MUSIC_DIR: z.string().default("../web/public/music"),
  FONT_PATH: z.string().default("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),
});

export type WorkerConfig = z.infer<typeof schema>;
let cached: WorkerConfig | null = null;

export function config(): WorkerConfig {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `invalid environment: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
    );
  }
  cached = parsed.data;
  return cached;
}

export function redisConnection(): { host: string; port: number; password?: string; db?: number } {
  const url = new URL(config().REDIS_URL);
  return {
    host: url.hostname,
    port: Number(url.port || 6379),
    password: url.password || undefined,
    db: url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0,
  };
}
