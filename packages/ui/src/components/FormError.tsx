import { cn } from "../lib/cn";

export function FormError({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={cn("lui-form-error", className)} role="alert">
      {children}
    </p>
  );
}
