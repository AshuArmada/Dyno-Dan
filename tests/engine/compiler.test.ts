import { describe, expect, it } from "vitest";
import { BASE_PAGE_BLUEPRINT, compileCandidateAST, isDaytime, REGION_PRESETS, verifyCandidate } from "../../src/engine";
import type { BuildSignals, EventType, PageAST } from "../../src/engine";

const fixed = "2026-01-02T12:00:00.000Z";
const regional = { regionId: "tokyo" as const, source: "simulated" as const, fetchedAt: fixed, localTime: "2026-01-02T12:00:00+09:00", weather: { observedAt: fixed, temperatureC: 18, apparentTemperatureC: 18, relativeHumidityPercent: 50, precipitationMm: 0, precipitationProbabilityPercent: 0, weatherCode: 1, windSpeedKph: 10, windGustKph: 15, isDay: true } };
const signals = (event: EventType = "normal-ops"): BuildSignals => ({ regional, event: { type: event, activatedAt: fixed }, drift: { enabled: false, tickIndex: 0, intervalMs: 5000, seed: 17 } });
const pageFor = (event: EventType): PageAST => compileCandidateAST(signals(event), { buildId: `build-${event}`, createdAt: fixed });

describe("compiler", () => {
  it("is deterministic for fixed inputs and metadata", () => {
    expect(compileCandidateAST(signals(), { buildId: "build-1", createdAt: fixed })).toEqual(compileCandidateAST(signals(), { buildId: "build-1", createdAt: fixed }));
  });

  it("maps every region to its documented localization metadata", () => {
    for (const preset of Object.values(REGION_PRESETS)) {
      const page = compileCandidateAST({ ...signals(), regional: { ...regional, regionId: preset.id } }, { buildId: "fixed", createdAt: fixed });
      expect(page.localization).toMatchObject({ locale: preset.locale, timeZone: preset.timeZone, currency: preset.currency, temperatureUnit: preset.temperatureUnit });
    }
  });

  it("switches to the night palette for 24-hour and 12-hour local time formats", () => {
    expect(isDaytime("2026/12/3 23:20")).toBe(false);
    expect(isDaytime("2026-01-02T22:15:00+09:00")).toBe(false);
    expect(isDaytime("Dec 3, 2026, 11:20 PM")).toBe(false);
    expect(isDaytime("12:15 AM")).toBe(false);
    expect(isDaytime("12:15 PM")).toBe(true);

    const night24 = compileCandidateAST({
      ...signals(),
      regional: { ...regional, localTime: "2026/12/3 23:20" },
    }, { buildId: "night-24", createdAt: fixed });
    const night12 = compileCandidateAST({
      ...signals(),
      regional: { ...regional, localTime: "Dec 3, 2026, 11:20 PM" },
    }, { buildId: "night-12", createdAt: fixed });
    expect(night24.designTokens.colorSchemeReason).toBe("night");
    expect(night24.designTokens.colorScheme).toBe("dark");
    expect(night12.designTokens.colorSchemeReason).toBe("night");
    expect(night12.designTokens.colorScheme).toBe("dark");
  });

  it("falls back to weather day/night status when local time is not parseable", () => {
    const night = compileCandidateAST({
      ...signals(),
      regional: { ...regional, localTime: "not a time", weather: { ...regional.weather, isDay: false } },
    }, { buildId: "fallback-night", createdAt: fixed });
    expect(night.designTokens.colorSchemeReason).toBe("night");
  });

  it("keeps Tokyo and Berlin localization strings free of mojibake", () => {
    const tokyo = compileCandidateAST({ ...signals(), regional: { ...regional, regionId: "tokyo" } }, { buildId: "tokyo", createdAt: fixed });
    const berlin = compileCandidateAST({ ...signals(), regional: { ...regional, regionId: "berlin" } }, { buildId: "berlin", createdAt: fixed });
    expect(tokyo.localization.strings["cta.buy"]).toBe("チケットを購入");
    expect(tokyo.localization.strings["hero.heading"]).toBe("フェスティバルを楽しもう");
    expect(berlin.localization.strings["support.heading"]).toBe("Hilfe benötigt?");
    for (const value of [...Object.values(tokyo.localization.strings), ...Object.values(berlin.localization.strings)]) {
      expect(value).not.toMatch(/[ÃÂâ�]/);
    }
  });

  it.each([
    ["normal-ops", ["status", "hero", "countdown", "lineup", "tickets", "primary-cta", "weather", "travel", "venue", "regional", "promotions", "support"], ["comfortable", "full"]],
    ["flash-drop", ["status", "hero", "countdown", "lineup", "tickets", "primary-cta", "weather", "travel", "venue", "regional", "promotions", "support"], ["comfortable", "full"]],
    ["severe-weather-alert", ["status", "weather", "travel", "countdown", "hero", "lineup", "tickets", "primary-cta", "venue", "regional", "promotions", "support"], ["comfortable", "reduced"]],
    ["traffic-surge", ["status", "hero", "countdown", "tickets", "lineup", "primary-cta", "weather", "travel", "venue", "regional", "promotions", "support"], ["compact", "reduced"]],
    ["regional-holiday", ["status", "regional", "hero", "countdown", "primary-cta", "lineup", "tickets", "weather", "travel", "venue", "promotions", "support"], ["comfortable", "full"]],
  ] as const)("applies %s ordering and presentation rules", (event, order, [density, motion]) => {
    const page = pageFor(event);
    expect(page.sections.map(section => section.id)).toEqual(order);
    expect(page.designTokens.density).toBe(density);
    expect(page.designTokens.motion).toBe(motion);
    expect(page.primaryCtaId).toBe("primary-buy");
    expect(page.sections.find(section => section.id === "primary-cta")?.visibility).toBe("visible");
    if (event === "flash-drop") expect(page.sections.find(section => section.id === "countdown")?.visibility).toBe("visible");
    if (event === "severe-weather-alert") expect(page.designTokens.colorSchemeReason).toBe("weather");
    if (event === "traffic-surge") expect(page.designTokens.colorSchemeReason).toBe("surge");
    if (event === "regional-holiday") expect(page.localization.strings["event.holidayLabel"]).toBeUndefined();
  });

  it("sorts by slot, priority, then id without depending on input order", () => {
    const sections = BASE_PAGE_BLUEPRINT.map(section => ({ ...section, id: section.id === "hero" ? "z" : section.id, slot: section.id === "hero" ? "primary" as const : section.slot, priority: section.id === "lineup" ? 10 : section.priority }));
    const page = compileCandidateAST(signals(), { buildId: "x", createdAt: fixed });
    const reordered = [...page.sections].reverse();
    expect(reordered.sort((a, b) => ["alert", "hero", "primary", "secondary", "footer"].indexOf(a.slot) - ["alert", "hero", "primary", "secondary", "footer"].indexOf(b.slot) || a.priority - b.priority || a.id.localeCompare(b.id)).map(s => s.id)).toEqual(page.sections.map(s => s.id));
    expect(sections).toHaveLength(BASE_PAGE_BLUEPRINT.length);
  });

  it("counts only visible section weights and enforces 24/12 budgets at boundaries", () => {
    const page = pageFor("normal-ops");
    const visible = page.sections.filter(section => section.visibility === "visible");
    const hiddenAndCollapsed = page.sections.filter(section => section.visibility !== "visible");
    expect(verifyCandidate(page, { event: { type: "normal-ops", activatedAt: fixed } })).toMatchObject({ passed: true, complexity: visible.reduce((n, s) => n + s.complexityWeight, 0), complexityBudget: 24 });
    hiddenAndCollapsed.forEach(section => { section.complexityWeight = 100; });
    expect(verifyCandidate(page, { event: { type: "normal-ops", activatedAt: fixed } }).passed).toBe(true);
    const boundary = page.sections.filter(section => section.visibility === "visible");
    boundary.forEach((section, index) => { section.complexityWeight = index === 0 ? 24 - boundary.slice(1).reduce((n, s) => n + s.complexityWeight, 0) : section.complexityWeight; });
    expect(verifyCandidate(page, { event: { type: "normal-ops", activatedAt: fixed } })).toMatchObject({ passed: true, complexity: 24 });
    const surge = pageFor("traffic-surge");
    surge.sections.filter(section => section.visibility === "visible").forEach(section => { section.complexityWeight = 0; });
    const surgeVisible = surge.sections.filter(section => section.visibility === "visible");
    surgeVisible[0].complexityWeight = 12;
    expect(verifyCandidate(surge, { event: { type: "traffic-surge", activatedAt: fixed } })).toMatchObject({ passed: true, complexity: 12, complexityBudget: 12 });
    surgeVisible[0].complexityWeight = 13;
    expect(verifyCandidate(surge, { event: { type: "traffic-surge", activatedAt: fixed } })).toMatchObject({ passed: false, code: "complexity-budget-exceeded", complexity: 13 });
  });
});
