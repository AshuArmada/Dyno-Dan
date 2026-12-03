import { describe, expect, it } from "vitest";
import { contrastRatio, linearizeSrgbChannel, meetsContrastThreshold, parseHexColor } from "../../src/engine";

describe("WCAG contrast math", () => {
  it("linearizes on both sides of the 0.04045 branch", () => {
    expect(linearizeSrgbChannel(0.04045 * 255 - 0.001)).toBeCloseTo((0.04045 - 0.001 / 255) / 12.92, 10);
    expect(linearizeSrgbChannel(0.04045 * 255)).toBeCloseTo(0.04045 / 12.92, 10);
    expect(linearizeSrgbChannel(0.04045 * 255 + 0.001)).toBeCloseTo(((0.04045 + 0.001 / 255 + 0.055) / 1.055) ** 2.4, 10);
  });
  it("handles extremes, equal colors, and invalid hex", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 10);
    expect(contrastRatio("#123456", "#123456")).toBe(1);
    expect(parseHexColor("#fff")).toBeNull();
    expect(parseHexColor("red")).toBeNull();
    expect(contrastRatio("#nope00", "#ffffff")).toBeNull();
  });
  it("keeps threshold comparisons unrounded", () => {
    expect(meetsContrastThreshold("#767676", "#ffffff")).toBe(true);
    expect(meetsContrastThreshold("#777777", "#ffffff")).toBe(false);
    expect(meetsContrastThreshold("#959595", "#ffffff", "large")).toBe(false);
    expect(meetsContrastThreshold("#949494", "#ffffff", "large")).toBe(true);
    expect(meetsContrastThreshold("#000000", "#ffffff", "large")).toBe(true);
  });
});
