import { adjustPixels } from "./adjust";
import { cropRect, cropRectPx, outputSize } from "./crop";
import { applyLut } from "./lut";
import type { ComposeState, TextOverlay } from "./types";

export type RenderSource = HTMLImageElement | HTMLVideoElement | ImageBitmap;

function sourceSize(source: RenderSource): { width: number; height: number } {
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  return { width: source.width, height: source.height };
}

export function drawText(
  ctx: CanvasRenderingContext2D,
  overlay: TextOverlay,
  width: number,
  height: number,
): void {
  const size = Math.max(12, Math.round(overlay.size * width));
  ctx.save();
  ctx.font = `600 ${size}px ui-serif, Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = overlay.color;
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = size * 0.18;
  ctx.shadowOffsetY = size * 0.05;
  ctx.fillText(overlay.text, overlay.x * width, overlay.y * height, width * 0.92);
  ctx.restore();
}

/** Renders crop + LUT + adjustments + text in one pass at the chosen aspect. */
export function renderComposition(
  source: RenderSource,
  state: ComposeState,
  longEdge = 1440,
): HTMLCanvasElement {
  const { width, height } = sourceSize(source);
  const out = outputSize(width, height, state.aspect, longEdge);
  const canvas = document.createElement("canvas");
  canvas.width = out.width;
  canvas.height = out.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas is not available");

  const rect = cropRectPx(
    width,
    height,
    cropRect(width, height, state.aspect, state.offsetX, state.offsetY),
  );
  ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, out.width, out.height);

  const frame = ctx.getImageData(0, 0, out.width, out.height);
  applyLut(frame.data, state.lut);
  adjustPixels(frame.data, out.width, out.height, state.adjustments);
  ctx.putImageData(frame, 0, 0);

  if (state.text?.text.trim()) drawText(ctx, state.text, out.width, out.height);
  return canvas;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  type = "image/jpeg",
  quality = 0.92,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not encode the frame"))),
      type,
      quality,
    );
  });
}
