import { describe, expect, it } from "vitest";
import { masterPlaylist, planRenditions, storyboardVtt } from "../ffmpeg";

describe("rendition ladder", () => {
  it("uses every rung at or below the source height", () => {
    const plan = planRenditions(1280, 720);
    expect(plan.map((rung) => rung.name)).toEqual(["720p", "540p", "360p"]);
    expect(plan[0]).toMatchObject({ width: 1280, height: 720 });
  });

  it("never upscales a small source", () => {
    const plan = planRenditions(480, 270);
    expect(plan).toHaveLength(1);
    expect(plan[0]?.height).toBe(270);
  });

  it("keeps dimensions even", () => {
    for (const rung of planRenditions(1918, 1079)) {
      expect(rung.width % 2).toBe(0);
      expect(rung.height % 2).toBe(0);
    }
  });

  it("writes a master playlist with one stream per rung", () => {
    const master = masterPlaylist(planRenditions(1920, 1080));
    expect(master.startsWith("#EXTM3U")).toBe(true);
    expect(master.match(/#EXT-X-STREAM-INF/g)).toHaveLength(4);
    expect(master).toContain("1080p/index.m3u8");
    expect(master).toContain("RESOLUTION=1920x1080");
  });
});

describe("storyboard", () => {
  it("emits one cue per two seconds up to twenty frames", () => {
    const vtt = storyboardVtt(6000);
    expect(vtt.startsWith("WEBVTT")).toBe(true);
    expect(vtt.match(/-->/g)).toHaveLength(3);
    expect(vtt).toContain("storyboard.jpg#xywh=");
    expect(storyboardVtt(120_000).match(/-->/g)).toHaveLength(20);
  });
});
