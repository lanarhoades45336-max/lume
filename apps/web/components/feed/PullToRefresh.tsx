"use client";

import { durations } from "@lume/motion";
import { useRef, useState } from "react";

const THRESHOLD = 72;

type Props = { onRefresh: () => Promise<void>; children: React.ReactNode };

export function PullToRefresh({ onRefresh, children }: Props) {
  const startY = useRef<number | null>(null);
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  async function finish(): Promise<void> {
    if (pull >= THRESHOLD && !refreshing) {
      setRefreshing(true);
      const started = performance.now();
      try {
        await onRefresh();
      } finally {
        // Keep the arc readable for one short beat, but never exceed the 800ms budget.
        const elapsed = performance.now() - started;
        if (elapsed < 240) await new Promise((resolve) => setTimeout(resolve, 240 - elapsed));
        setRefreshing(false);
      }
    }
    startY.current = null;
    setPull(0);
  }

  return (
    <div
      className="ptr"
      data-refreshing={refreshing}
      onTouchStart={(event) => {
        if (window.scrollY > 0) return;
        startY.current = event.touches[0]?.clientY ?? null;
      }}
      onTouchMove={(event) => {
        if (startY.current === null) return;
        const delta = (event.touches[0]?.clientY ?? startY.current) - startY.current;
        if (delta > 0) setPull(Math.min(96, delta * 0.5));
      }}
      onTouchEnd={() => void finish()}
      onTouchCancel={() => {
        startY.current = null;
        setPull(0);
      }}
      style={
        {
          "--ptr-pull": `${pull}px`,
          "--ptr-progress": pull / THRESHOLD,
        } as React.CSSProperties
      }
    >
      <span
        className="ptr-arc"
        data-armed={pull >= THRESHOLD}
        aria-hidden="true"
        style={{ transitionDuration: `${durations.fast}ms` }}
      />
      <div
        className="ptr-content"
        style={{ transform: `translateY(${refreshing ? THRESHOLD / 2 : pull}px)` }}
      >
        {children}
      </div>
    </div>
  );
}
