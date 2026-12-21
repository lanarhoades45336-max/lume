import type { ComposeSpec } from "@lume/shared";
import type { MediaAsset } from "@prisma/client";

type ComposeColumns = Pick<
  MediaAsset,
  | "composeAspect"
  | "composeOffsetX"
  | "composeOffsetY"
  | "composeLut"
  | "composeAdjustments"
  | "composeText"
  | "composeMusic"
>;

export function composeFromRow(media: ComposeColumns): ComposeSpec | null {
  if (!media.composeAspect) return null;
  return {
    aspect: media.composeAspect as ComposeSpec["aspect"],
    offsetX: media.composeOffsetX,
    offsetY: media.composeOffsetY,
    lut: (media.composeLut ?? "neutral") as ComposeSpec["lut"],
    adjustments: (media.composeAdjustments ?? {
      exposure: 0,
      contrast: 0,
      saturation: 0,
      vignette: 0,
    }) as ComposeSpec["adjustments"],
    text: (media.composeText ?? null) as ComposeSpec["text"],
    music: (media.composeMusic ?? null) as ComposeSpec["music"],
  };
}
