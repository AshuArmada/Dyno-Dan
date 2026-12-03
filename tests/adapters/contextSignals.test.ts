import { describe, expect, it, vi } from "vitest";
import { detectVisitorOrigin } from "../../src/adapters/contextSignals";

describe("visitor origin detection", () => {
  it("parses geo-ip responses without exposing an IP", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true, country_code: "IN", city: "Bengaluru", timezone: { id: "Asia/Kolkata" } }) });
    const result = await detectVisitorOrigin({ fetcher, now: () => Date.parse("2026-01-01T12:00:00Z") });
    expect(result.origin).toMatchObject({ source: "geo-ip", countryCode: "IN", region: "IN", city: "Bengaluru", timeZone: "Asia/Kolkata" });
    expect(result.context.timeBucket).toBe("day");
  });
  it("falls back to browser Intl signals on request failure", async () => {
    const result = await detectVisitorOrigin({ fetcher: vi.fn().mockRejectedValue(new Error("offline")), now: () => Date.parse("2026-01-01T23:00:00Z") });
    expect(result.origin.source).toBe("browser-intl");
    expect(["RU", "IN", "US", "DE", "JP"]).toContain(result.origin.region);
  });
  it("maps common locale signals", async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, "language");
    Object.defineProperty(navigator, "language", { configurable: true, value: "en-IN" });
    const result = await detectVisitorOrigin({ fetcher: vi.fn().mockRejectedValue(new Error("offline")) });
    expect(result.origin.countryCode).toBe("IN");
    if (original) Object.defineProperty(navigator, "language", original);
  });
});
