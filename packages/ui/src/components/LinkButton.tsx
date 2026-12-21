"use client";

import type { AnchorHTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";
import type { Size } from "./types";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & {
  variant?: "primary" | "secondary" | "ghost";
  size?: Size;
  children: ReactNode;
};

export function LinkButton({
  variant = "primary",
  size = "md",
  className,
  children,
  ...rest
}: Props) {
  return (
    <a {...rest} className={cn("lui-btn", className)} data-variant={variant} data-size={size}>
      {children}
    </a>
  );
}
