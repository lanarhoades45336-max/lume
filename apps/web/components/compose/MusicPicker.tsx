"use client";

import { RadioGroup } from "@lume/ui";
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
  }, [duck]);

  return (
    <fieldset className="compose-group">
      <legend>Music</legend>
      <RadioGroup
        label="Soundtrack"
        name="music"
        value={value ?? "none"}
        options={[
          { value: "none", label: "No music" },
          ...MUSIC_TRACKS.map((item) => ({
            value: item.id,
            label: `${item.title} — ${item.mood}`,
          })),
        ]}
        onChange={(next) => onChange(next === "none" ? null : next)}
        className="music-list"
      />
      {track ? (
        <audio ref={audio} src={track.src} loop autoPlay muted={false} data-ducked={duck} />
      ) : null}
    </fieldset>
  );
}
