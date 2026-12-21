import { cn } from "../lib/cn";

type Props = {
  value?: number;
  max?: number;
  label?: string;
  indeterminate?: boolean;
  className?: string;
};

export function ProgressBar({
  value = 0,
  max = 100,
  label = "Progress",
  indeterminate = false,
  className,
}: Props) {
  const percent = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <span
      className={cn("lui-progress", className)}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={indeterminate ? undefined : value}
      data-indeterminate={indeterminate || undefined}
    >
      <span className="lui-progress-fill" style={{ width: `${percent}%` }} />
    </span>
  );
}
