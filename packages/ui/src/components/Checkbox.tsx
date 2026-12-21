"use client";

import type { InputHTMLAttributes } from "react";
import { useId } from "react";
import { cn } from "../lib/cn";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: string;
  hint?: string;
  error?: string;
};

export function Checkbox({ label, hint, error, className, id, ...rest }: Props) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <span className="lui-field">
      <label className="lui-check" htmlFor={inputId}>
        <input
          {...rest}
          id={inputId}
          type="checkbox"
          className={cn("lui-check-input", className)}
          aria-invalid={Boolean(error) || undefined}
        />
        <span>{label}</span>
      </label>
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
