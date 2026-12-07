import { describe, expect, it } from "vitest";
import { contrastRatio, REGIONAL_EVENTS, resolveRegionalEvent, type FestivalMotif } from "../../src/engine";

describe("illustrative regional event presets", () => {
  it("marks presets illustrative and keeps their palette contrast accessible", () => {
    expect(REGIONAL_EVENTS.length).toBe(60);
    for (const event of REGIONAL_EVENTS) {
      expect(event.illustrative).toBe(true);
      expect(event.festivalTag.length).toBeGreaterThan(0); expect(event.callout.length).toBeGreaterThan(0);
      const motifs: FestivalMotif[] = ["diya", "sakura", "frost", "lantern", "market", "sun"]; expect(motifs).toContain(event.motif);
      expect(contrastRatio(event.theme.foreground, event.theme.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(event.theme.ctaForeground, event.theme.ctaBackground)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(event.theme.accent, event.theme.background)).toBeGreaterThanOrEqual(3);
    }
  });
  it("uses distinct regional seasonal palettes", () => {
    const theme = (region: "IN" | "RU" | "JP" | "US" | "DE", month = 4) => REGIONAL_EVENTS.find(event => event.region === region && event.month === month)?.theme;
    expect(theme("IN")).not.toEqual(theme("RU")); expect(theme("IN")).not.toEqual(theme("US"));
    expect(theme("RU")).not.toEqual(theme("JP")); expect(theme("US")).toEqual(theme("DE"));
    expect(theme("US", 4)).toEqual(theme("DE", 4));
    expect(theme("IN", 3)).not.toEqual(theme("IN", 4));
  });
  it("keeps the requested major festivals distinct and in their calendar months", () => {
    const named = (region: "IN" | "JP" | "DE" | "US", name: string) => REGIONAL_EVENTS.find(event => event.region === region && event.name === name);
    expect(named("IN", "Holi")?.month).toBe(3); expect(named("IN", "Diwali Season")?.month).toBe(10);
    expect(named("JP", "Early Sakura")?.month).toBe(3); expect(named("JP", "Early Sakura")?.motif).toBe("sakura");
    expect(named("JP", "Sakura Season")?.month).toBe(4); expect(named("JP", "Sakura Season")?.motif).toBe("sakura");
    expect(named("JP", "Golden Week")?.month).toBe(5); expect(named("JP", "Obon Summer")?.month).toBe(8);
    expect(named("US", "Spring Blooms")?.month).toBe(4); expect(named("US", "Spring Blooms")?.motif).toBe("sun");
    expect(named("DE", "Oktoberfest Season")?.month).toBe(10);
    expect(named("DE", "Winter Market")?.month).toBe(12); expect(named("US", "Holiday Season")?.month).toBe(12);
  });
  it("uses the requested timezone to resolve a regional month", () => {
    const instant = new Date("2026-01-01T00:30:00Z");
    expect(resolveRegionalEvent("US", instant, "America/Los_Angeles")?.month).toBe(12);
    expect(resolveRegionalEvent("IN", instant, "Asia/Kolkata")?.month).toBe(1);
    expect(resolveRegionalEvent("JP", instant, "invalid/zone")).toBeUndefined();
  });
});
