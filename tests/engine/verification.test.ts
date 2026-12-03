import { describe, expect, it } from "vitest";
import { compileCandidateAST, computePageDiff, verifyCandidate } from "../../src/engine";
import type { BuildSignals, PageAST } from "../../src/engine";

const at = "2026-01-02T12:00:00.000Z";
const signals: BuildSignals = { regional: { regionId: "tokyo", source: "simulated", fetchedAt: at, localTime: "12:00", weather: { observedAt: at, temperatureC: 18, apparentTemperatureC: 18, relativeHumidityPercent: 50, precipitationMm: 0, precipitationProbabilityPercent: 0, weatherCode: 1, windSpeedKph: 10, windGustKph: 15, isDay: true } }, event: { type: "normal-ops", activatedAt: at }, drift: { enabled: false, tickIndex: 0, intervalMs: 5000, seed: 1 } };
const valid = (): PageAST => compileCandidateAST(signals, { buildId: "build-1", createdAt: at });
const check = (mutate: (page: PageAST) => void) => { const page = valid(); mutate(page); return verifyCandidate(page, signals); };

describe("verification gate", () => {
  it.each([
    [(page: PageAST) => { (page as unknown as { schemaVersion: number }).schemaVersion = 0; }, "invalid-ast"],
    [(page: PageAST) => { page.sections[0].id = page.sections[1].id; }, "invalid-ast"],
    [(page: PageAST) => { page.sections[1].content.ctas = [{ id: "primary-buy", labelKey: "cta.buy", href: "/other" }]; }, "invalid-ast"],
    [(page: PageAST) => { page.localization = { ...page.localization, strings: Object.fromEntries(Object.entries(page.localization.strings).filter(([key]) => key !== "hero.heading")) }; }, "invalid-ast"],
    [(page: PageAST) => { page.sections.find(s => s.id === "tickets")!.content.ctas![0].href = "https://evil.test"; }, "invalid-ast"],
    [(page: PageAST) => { page.sections.find(s => s.id === "primary-cta")!.content.ctas = []; }, "missing-primary-cta"],
    [(page: PageAST) => { page.sections.find(s => s.id === "primary-cta")!.visibility = "hidden"; }, "missing-primary-cta"],
    [(page: PageAST) => { page.designTokens.primaryText = page.designTokens.pageBackground; }, "insufficient-contrast"],
  ] as const)("rejects invalid candidate with %s", (mutate, code) => expect(check(mutate)).toMatchObject({ passed: false, code }));

  it("rejects a surge candidate above its budget", () => {
    const surge = compileCandidateAST({ ...signals, event: { type: "traffic-surge", activatedAt: at } }, { buildId: "surge", createdAt: at });
    surge.sections.find(section => section.visibility === "visible")!.complexityWeight = 100;
    expect(verifyCandidate(surge, { event: { type: "traffic-surge", activatedAt: at } })).toMatchObject({ passed: false, code: "complexity-budget-exceeded" });
  });

  it("reports added, removed, changed, and reordered IDs", () => {
    const previous = valid();
    const next = valid();
    next.sections = [...next.sections].reverse();
    next.sections = next.sections.filter(section => section.id !== "support");
    next.sections.push({ ...previous.sections[0], id: "new-section" });
    next.sections.find(section => section.id === "hero")!.priority++;
    expect(computePageDiff(previous, next)).toMatchObject({ addedSectionIds: ["new-section"], removedSectionIds: ["support"], changedSectionIds: ["hero"], reorderedSectionIds: expect.arrayContaining(["hero"]) });
  });
});
