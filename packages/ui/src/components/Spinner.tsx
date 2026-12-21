import { cn } from "../lib/cn";
import type { Size } from "./types";

export function Spinner({
  size = "md",
  label = "Loading",
  className,
}: {
  size?: Size;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn("lui-spinner", className)}
      data-size={size}
      role="status"
      aria-label={label}
    >
      <span aria-hidden="true" />
    </span>
  );
}
