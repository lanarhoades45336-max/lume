"use client";

import type { TextareaHTMLAttributes } from "react";
import { useId } from "react";
import { cn } from "../lib/cn";

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
  hint?: string;
  error?: string;
};

export function Textarea({ label, hint, error, className, id, ...rest }: Props) {
  const generated = useId();
  const inputId = id ?? generated;
  return (
    <span className="lui-field">
      {label ? (
        <label className="lui-label" htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <textarea
        {...rest}
        id={inputId}
        className={cn("lui-input", "lui-textarea", className)}
        data-state={error ? "error" : rest.disabled ? "disabled" : "default"}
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
