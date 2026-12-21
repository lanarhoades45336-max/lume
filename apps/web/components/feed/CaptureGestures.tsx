"use client";

import { useRouter } from "next/navigation";
import { useRef } from "react";

type Start = { x: number; y: number; time: number };

export function CaptureGestures({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const start = useRef<Start | null>(null);

  function onTouchStart(event: React.TouchEvent<HTMLDivElement>): void {
    if (event.touches.length !== 1) {
      start.current = null;
      return;
    }
    const touch = event.touches[0];
    start.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
  }

  function onTouchEnd(event: React.TouchEvent<HTMLDivElement>): void {
    const origin = start.current;
    start.current = null;
    const touch = event.changedTouches[0];
    if (!origin || !touch) return;
    const dx = touch.clientX - origin.x;
    const dy = touch.clientY - origin.y;
    if (dy < -90 && Math.abs(dx) < 70 && Date.now() - origin.time < 700) {
      router.push("/upload");
    }
  }

  return (
    <div data-capture-gesture onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {children}
    </div>
  );
}
