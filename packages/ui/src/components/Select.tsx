"use client";

import type { SelectHTMLAttributes } from "react";
import { useId } from "react";
import { cn } from "../lib/cn";

type Option = { value: string; label: string; disabled?: boolean };

type Props = SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  hint?: string;
  error?: string;
  options: Option[];
};

export function Select({ label, hint, error, options, className, id, ...rest }: Props) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <span className="lui-field">
      {label ? (
        <label className="lui-label" htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <select
        {...rest}
        id={inputId}
        className={cn("lui-input", "lui-select", className)}
        data-state={error ? "error" : rest.disabled ? "disabled" : "default"}
        aria-invalid={Boolean(error) || undefined}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      {error ? (
        <span className="lui-form-error" role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="lui-hint">{hint}</span>
      ) : null}
    </span>
  );
}
