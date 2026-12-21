"use client";

import type { InputHTMLAttributes } from "react";
import { useId } from "react";
import { cn } from "../lib/cn";

type Props = InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  hint?: string;
  error?: string;
  loading?: boolean;
};

export function Input({ label, hint, error, loading, className, id, ...rest }: Props) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <span className="lui-field">
      {label ? (
        <label className="lui-label" htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <input
        {...rest}
        id={inputId}
        className={cn("lui-input", className)}
        data-state={error ? "error" : loading ? "loading" : rest.disabled ? "disabled" : "default"}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={error || hint ? `${inputId}-hint` : undefined}
      />
      {error ? (
        <span className="lui-form-error" id={`${inputId}-hint`} role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="lui-hint" id={`${inputId}-hint`}>
          {hint}
        </span>
      ) : null}
    </span>
  );
}
