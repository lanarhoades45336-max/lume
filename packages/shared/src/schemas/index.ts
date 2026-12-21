import { z } from "zod";
import { CAPTION_MAX } from "../domain/caption";
import { CROP_PRESETS, MAX_VIDEO_SECONDS } from "../domain/media";
import { REPORT_REASONS } from "../domain/report";

export const handleSchema = z
  .string()
  .min(3)
  .max(24)
  .regex(/^[a-z0-9_]+$/, "letters, numbers and underscores only");

export const emailSchema = z.string().trim().toLowerCase().email().max(254);

export const passwordSchema = z
  .string()
  .min(10, "use at least 10 characters")
  .max(200)
  .refine((value) => /[a-z]/i.test(value) && /\d/.test(value), "include a letter and a number");

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  handle: handleSchema,
  displayName: z.string().trim().min(1).max(60),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
});

export const refreshSchema = z.object({ refreshToken: z.string().min(20).max(512) });

export const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(60).optional(),
  bio: z.string().trim().max(280).optional(),
  avatarMediaId: z.string().uuid().nullable().optional(),
  coverMediaId: z.string().uuid().nullable().optional(),
});

export const createPostSchema = z.object({
  caption: z.string().max(CAPTION_MAX).default(""),
  mediaIds: z.array(z.string().uuid()).min(1).max(10),
  altText: z.string().max(420).optional(),
  visibility: z.enum(["public", "unlisted"]).default("public"),
});

export const commentSchema = z.object({
  body: z.string().trim().min(1).max(1000),
  parentId: z.string().uuid().optional(),
});

export const reportSchema = z.object({
  targetType: z.enum(["post", "comment", "user"]),
  targetId: z.string().uuid(),
  reason: z.enum(REPORT_REASONS).optional(),
  detail: z.string().trim().max(1000).optional(),
});

export const cropSchema = z.enum(CROP_PRESETS);

export const LUT_NAMES = ["neutral", "ember", "halo", "fade", "mono", "dusk"] as const;
export const MUSIC_IDS = ["first-light", "low-tide", "night-walk"] as const;

export const composeSchema = z.object({
  aspect: cropSchema.default("4:5"),
  offsetX: z.number().min(-1).max(1).default(0),
  offsetY: z.number().min(-1).max(1).default(0),
  lut: z.enum(LUT_NAMES).default("neutral"),
  adjustments: z
    .object({
      exposure: z.number().min(-2).max(2).default(0),
      contrast: z.number().min(-1).max(1).default(0),
      saturation: z.number().min(-1).max(1).default(0),
      vignette: z.number().min(0).max(1).default(0),
    })
    .default({ exposure: 0, contrast: 0, saturation: 0, vignette: 0 }),
  text: z
    .object({
      text: z.string().trim().min(1).max(120),
      x: z.number().min(0).max(1).default(0.5),
      y: z.number().min(0).max(1).default(0.82),
      size: z.number().min(0.02).max(0.2).default(0.06),
      color: z
        .string()
        .regex(/^#[0-9a-fA-F]{6}$/)
        .default("#ffffff"),
    })
    .nullable()
    .optional(),
  music: z.enum(MUSIC_IDS).nullable().optional(),
});


export const mediaInitSchema = z.object({
  kind: z.enum(["image", "video"]),
  mime: z.string().min(3).max(120),
  bytes: z
    .number()
    .int()
    .positive()
    .max(512 * 1024 * 1024),
  durationMs: z
    .number()
    .int()
    .positive()
    .max(MAX_VIDEO_SECONDS * 1000)
    .nullable()
    .optional(),
  width: z.number().int().positive().max(8192).optional(),
  height: z.number().int().positive().max(8192).optional(),
  compose: composeSchema.optional(),
});

export const feedQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(30).default(12),
  author: handleSchema.optional(),
});

export const searchQuerySchema = z.object({
  q: z.string().trim().min(1).max(80),
  type: z.enum(["posts", "users", "all"]).default("all"),
  limit: z.coerce.number().int().min(1).max(30).default(12),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreatePostInput = z.infer<typeof createPostSchema>;
export type CommentInput = z.infer<typeof commentSchema>;
export type ReportInput = z.infer<typeof reportSchema>;
export type MediaInitInput = z.infer<typeof mediaInitSchema>;
export type ComposeInput = z.infer<typeof composeSchema>;
export type FeedQuery = z.infer<typeof feedQuerySchema>;
export type SearchQuery = z.infer<typeof searchQuerySchema>;
