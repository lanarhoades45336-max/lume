"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";
import type { Size } from "./types";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> & {
  label: string;
  size?: Size;
  variant?: "ghost" | "solid";
  loading?: boolean;
  children: ReactNode;
};

export function IconButton({
  label,
  size = "md",
  variant = "ghost",
  loading = false,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: Props) {
  return (
    <button
      {...rest}
      type={type}
      className={cn("lui-icon-btn", className)}
      data-size={size}
      data-variant={variant}
      data-state={loading ? "loading" : disabled ? "disabled" : "default"}
      aria-label={label}
      title={label}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
    >
      {children}
    </button>
  );
}
