"use client";

import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import type { Tone } from "./types";

export function Toast({
  children,
  tone = "neutral",
  onDismiss,
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  onDismiss?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("lui-toast", className)} data-tone={tone} role="status" aria-live="polite">
      <span>{children}</span>
      {onDismiss ? (
        <button type="button" className="lui-icon-btn" aria-label="Dismiss" onClick={onDismiss}>
          ×
        </button>
      ) : null}
    </div>
  );
}
