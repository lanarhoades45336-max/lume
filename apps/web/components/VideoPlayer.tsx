"use client";

import { useEffect, useRef, useState } from "react";

type Props = { src: string; poster: string | null; label: string };

export function VideoPlayer({ src, poster, label }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let destroyed = false;
    let hls: { destroy: () => void } | null = null;

    async function attach(): Promise<void> {
      if (!video) return;
      if (video.canPlayType("application/vnd.apple.mpegurl")) {
        video.src = src;
        return;
      }
      const mod = await import("hls.js");
      const Hls = mod.default;
      if (!Hls.isSupported()) {
        video.src = src;
        return;
      }
      const instance = new Hls({ maxBufferLength: 12, capLevelToPlayerSize: true });
      instance.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) setError("This clip could not be loaded.");
      });
      instance.loadSource(src);
      instance.attachMedia(video);
      hls = instance;
      if (destroyed) instance.destroy();
    }

    void attach();
    return () => {
      destroyed = true;
      hls?.destroy();
    };
  }, [src]);

  return (
    <div className="video-shell">
      {/* biome-ignore lint/a11y/useMediaCaption: the pipeline does not produce caption tracks; alt text is a v1.5 item */}
      <video
        ref={videoRef}
        controls
        playsInline
        poster={poster ?? undefined}
        preload="metadata"
        aria-label={label}
      />
      {error ? <span className="video-badge">{error}</span> : null}
    </div>
  );
}
