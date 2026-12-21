import { cn } from "../lib/cn";
import type { Size } from "./types";

type Props = {
  src?: string | null;
  name: string;
  size?: Size | "xl";
  status?: "online" | "offline";
  className?: string;
};

function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export function Avatar({ src, name, size = "md", status, className }: Props) {
  return (
    <span className={cn("lui-avatar", className)} data-size={size} data-status={status}>
      {src ? (
        <img src={src} alt="" loading="lazy" />
      ) : (
        <span aria-hidden="true">{initials(name)}</span>
      )}
      <span className="lui-visually-hidden">{name}</span>
    </span>
  );
}
