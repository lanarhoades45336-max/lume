"use client";

import { useRef } from "react";
import { ASPECT_RATIOS, cropRect } from "@/lib/media/crop";
import type { Aspect, TextOverlay as TextSpec } from "@/lib/media/types";

type Props = {
  src: string;
  kind: "image" | "video";
  aspect: Aspect;
  offsetX: number;
  offsetY: number;
  text: TextSpec | null;
  onOffset: (x: number, y: number) => void;
  onText: (text: TextSpec | null) => void;
  onVideoPlayback?: (playing: boolean) => void;
};

export function CropFrame({
  src,
  kind,
  aspect,
  offsetX,
  offsetY,
  text,
  onOffset,
  onText,
  onVideoPlayback,
}: Props) {
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const textDrag = useRef(false);

  const clamp = (value: number) => Math.min(1, Math.max(-1, value));
  const rect = cropRect(1, 1, aspect);
  const position = `${50 + offsetX * 50}% ${50 + offsetY * 50}%`;

  function startDrag(event: React.PointerEvent): void {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, ox: offsetX, oy: offsetY };
  }

  function moveDrag(event: React.PointerEvent): void {
    const state = drag.current;
    const element = frame.current;
    if (!state || !element) return;
    const width = element.clientWidth || 1;
    const height = element.clientHeight || 1;
    onOffset(
      clamp(state.ox - ((event.clientX - state.x) / width) * 2),
      clamp(state.oy - ((event.clientY - state.y) / height) * 2),
    );
  }

  function keyDown(event: React.KeyboardEvent): void {
    const step = event.shiftKey ? 0.2 : 0.05;
    if (event.key === "ArrowLeft") onOffset(clamp(offsetX - step), offsetY);
    else if (event.key === "ArrowRight") onOffset(clamp(offsetX + step), offsetY);
    else if (event.key === "ArrowUp") onOffset(offsetX, clamp(offsetY - step));
    else if (event.key === "ArrowDown") onOffset(offsetX, clamp(offsetY + step));
    else if (event.key === "0") onOffset(0, 0);
    else return;
    event.preventDefault();
  }

  function moveText(event: React.PointerEvent): void {
    if (!text || !textDrag.current) return;
    const element = frame.current;
    if (!element) return;
    const bounds = element.getBoundingClientRect();
    onText({
      ...text,
      x: Math.min(0.95, Math.max(0.05, (event.clientX - bounds.left) / bounds.width)),
      y: Math.min(0.95, Math.max(0.05, (event.clientY - bounds.top) / bounds.height)),
    });
  }

  return (
    <div
      ref={frame}
      className="crop-frame"
      style={{ aspectRatio: ASPECT_RATIOS[aspect] }}
      tabIndex={0}
      role="slider"
      aria-label="Crop position"
      aria-valuemin={-1}
      aria-valuemax={1}
      aria-valuenow={Number(offsetX.toFixed(2))}
      aria-valuetext={`Horizontal ${Math.round(50 + offsetX * 50)}%, vertical ${Math.round(
        50 + offsetY * 50,
      )}%`}
      data-crop={aspect}
      data-rect={`${rect.width.toFixed(3)}x${rect.height.toFixed(3)}`}
      onKeyDown={keyDown}
      onPointerDown={startDrag}
      onPointerMove={moveDrag}
      onPointerUp={() => {
        drag.current = null;
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
    >
      {kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="Crop preview" draggable={false} style={{ objectPosition: position }} />
      ) : (
        <video
          src={src}
          muted
          loop
          autoPlay
          playsInline
          style={{ objectPosition: position }}
          onPlay={() => onVideoPlayback?.(true)}
          onPause={() => onVideoPlayback?.(false)}
        />
      )}
      {text ? (
        <span
          className="crop-text"
          style={{
            left: `${text.x * 100}%`,
            top: `${text.y * 100}%`,
            color: text.color,
            fontSize: `${Math.max(10, text.size * 260)}px`,
          }}
          onPointerDown={(event) => {
            event.stopPropagation();
            textDrag.current = true;
          }}
          onPointerMove={moveText}
          onPointerUp={() => {
            textDrag.current = false;
          }}
        >
          {text.text}
        </span>
      ) : null}
    </div>
  );
}
