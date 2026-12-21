"use client";

import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn";

type Props = HTMLAttributes<HTMLElement> & {
  as?: "article" | "section" | "div";
  loading?: boolean;
  error?: string;
  children: ReactNode;
};

export function Card({
  as: Element = "article",
  loading = false,
  error,
  className,
  children,
  ...rest
}: Props) {
  return (
    <Element
      {...rest}
      className={cn("lui-card", className)}
      data-state={error ? "error" : loading ? "loading" : "default"}
      aria-busy={loading || undefined}
    >
      {error ? <p className="lui-form-error">{error}</p> : children}
    </Element>
  );
}
