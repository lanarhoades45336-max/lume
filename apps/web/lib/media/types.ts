export type Aspect = "1:1" | "4:5" | "9:16" | "16:9";

export type LutName = "neutral" | "ember" | "halo" | "fade" | "mono" | "dusk";

export type Adjustments = {
  exposure: number;
  contrast: number;
  saturation: number;
  vignette: number;
};

export type TextOverlay = {
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
};

export type ComposeState = {
  aspect: Aspect;
  offsetX: number;
  offsetY: number;
  lut: LutName;
  adjustments: Adjustments;
  text: TextOverlay | null;
  music: string | null;
};

export const DEFAULT_ADJUSTMENTS: Adjustments = {
  exposure: 0,
  contrast: 0,
  saturation: 0,
  vignette: 0,
};

export const DEFAULT_COMPOSE: ComposeState = {
  aspect: "4:5",
  offsetX: 0,
  offsetY: 0,
  lut: "neutral",
  adjustments: DEFAULT_ADJUSTMENTS,
  text: null,
  music: null,
};
