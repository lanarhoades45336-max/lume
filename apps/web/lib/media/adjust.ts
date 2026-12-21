import type { Adjustments } from "./types";

const clamp = (value: number) => Math.min(255, Math.max(0, value));

/**
 * Exposure in stops, contrast/saturation as -1..1, vignette as 0..1.
 * All zero is the identity transform.
 */
export function adjustPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  adjustments: Adjustments,
): void {
  const { exposure, contrast, saturation, vignette } = adjustments;
  if (exposure === 0 && contrast === 0 && saturation === 0 && vignette === 0) return;

  const gain = 2 ** exposure;
  const contrastFactor = 1 + contrast;
  const sat = Math.max(0, 1 + saturation);
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const maxDistance = Math.hypot(cx, cy) || 1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      let r = (data[i] ?? 0) * gain;
      let g = (data[i + 1] ?? 0) * gain;
      let b = (data[i + 2] ?? 0) * gain;

      r = (r - 128) * contrastFactor + 128;
      g = (g - 128) * contrastFactor + 128;
      b = (b - 128) * contrastFactor + 128;

      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = luma + (r - luma) * sat;
      g = luma + (g - luma) * sat;
      b = luma + (b - luma) * sat;

      if (vignette > 0) {
        const distance = Math.hypot(x - cx, y - cy) / maxDistance;
        const shade = 1 - vignette * Math.max(0, distance - 0.35) ** 1.4;
        r *= shade;
        g *= shade;
        b *= shade;
      }

      data[i] = clamp(r);
      data[i + 1] = clamp(g);
      data[i + 2] = clamp(b);
    }
  }
}

export function isIdentity(adjustments: Adjustments): boolean {
  return (
    adjustments.exposure === 0 &&
    adjustments.contrast === 0 &&
    adjustments.saturation === 0 &&
    adjustments.vignette === 0
  );
}
