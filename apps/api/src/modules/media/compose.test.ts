import { describe, expect, it } from "vitest";
import { composeFromRow } from "./compose";

describe("composeFromRow", () => {
  it("returns null without an aspect", () => {
    expect(
      composeFromRow({
        composeAspect: null,
        composeOffsetX: 0,
        composeOffsetY: 0,
        composeLut: null,
        composeAdjustments: null,
        composeText: null,
        composeMusic: null,
      }),
    ).toBeNull();
  });

  it("maps stored compose fields", () => {
    expect(
      composeFromRow({
        composeAspect: "4:5",
        composeOffsetX: 0.1,
        composeOffsetY: -0.2,
        composeLut: "ember",
        composeAdjustments: { exposure: 0.2, contrast: 0.1, saturation: 0.3, vignette: 0.4 },
        composeText: { text: "hi", x: 0.5, y: 0.8, size: 0.06, color: "#ffffff" },
        composeMusic: "first-light",
      }),
    ).toMatchObject({ aspect: "4:5", lut: "ember", music: "first-light" });
  });
});
