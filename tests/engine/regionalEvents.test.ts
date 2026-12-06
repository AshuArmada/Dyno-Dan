import { describe, expect, it } from "vitest";
import { contrastRatio, REGIONAL_EVENTS, resolveRegionalEvent } from "../../src/engine";

describe("illustrative regional event presets", () => {
  it("marks presets illustrative and keeps their palette contrast accessible", () => {
    expect(REGIONAL_EVENTS.length).toBe(60);
    for (const event of REGIONAL_EVENTS) {
      expect(event.illustrative).toBe(true);
      expect(contrastRatio(event.theme.foreground, event.theme.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(event.theme.ctaForeground, event.theme.ctaBackground)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(event.theme.accent, event.theme.background)).toBeGreaterThanOrEqual(3);
    }
  });
  it("uses distinct regional seasonal palettes", () => {
    const theme = (region: "IN" | "RU" | "JP" | "US" | "DE", month = 4) => REGIONAL_EVENTS.find(event => event.region === region && event.month === month)?.theme;
    expect(theme("IN")).not.toEqual(theme("RU")); expect(theme("IN")).not.toEqual(theme("US"));
    expect(theme("RU")).toEqual(theme("JP")); expect(theme("US")).toEqual(theme("DE"));
    expect(theme("IN", 3)).not.toEqual(theme("IN", 4));
  });
  it("uses the requested timezone to resolve a regional month", () => {
    const instant = new Date("2026-01-01T00:30:00Z");
    expect(resolveRegionalEvent("US", instant, "America/Los_Angeles")?.month).toBe(12);
    expect(resolveRegionalEvent("IN", instant, "Asia/Kolkata")?.month).toBe(1);
    expect(resolveRegionalEvent("JP", instant, "invalid/zone")).toBeUndefined();
  });
});
