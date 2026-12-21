"use client";

import { durations } from "@lume/motion";
import { useEffect, useRef, useState } from "react";
import { useSpeedPress } from "./feed/SpeedPress";

type Props = { src: string; poster: string | null; label: string };

let activeVideo: HTMLVideoElement | null = null;

export function VideoPlayer({ src, poster, label }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const shouldPlay = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const speedPress = useSpeedPress(videoRef);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let destroyed = false;
    let hls: { destroy: () => void } | null = null;
    video.muted = true;
    video.loop = true;

    const onPlay = () => {
      if (activeVideo && activeVideo !== video) activeVideo.pause();
      activeVideo = video;
      setPlaying(true);
    };
    const onPause = () => {
      if (activeVideo === video) activeVideo = null;
      setPlaying(false);
    };
    const onReady = () => {
      if (shouldPlay.current) void video.play().catch(() => undefined);
    };
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("canplay", onReady);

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

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        shouldPlay.current = entry.intersectionRatio >= 0.6;
        if (shouldPlay.current) {
          void video.play().catch(() => undefined);
        } else {
          video.pause();
        }
      },
      { threshold: [0, 0.6, 1] },
    );
    observer.observe(video);

    void attach();
    return () => {
      destroyed = true;
      observer.disconnect();
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("canplay", onReady);
      if (activeVideo === video) activeVideo = null;
      hls?.destroy();
    };
  }, [src]);

  return (
    <div className="video-shell" data-playing={playing} {...speedPress}>
      <video
        ref={videoRef}
        controls
        playsInline
        muted
        loop
        poster={poster ?? undefined}
        preload="metadata"
        aria-label={label}
      />
      {error ? <span className="video-badge">{error}</span> : null}
      <span
        className="speed-badge"
        aria-hidden="true"
        style={{ transitionDuration: `${durations.fast}ms` }}
      >
        Hold 2×
      </span>
    </div>
  );
}
