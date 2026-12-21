import { describe, expect, it } from "vitest";
import { adjustPixels, isIdentity } from "../adjust";

function pixels(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i += 1) {
    data[i * 4] = 120;
    data[i * 4 + 1] = 130;
    data[i * 4 + 2] = 140;
    data[i * 4 + 3] = 255;
  }
  return data;
}

describe("adjustPixels", () => {
  it("is the identity at 0,0,0,0", () => {
    const data = pixels(4, 4);
    const copy = new Uint8ClampedArray(data);
    adjustPixels(data, 4, 4, { exposure: 0, contrast: 0, saturation: 0, vignette: 0 });
    expect(Array.from(data)).toEqual(Array.from(copy));
    expect(isIdentity({ exposure: 0, contrast: 0, saturation: 0, vignette: 0 })).toBe(true);
  });

  it("adds a stop of exposure", () => {
    const data = pixels(2, 2);
    adjustPixels(data, 2, 2, { exposure: 1, contrast: 0, saturation: 0, vignette: 0 });
    expect(data[0]).toBe(240);
    expect(data[1]).toBe(255);
  });

  it("desaturates to luma", () => {
    const data = pixels(2, 2);
    adjustPixels(data, 2, 2, { exposure: 0, contrast: 0, saturation: -1, vignette: 0 });
    expect(Math.abs(data[0] - data[1])).toBeLessThanOrEqual(1);
    expect(Math.abs(data[1] - data[2])).toBeLessThanOrEqual(1);
  });

  it("darkens corners more than the centre", () => {
    const width = 9;
    const height = 9;
    const data = new Uint8ClampedArray(width * height * 4).fill(200);
    adjustPixels(data, width, height, { exposure: 0, contrast: 0, saturation: 0, vignette: 0.8 });
    const centre = data[(4 * width + 4) * 4];
    const corner = data[0];
    expect(corner).toBeLessThan(centre);
  });
});
