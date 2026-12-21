"use client";

import { cn } from "../lib/cn";

type Item = { label: string; onSelect?: () => void; disabled?: boolean; danger?: boolean };

export function Menu({
  label,
  items,
  className,
}: {
  label: string;
  items: Item[];
  className?: string;
}) {
  return (
    <details className={cn("lui-menu", className)}>
      <summary className="lui-btn" data-variant="ghost">
        {label}
      </summary>
      <div className="lui-menu-list" role="menu">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            className="lui-menu-item"
            data-danger={item.danger || undefined}
            disabled={item.disabled}
            onClick={item.onSelect}
          >
            {item.label}
          </button>
        ))}
      </div>
    </details>
  );
}
