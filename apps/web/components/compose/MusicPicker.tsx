"use client";

import { useEffect, useRef } from "react";
import { MUSIC_TRACKS } from "@/lib/media/music";

export function MusicPicker({
  value,
  onChange,
  duck,
}: {
  value: string | null;
  onChange: (next: string | null) => void;
  duck: boolean;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const track = MUSIC_TRACKS.find((item) => item.id === value) ?? null;

  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    element.volume = duck ? 0.18 : 0.55;
  }, [duck, value]);

  return (
    <fieldset className="compose-group">
      <legend>Music</legend>
      <div className="music-list" role="radiogroup" aria-label="Soundtrack">
        <label className="music-option">
          <input
            type="radio"
            name="music"
            checked={value === null}
            onChange={() => onChange(null)}
          />
          <span>No music</span>
        </label>
        {MUSIC_TRACKS.map((item) => (
          <label key={item.id} className="music-option">
            <input
              type="radio"
              name="music"
              checked={value === item.id}
              onChange={() => onChange(item.id)}
            />
            <span>
              {item.title} <em>{item.mood}</em>
            </span>
          </label>
        ))}
      </div>
      {track ? (
        <audio ref={audio} src={track.src} loop autoPlay muted={false} data-ducked={duck} />
      ) : null}
    </fieldset>
  );
}
