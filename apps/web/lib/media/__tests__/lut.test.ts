import { describe, expect, it } from "vitest";
import { applyLut, LUTS, transformPixel } from "../lut";
import type { LutName } from "../types";

const NAMES = Object.keys(LUTS) as LutName[];

function gradient(): Uint8ClampedArray {
  const data = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i += 1) {
    data[i * 4] = i;
    data[i * 4 + 1] = 255 - i;
    data[i * 4 + 2] = (i * 7) % 256;
    data[i * 4 + 3] = 255;
  }
  return data;
}

describe("LUTs", () => {
  it("ships six looks", () => {
    expect(NAMES).toHaveLength(6);
    expect(NAMES).toContain("neutral");
  });

  for (const name of NAMES) {
    it(`${name} keeps every channel inside the 0..255 range without clipping`, () => {
      const matrix = LUTS[name].matrix;
      for (let v = 0; v <= 255; v += 1) {
        const [r, g, b, a] = transformPixel(matrix, v, 255 - v, (v * 7) % 256);
        for (const channel of [r, g, b]) {
          expect(channel).toBeGreaterThanOrEqual(0);
          expect(channel).toBeLessThanOrEqual(255);
        }
        expect(a).toBeCloseTo(255, 6);
      }
    });
  }

  it("neutral is the identity", () => {
    const data = gradient();
    const copy = new Uint8ClampedArray(data);
    applyLut(data, "neutral");
    expect(Array.from(data)).toEqual(Array.from(copy));
  });

  it("mono removes chroma", () => {
    const data = new Uint8ClampedArray([200, 40, 90, 255]);
    applyLut(data, "mono");
    expect(Math.abs(data[0] - data[1])).toBeLessThanOrEqual(1);
    expect(Math.abs(data[1] - data[2])).toBeLessThanOrEqual(1);
  });
});
