import { describe, expect, it } from "vitest";
import { contrastRatio, GLOBAL_EVENTS, queryGlobalEvents, REGIONAL_EVENTS, resolveRegionalEvent, type FestivalMotif } from "../../src/engine";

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

describe("global events catalog", () => {
  it("resolves every catalog theme to an accessible palette", () => {
    expect(GLOBAL_EVENTS.length).toBeGreaterThan(0);
    for (const event of GLOBAL_EVENTS) {
      expect(contrastRatio(event.theme.foreground, event.theme.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(event.theme.ctaForeground, event.theme.ctaBackground)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(event.theme.accent, event.theme.background)).toBeGreaterThanOrEqual(3);
    }
  });
  it("filters by country, region, date, category, motif, and search", () => {
    expect(queryGlobalEvents({ countryCode: "IN" }).some(event => event.id === "in-diwali")).toBe(true);
    expect(queryGlobalEvents({ region: "JP" }).some(event => event.id === "jp-sakura")).toBe(true);
    expect(queryGlobalEvents({ region: "JP", date: "2026-04-10" }).some(event => event.id === "jp-sakura")).toBe(true);
    expect(queryGlobalEvents({ region: "US", date: "2026-12-05" }).some(event => event.id === "global-holiday-shopping")).toBe(true);
    expect(queryGlobalEvents({ category: "civic" }).every(event => event.category === "civic")).toBe(true);
    expect(queryGlobalEvents({ motif: "sakura" }).every(event => event.motif === "sakura")).toBe(true);
    expect(queryGlobalEvents({ search: "CHERRY BLOSSOM" }).some(event => event.id === "jp-sakura")).toBe(true);
  });
  it("queries locally without network work", () => {
    const started = performance.now();
    for (let index = 0; index < 100; index += 1) queryGlobalEvents({ countryCode: "IN", date: "2026-10-24" });
    expect(performance.now() - started).toBeLessThan(100);
  });
  it("matches full ISO holiday dates only in their specified year", () => {
    const thanksgiving = queryGlobalEvents({ region: "US", date: "2027-11-25" });
    expect(thanksgiving.some(event => event.id === "holiday-us-2026-11-26-thanksgiving-day")).toBe(false);
    expect(thanksgiving.some(event => event.id === "holiday-us-2027-11-25-thanksgiving-day")).toBe(true);
  });
  it("keeps regional ids and exposes matching festival details", () => {
    expect(resolveRegionalEvent("IN", new Date("2026-10-24T12:00:00Z"), "Asia/Kolkata")?.id).toBe("in-10");
    expect(resolveRegionalEvent("IN", new Date("2026-10-24T12:00:00Z"), "Asia/Kolkata")?.name).toBe("Diwali");
    expect(resolveRegionalEvent("JP", new Date("2026-04-10T12:00:00Z"), "Asia/Tokyo")?.id).toBe("jp-4");
    expect(resolveRegionalEvent("US", new Date("2026-12-05T12:00:00Z"), "America/Los_Angeles")?.id).toBe("us-12");
    expect(resolveRegionalEvent("DE", new Date("2026-10-01T12:00:00Z"), "Europe/Berlin")?.id).toBe("de-10");
    expect(resolveRegionalEvent("RU", new Date("2026-01-02T12:00:00Z"), "Europe/Moscow")?.id).toBe("ru-1");
  });
});
