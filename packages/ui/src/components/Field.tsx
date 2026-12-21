"use client";

import type { ReactNode } from "react";
import { useId } from "react";
import { cn } from "../lib/cn";

type Props = {
  label: string;
  hint?: string;
  error?: string;
  children: (props: { id: string; describedBy?: string }) => ReactNode;
  className?: string;
};

export function Field({ label, hint, error, children, className }: Props) {
  const id = useId();
  const describedBy = error || hint ? `${id}-hint` : undefined;
  return (
    <div className={cn("lui-field", className)}>
      <label className="lui-label" htmlFor={id}>
        {label}
      </label>
      {children({ id, describedBy })}
      {error ? (
        <span className="lui-form-error" id={`${id}-hint`} role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className="lui-hint" id={`${id}-hint`}>
          {hint}
        </span>
      ) : null}
    </div>
  );
}
