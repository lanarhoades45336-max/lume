import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import type { Tone } from "./types";

type Props = {
  tone?: Tone;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
  className?: string;
};

export function Notice({ tone = "neutral", title, children, action, className }: Props) {
  return (
    <div className={cn("lui-notice", className)} data-tone={tone} role="status">
      {title ? <strong className="lui-notice-title">{title}</strong> : null}
      <div>{children}</div>
      {action ? <div className="lui-notice-action">{action}</div> : null}
    </div>
  );
}
