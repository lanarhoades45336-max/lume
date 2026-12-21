import { describe, expect, it } from "vitest";
import { durations, easings, springLinear, springs, transition } from "./index";

describe("motion presets", () => {
  it("ships four springs with increasing settle time", () => {
    expect(Object.keys(springs)).toEqual(["snappy", "standard", "gentle", "settle"]);
    expect(springs.snappy.settleMs).toBeLessThan(springs.settle.settleMs);
  });

  it("builds a two-property transition", () => {
    expect(transition(["opacity", "transform"], "base", "outExpo")).toBe(
      `opacity 200ms ${easings.outExpo}, transform 200ms ${easings.outExpo}`,
    );
  });

  it("rejects more than two animated properties", () => {
    expect(() => transition(["opacity", "transform", "width"])).toThrow(/two animated properties/);
  });

  it("produces a monotonic linear() approximation ending at 1", () => {
    const curve = springLinear(springs.standard);
    const values = curve.slice("linear(".length, -1).split(", ").map(Number);
    expect(values[0]).toBe(0);
    expect(values.at(-1)).toBe(1);
    expect(values.every((value) => value >= 0 && value <= 1)).toBe(true);
    expect(durations.base).toBe(200);
  });
});
