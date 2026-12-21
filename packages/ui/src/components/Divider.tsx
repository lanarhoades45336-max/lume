import { cn } from "../lib/cn";

export function Divider({ label, className }: { label?: string; className?: string }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: the divider carries an optional inline label
    <div className={cn("lui-divider", className)} role="separator" aria-label={label}>
      {label ? <span>{label}</span> : null}
    </div>
  );
}
