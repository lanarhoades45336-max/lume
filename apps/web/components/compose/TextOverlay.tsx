"use client";

import { Input } from "@lume/ui";
import type { TextOverlay as TextSpec } from "@/lib/media/types";

const COLORS = ["#ffffff", "#f6e7c1", "#ffd166", "#ff8a7a", "#9ad7ff"];

export function TextOverlay({
  value,
  onChange,
}: {
  value: TextSpec | null;
  onChange: (next: TextSpec | null) => void;
}) {
  const current = value ?? { text: "", x: 0.5, y: 0.82, size: 0.06, color: "#ffffff" };

  return (
    <fieldset className="compose-group">
      <legend>Text</legend>
      <Input
        label="Caption on the frame"
        maxLength={120}
        placeholder="A line of light"
        value={current.text}
        onChange={(event) => {
          const text = event.target.value;
          onChange(text.trim() ? { ...current, text } : null);
        }}
      />
      {value ? (
        <div className="row">
          <label className="slider">
            <span>
              Size<output>{Math.round(value.size * 100)}</output>
            </span>
            <input
              type="range"
              min={0.03}
              max={0.16}
              step={0.01}
              value={value.size}
              onChange={(event) => onChange({ ...value, size: Number(event.target.value) })}
            />
          </label>
          {/* biome-ignore lint/a11y/useSemanticElements: a compact swatch row, not a form section */}
          <div className="swatches" role="group" aria-label="Text colour">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className="swatch"
                style={{ background: color }}
                aria-label={`Colour ${color}`}
                aria-pressed={value.color === color}
                onClick={() => onChange({ ...value, color })}
              />
            ))}
          </div>
        </div>
      ) : null}
    </fieldset>
  );
}
