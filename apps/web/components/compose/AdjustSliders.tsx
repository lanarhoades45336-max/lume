"use client";

import type { Adjustments } from "@/lib/media/types";

const CONTROLS: Array<{
  key: keyof Adjustments;
  label: string;
  min: number;
  max: number;
  step: number;
}> = [
  { key: "exposure", label: "Exposure", min: -2, max: 2, step: 0.05 },
  { key: "contrast", label: "Contrast", min: -1, max: 1, step: 0.05 },
  { key: "saturation", label: "Saturation", min: -1, max: 1, step: 0.05 },
  { key: "vignette", label: "Vignette", min: 0, max: 1, step: 0.05 },
];

export function AdjustSliders({
  value,
  onChange,
}: {
  value: Adjustments;
  onChange: (next: Adjustments) => void;
}) {
  return (
    <fieldset className="compose-group">
      <legend>Adjust</legend>
      <div className="sliders">
        {CONTROLS.map((control) => (
          <label key={control.key} className="slider">
            <span>
              {control.label}
              <output>{value[control.key].toFixed(2)}</output>
            </span>
            <input
              type="range"
              min={control.min}
              max={control.max}
              step={control.step}
              value={value[control.key]}
              onChange={(event) =>
                onChange({ ...value, [control.key]: Number(event.target.value) })
              }
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
