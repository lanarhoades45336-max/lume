import type { Aspect } from "./types";

export const ASPECT_RATIOS: Record<Aspect, number> = {
  "1:1": 1,
  "4:5": 4 / 5,
  "9:16": 9 / 16,
  "16:9": 16 / 9,
};

export type CropRect = { x: number; y: number; width: number; height: number };

/**
 * Normalized crop rect for an aspect inside a source of `width` x `height`.
 * Offsets run -1..1 across the slack on each axis; 0 centres the frame.
 */
export function cropRect(
  width: number,
  height: number,
  aspect: Aspect,
  offsetX = 0,
  offsetY = 0,
): CropRect {
  if (width <= 0 || height <= 0) throw new Error("Source must have a positive size");
  const target = ASPECT_RATIOS[aspect];
  const sourceRatio = width / height;

  let cropWidth = width;
  let cropHeight = height;
  if (sourceRatio > target) cropWidth = height * target;
  else cropHeight = width / target;

  const slackX = width - cropWidth;
  const slackY = height - cropHeight;
  const clamp = (value: number) => Math.min(1, Math.max(-1, value));
  const left = slackX / 2 + snapPixels((slackX / 2) * clamp(offsetX), width);
  const top = slackY / 2 + snapPixels((slackY / 2) * clamp(offsetY), height);

  return {
    x: left / width,
    y: top / height,
    width: cropWidth / width,
    height: cropHeight / height,
  };
}

export function cropRectPx(width: number, height: number, rect: CropRect): CropRect {
  return {
    x: Math.round(rect.x * width),
    y: Math.round(rect.y * height),
    width: Math.round(rect.width * width),
    height: Math.round(rect.height * height),
  };
}

/** Quantizes a pixel offset to the source grid, zeroing jitter within `tolerance` px. */
export function snapPixels(value: number, sourceSize: number, tolerance = 2): number {
  if (sourceSize <= 0) return 0;
  if (Math.abs(value) <= tolerance) return 0;
  return Math.min(sourceSize, Math.max(0, Math.round(value)));
}

export function outputSize(
  width: number,
  height: number,
  aspect: Aspect,
  longEdge = 1440,
): {
  width: number;
  height: number;
} {
  const ratio = ASPECT_RATIOS[aspect];
  const rect = cropRectPx(width, height, cropRect(width, height, aspect));
  const scale = Math.min(1, longEdge / Math.max(rect.width, rect.height));
  const outWidth = Math.max(2, Math.round((rect.width * scale) / 2) * 2);
  return { width: outWidth, height: Math.max(2, Math.round(outWidth / ratio)) };
}
