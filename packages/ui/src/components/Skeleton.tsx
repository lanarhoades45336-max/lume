import { cn } from "../lib/cn";

type Props = {
  width?: string | number;
  height?: string | number;
  radius?: "sm" | "md" | "full";
  className?: string;
};

export function Skeleton({ width = "100%", height = 12, radius = "sm", className }: Props) {
  return (
    <span
      className={cn("lui-skeleton", className)}
      data-radius={radius}
      aria-hidden="true"
      style={{ width, height }}
    />
  );
}
