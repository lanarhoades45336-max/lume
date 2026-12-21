export type MusicTrack = {
  id: string;
  title: string;
  mood: string;
  src: string;
  bpm: number;
};

export const MUSIC_TRACKS: MusicTrack[] = [
  {
    id: "first-light",
    title: "First Light",
    mood: "Warm pad",
    src: "/music/first-light.m4a",
    bpm: 72,
  },
  { id: "low-tide", title: "Low Tide", mood: "Soft pulse", src: "/music/low-tide.m4a", bpm: 64 },
  {
    id: "night-walk",
    title: "Night Walk",
    mood: "Cool drift",
    src: "/music/night-walk.m4a",
    bpm: 84,
  },
];

export function trackById(id: string | null): MusicTrack | null {
  return id ? (MUSIC_TRACKS.find((track) => track.id === id) ?? null) : null;
}
