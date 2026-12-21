"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";
import type { Size } from "./types";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: Size;
  loading?: boolean;
  error?: string | boolean;
  fullWidth?: boolean;
  children: ReactNode;
};

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  error = false,
  fullWidth = false,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: Props) {
  const state = loading ? "loading" : error ? "error" : disabled ? "disabled" : "default";
  const button = (
    <button
      {...rest}
      type={type}
      className={cn("lui-btn", className)}
      data-variant={variant}
      data-size={size}
      data-state={state}
      data-full={fullWidth || undefined}
      aria-busy={loading || undefined}
      aria-invalid={Boolean(error) || undefined}
      disabled={disabled || loading}
    >
      {loading ? <span className="lui-btn-label">Working…</span> : children}
    </button>
  );
  if (typeof error !== "string") return button;
  return (
    <span className="lui-control">
      {button}
      <span className="lui-form-error" role="alert">
        {error}
      </span>
    </span>
  );
}
