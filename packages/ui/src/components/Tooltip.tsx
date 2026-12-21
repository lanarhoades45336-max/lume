"use client";

import type { ReactNode } from "react";
import { useId } from "react";
import { cn } from "../lib/cn";

export function Tooltip({
  label,
  children,
  side = "top",
  className,
}: {
  label: string;
  children: ReactNode;
  side?: "top" | "bottom";
  className?: string;
}) {
  const id = useId();
  return (
    <span className={cn("lui-tooltip", className)} data-side={side}>
      <span aria-describedby={id}>{children}</span>
      <span role="tooltip" id={id} className="lui-tooltip-label">
        {label}
      </span>
    </span>
  );
}
