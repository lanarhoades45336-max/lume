import type { ReactNode } from "react";
import { cn } from "../lib/cn";

type Props = {
  children: ReactNode;
  direction?: "row" | "column";
  gap?: "1" | "2" | "3" | "4" | "5" | "6";
  align?: "start" | "center" | "end" | "stretch";
  justify?: "start" | "center" | "end" | "between";
  wrap?: boolean;
  className?: string;
};

export function Stack({
  children,
  direction = "column",
  gap = "3",
  align = "stretch",
  justify = "start",
  wrap = false,
  className,
}: Props) {
  return (
    <div
      className={cn("lui-stack", className)}
      data-direction={direction}
      data-gap={gap}
      data-align={align}
      data-justify={justify}
      data-wrap={wrap || undefined}
    >
      {children}
    </div>
  );
}
