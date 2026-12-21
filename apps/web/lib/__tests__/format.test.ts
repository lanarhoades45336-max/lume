import { describe, expect, it } from "vitest";
import { compact, duration, timeAgo } from "../format";

describe("formatting", () => {
  it("compacts large counts", () => {
    expect(compact(999)).toBe("999");
    expect(compact(12_400)).toBe("12.4K");
  });

  it("formats clip duration", () => {
    expect(duration(6000)).toBe("0:06");
    expect(duration(65_000)).toBe("1:05");
    expect(duration(null)).toBe("");
  });

  it("describes recent timestamps relatively", () => {
    const now = new Date().toISOString();
    expect(timeAgo(now)).toMatch(/now|second/);
    const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
    expect(timeAgo(hourAgo)).toContain("hour");
  });
});
