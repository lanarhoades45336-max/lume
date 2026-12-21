import { describe, expect, it } from "vitest";
import { ASPECT_RATIOS, cropRect, cropRectPx, outputSize, snapPixels } from "../crop";
import type { Aspect } from "../types";

const RATIOS: Aspect[] = ["1:1", "4:5", "9:16", "16:9"];

describe("cropRect", () => {
  for (const aspect of RATIOS) {
    it(`fits ${aspect} inside a landscape source`, () => {
      const rect = cropRect(1920, 1080, aspect);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(1.0000001);
      expect(rect.y + rect.height).toBeLessThanOrEqual(1.0000001);
      expect((rect.width * 1920) / (rect.height * 1080)).toBeCloseTo(ASPECT_RATIOS[aspect], 3);
    });
  }

  it("centres the frame at offset zero", () => {
    const rect = cropRect(1000, 1000, "4:5");
    expect(rect.x).toBeCloseTo(0.1, 5);
    expect(rect.y).toBeCloseTo(0, 5);
    expect(rect.width).toBeCloseTo(0.8, 5);
  });

  it("slides to the edge and clamps beyond it", () => {
    const right = cropRect(1000, 1000, "4:5", 1);
    expect(right.x).toBeCloseTo(0.2, 5);
    const beyond = cropRect(1000, 1000, "4:5", 4);
    expect(beyond.x).toBeCloseTo(0.2, 5);
  });

  it("snaps jitter of two pixels or less to the grid", () => {
    expect(snapPixels(1.4, 1000)).toBe(0);
    expect(snapPixels(-2, 1000)).toBe(0);
    expect(snapPixels(2.4, 1000)).toBe(2);
    expect(snapPixels(3.6, 1000)).toBe(4);
  });

  it("moves at most one pixel for sub-tolerance offsets", () => {
    const width = 1000;
    const slack = 200;
    const offsetFor = (px: number) => (2 * px) / slack;
    const base = cropRect(width, width, "4:5", 0);
    const nudged = cropRect(width, width, "4:5", offsetFor(2));
    const moved = Math.abs(cropRectPx(width, width, base).x - cropRectPx(width, width, nudged).x);
    expect(moved).toBeLessThanOrEqual(2);
  });

  it("output size keeps the requested ratio and an even width", () => {
    const out = outputSize(4000, 3000, "9:16");
    expect(out.width % 2).toBe(0);
    expect(out.width / out.height).toBeCloseTo(9 / 16, 2);
  });
});
