import { cn } from "../lib/cn";
import type { Tone } from "./types";

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: React.ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span className={cn("lui-badge", className)} data-tone={tone}>
      {children}
    </span>
  );
}
