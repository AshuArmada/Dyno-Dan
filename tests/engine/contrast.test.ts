import { describe, expect, it } from "vitest";
import { contrastRatio, linearizeSrgbChannel, meetsContrastThreshold, parseHexColor } from "../../src/engine";

describe("WCAG 2.1 contrast math", () => {
  it("uses the exact 0.04045 linearization boundary", () => {
    expect(linearizeSrgbChannel(0.04045 * 255)).toBeCloseTo(0.04045 / 12.92, 10);
    expect(linearizeSrgbChannel(0.04045 * 255 + 0.001)).toBeCloseTo(((0.04045 + 0.001 / 255 + 0.055) / 1.055) ** 2.4, 10);
  });
  it("handles 21:1, 1:1, invalid colors, and unrounded thresholds", () => {
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 10);
    expect(contrastRatio("#123456", "#123456")).toBe(1);
    expect(parseHexColor("#12")) .toBeNull();
    expect(contrastRatio("#nope00", "#fff")).toBeNull();
    expect(meetsContrastThreshold("#767676", "#fff")).toBe(true);
    expect(meetsContrastThreshold("#777777", "#fff")).toBe(false);
    expect(meetsContrastThreshold("#949494", "#fff", "large")).toBe(true);
    expect(meetsContrastThreshold("#959595", "#fff", "large")).toBe(false);
  });
});
