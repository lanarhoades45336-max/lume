"use client";

import { ASPECT_RATIOS } from "@/lib/media/crop";
import type { Aspect, ComposeState } from "@/lib/media/types";
import { AdjustSliders } from "./AdjustSliders";
import { CropFrame } from "./CropFrame";
import { FilterStrip } from "./FilterStrip";
import { MusicPicker } from "./MusicPicker";
import { TextOverlay } from "./TextOverlay";

const ASPECTS = Object.keys(ASPECT_RATIOS) as Aspect[];

type Props = {
  src: string;
  kind: "image" | "video";
  state: ComposeState;
  onChange: (next: ComposeState) => void;
  duck: boolean;
  onVideoPlayback: (playing: boolean) => void;
};

export function Composer({ src, kind, state, onChange, duck, onVideoPlayback }: Props) {
  return (
    <div className="composer">
      {/* biome-ignore lint/a11y/useSemanticElements: a compact chip row, not a form section */}
      <div className="aspect-row" role="group" aria-label="Aspect ratio">
        {ASPECTS.map((aspect) => (
          <button
            key={aspect}
            type="button"
            className="aspect-chip"
            aria-pressed={state.aspect === aspect}
            data-aspect={aspect}
            onClick={() => onChange({ ...state, aspect })}
          >
            {aspect}
          </button>
        ))}
      </div>

      <CropFrame
        src={src}
        kind={kind}
        aspect={state.aspect}
        offsetX={state.offsetX}
        offsetY={state.offsetY}
        text={state.text}
        onOffset={(offsetX, offsetY) => onChange({ ...state, offsetX, offsetY })}
        onText={(text) => onChange({ ...state, text })}
        onVideoPlayback={onVideoPlayback}
      />

      <FilterStrip value={state.lut} onChange={(lut) => onChange({ ...state, lut })} />
      <AdjustSliders
        value={state.adjustments}
        onChange={(adjustments) => onChange({ ...state, adjustments })}
      />
      <TextOverlay value={state.text} onChange={(text) => onChange({ ...state, text })} />
      <MusicPicker
        value={state.music}
        onChange={(music) => onChange({ ...state, music })}
        duck={duck}
      />
    </div>
  );
}
