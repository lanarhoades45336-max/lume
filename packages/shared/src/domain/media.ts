export const CROP_PRESETS = ["1:1", "4:5", "9:16", "16:9"] as const;
export type CropPreset = (typeof CROP_PRESETS)[number];

export type MediaKind = "image" | "video";

export const MAX_VIDEO_SECONDS = 60;
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 512 * 1024 * 1024;
export const MIN_PART_SIZE = 5 * 1024 * 1024;
export const MAX_PARTS = 1000;

export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/heic",
] as const;
export const ACCEPTED_VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;

const PRESET_RATIO: Record<CropPreset, number> = {
  "1:1": 1,
  "4:5": 4 / 5,
  "9:16": 9 / 16,
  "16:9": 16 / 9,
};

export const presetRatio = (preset: CropPreset): number => PRESET_RATIO[preset];

/** Picks the closest preset for an intrinsic size, used to reserve layout space before load. */
export function closestPreset(width: number, height: number): CropPreset {
  const ratio = width / height;
  let best: CropPreset = "1:1";
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const preset of CROP_PRESETS) {
    const delta = Math.abs(Math.log(ratio / PRESET_RATIO[preset]));
    if (delta < bestDelta) {
      bestDelta = delta;
      best = preset;
    }
  }
  return best;
}

export type MediaProblem =
  | "unsupported_type"
  | "too_large"
  | "too_long"
  | "empty"
  | "duration_required"
  | "duration_unknown";

export type MediaCheck = { ok: true } | { ok: false; problem: MediaProblem };

export function checkMedia(input: {
  kind: MediaKind;
  mime: string;
  bytes: number;
  durationMs?: number | null;
}): MediaCheck {
  if (input.bytes <= 0) return { ok: false, problem: "empty" };
  if (input.kind === "image") {
    if (!ACCEPTED_IMAGE_TYPES.includes(input.mime as (typeof ACCEPTED_IMAGE_TYPES)[number])) {
      return { ok: false, problem: "unsupported_type" };
    }
    if (input.bytes > MAX_IMAGE_BYTES) return { ok: false, problem: "too_large" };
    return { ok: true };
  }

  if (!ACCEPTED_VIDEO_TYPES.includes(input.mime as (typeof ACCEPTED_VIDEO_TYPES)[number])) {
    return { ok: false, problem: "unsupported_type" };
  }
  if (input.bytes > MAX_VIDEO_BYTES) return { ok: false, problem: "too_large" };
  if (input.durationMs == null) return { ok: false, problem: "duration_required" };
  if (!Number.isFinite(input.durationMs) || input.durationMs <= 0) {
    return { ok: false, problem: "duration_unknown" };
  }
  if (input.durationMs > MAX_VIDEO_SECONDS * 1000) return { ok: false, problem: "too_long" };
  return { ok: true };
}

export function partCount(bytes: number, partSize: number): number {
  if (bytes <= 0) return 0;
  if (partSize <= 0) throw new RangeError("partSize must be positive");
  return Math.ceil(bytes / partSize);
}

export function planParts(bytes: number): { partSize: number; count: number } {
  if (bytes <= 0) return { partSize: MIN_PART_SIZE, count: 0 };
  const ideal = Math.ceil(bytes / MAX_PARTS);
  const partSize = Math.max(MIN_PART_SIZE, Math.ceil(ideal / (1024 * 1024)) * 1024 * 1024);
  return { partSize, count: partCount(bytes, partSize) };
}

/** Range of bytes for a 1-based part number, clamped to the payload. */
export function partRange(
  bytes: number,
  partSize: number,
  partNumber: number,
): { start: number; end: number } {
  const count = partCount(bytes, partSize);
  if (partNumber < 1 || partNumber > count) throw new RangeError("part out of range");
  const start = (partNumber - 1) * partSize;
  return { start, end: Math.min(bytes, start + partSize) - 1 };
}

export function missingParts(uploaded: number[], count: number): number[] {
  const seen = new Set(uploaded);
  const missing: number[] = [];
  for (let n = 1; n <= count; n += 1) if (!seen.has(n)) missing.push(n);
  return missing;
}
