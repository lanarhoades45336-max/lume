"use client";

import { LUTS } from "@/lib/media/lut";
import type { LutName } from "@/lib/media/types";

const NAMES = Object.keys(LUTS) as LutName[];

export function FilterStrip({
  value,
  onChange,
}: {
  value: LutName;
  onChange: (next: LutName) => void;
}) {
  return (
    <fieldset className="compose-group">
      <legend>Look</legend>
      {/* biome-ignore lint/a11y/useSemanticElements: a compact filter row, not a form section */}
      <div className="filter-strip" role="group" aria-label="Colour look">
        {NAMES.map((name) => (
          <button
            key={name}
            type="button"
            className="filter-chip"
            data-lut={name}
            aria-pressed={value === name}
            onClick={() => onChange(name)}
          >
            <span className={`filter-swatch filter-${name}`} aria-hidden="true" />
            {LUTS[name].label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
