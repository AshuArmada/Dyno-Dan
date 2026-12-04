import { describe, expect, it, vi } from "vitest";
import { detectVisitorOrigin } from "../../src/adapters/contextSignals";

describe("visitor origin detection", () => {
  it("parses geo-ip responses without exposing an IP", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true, country_code: "IN", city: "Bengaluru", timezone: { id: "Asia/Kolkata" } }) });
    const result = await detectVisitorOrigin({ fetcher, allowGeoIp: true, now: () => Date.parse("2026-01-01T12:00:00Z") });
    expect(result.origin).toMatchObject({ source: "geo-ip", countryCode: "IN", region: "IN", city: "Bengaluru", timeZone: "Asia/Kolkata" });
    expect(fetcher).toHaveBeenCalledWith("https://ipwho.is/", expect.anything());
    expect(result.context.timeBucket).toBe("day");
  });
  it("falls back to browser Intl signals on request failure", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("offline"));
    const result = await detectVisitorOrigin({ fetcher, allowGeoIp: true, now: () => Date.parse("2026-01-01T23:00:00Z") });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result.origin.source).toBe("browser-intl");
    expect(["RU", "IN", "US", "DE", "JP"]).toContain(result.origin.region);
  });
  it("maps common locale signals", async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, "language");
    Object.defineProperty(navigator, "language", { configurable: true, value: "en-IN" });
    const fetcher = vi.fn().mockRejectedValue(new Error("offline"));
    const result = await detectVisitorOrigin({ fetcher });
    expect(result.origin.countryCode).toBe("IN");
    expect(fetcher).not.toHaveBeenCalled();
    if (original) Object.defineProperty(navigator, "language", original);
  });
  it("never fetches geo-ip by default and recognizes returning visitors from localStorage", async () => {
    localStorage.clear(); sessionStorage.clear();
    const fetcher = vi.fn();
    const first = await detectVisitorOrigin({ fetcher });
    expect(first.origin.source).toBe("browser-intl"); expect(first.context.visitorType).toBe("new"); expect(fetcher).not.toHaveBeenCalled();
    sessionStorage.clear();
    const returning = await detectVisitorOrigin({ fetcher, allowGeoIp: false });
    expect(returning.context.visitorType).toBe("returning"); expect(localStorage.getItem("dyno-dan-visitor-seen")).toBe("1"); expect(fetcher).not.toHaveBeenCalled();
  });
});
