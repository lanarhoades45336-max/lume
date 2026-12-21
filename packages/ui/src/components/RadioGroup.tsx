"use client";

import { useId } from "react";
import { cn } from "../lib/cn";

type Option = { value: string; label: string; disabled?: boolean };

type Props = {
  label: string;
  name?: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  error?: string;
  className?: string;
};

export function RadioGroup({ label, name, value, options, onChange, error, className }: Props) {
  const generated = useId();
  const group = name ?? generated;
  return (
    <fieldset className={cn("lui-field", "lui-radio-group", className)}>
      <legend className="lui-label">{label}</legend>
      {options.map((option) => (
        <label className="lui-check" key={option.value}>
          <input
            type="radio"
            name={group}
            value={option.value}
            checked={value === option.value}
            disabled={option.disabled}
            onChange={() => onChange(option.value)}
            className="lui-check-input"
          />
          <span>{option.label}</span>
        </label>
      ))}
      {error ? (
        <span className="lui-form-error" role="alert">
          {error}
        </span>
      ) : null}
    </fieldset>
  );
}
