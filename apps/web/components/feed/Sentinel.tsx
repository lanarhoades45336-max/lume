"use client";

import { useEffect, useRef } from "react";

type Props = { onReach: () => void; disabled?: boolean };

export function Sentinel({ onReach, disabled = false }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element || disabled) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onReach();
      },
      { rootMargin: "0px 0px 1200px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [disabled, onReach]);

  return <div ref={ref} className="feed-sentinel" aria-hidden="true" />;
}
