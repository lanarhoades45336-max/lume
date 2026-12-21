"use client";

import type { ReactNode } from "react";
import { useId, useState } from "react";
import { cn } from "../lib/cn";

type Tab = { id: string; label: string; content: ReactNode };

export function Tabs({
  tabs,
  initial,
  className,
}: {
  tabs: Tab[];
  initial?: string;
  className?: string;
}) {
  const [active, setActive] = useState(initial ?? tabs[0]?.id ?? "");
  const base = useId();
  const selected = tabs.find((tab) => tab.id === active) ?? tabs[0];
  return (
    <div className={cn("lui-tabs", className)}>
      <div className="lui-tablist" role="tablist" aria-label="Sections">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${base}-${tab.id}`}
            aria-selected={tab.id === selected?.id}
            aria-controls={`${base}-${tab.id}-panel`}
            tabIndex={tab.id === selected?.id ? 0 : -1}
            className="lui-tab"
            data-state={tab.id === selected?.id ? "selected" : "default"}
            onClick={() => setActive(tab.id)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
              event.preventDefault();
              const index = tabs.findIndex((item) => item.id === selected?.id);
              const delta = event.key === "ArrowRight" ? 1 : -1;
              const next = tabs[(index + delta + tabs.length) % tabs.length];
              if (next) setActive(next.id);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {selected ? (
        <div
          className="lui-tabpanel"
          role="tabpanel"
          id={`${base}-${selected.id}-panel`}
          aria-labelledby={`${base}-${selected.id}`}
        >
          {selected.content}
        </div>
      ) : null}
    </div>
  );
}
