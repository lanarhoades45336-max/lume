"use client";

import { durations } from "@lume/motion";
import { useCallback, useEffect, useRef } from "react";

const HOLD_MS = 320;
const RATE = 2;

/** Long-press ramps a video to 2× and eases it back to 1× on release. */
export function useSpeedPress(videoRef: React.RefObject<HTMLVideoElement | null>) {
  const holdTimer = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  const engaged = useRef(false);

  const cancelFrame = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  const release = useCallback(() => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = null;
    if (!engaged.current) return;
    engaged.current = false;
    const video = videoRef.current;
    if (!video) return;
    cancelFrame();
    const from = video.playbackRate;
    const started = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - started) / durations.base);
      video.playbackRate = from + (1 - from) * t;
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [cancelFrame, videoRef]);

  const press = useCallback(() => {
    if (holdTimer.current !== null) window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => {
      const video = videoRef.current;
      if (!video) return;
      cancelFrame();
      engaged.current = true;
      video.playbackRate = RATE;
    }, HOLD_MS);
  }, [cancelFrame, videoRef]);

  useEffect(() => release, [release]);

  return {
    onPointerDown: press,
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
  };
}
