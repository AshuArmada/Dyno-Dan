import { describe, expect, it, vi } from "vitest";
import { fetchRegionalSignal } from "../../src/adapters";

const now = new Date("2026-01-02T12:00:00.000Z");
const payload = { current: { temperature_2m: 20, apparent_temperature: 19, relative_humidity_2m: 60, precipitation: 0.1, precipitation_probability: 20, weather_code: 2, wind_speed_10m: 11, wind_gusts_10m: 17, is_day: 1 } };
const options = { clock: () => now, timeoutMs: 100 };

describe("Open-Meteo adapter", () => {
  it("sends preset coordinates and required query parameters and parses live data", async () => {
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => payload });
    const result = await fetchRegionalSignal("new-york", { ...options, fetcher });
    const [url, init] = fetcher.mock.calls[0] as [URL, RequestInit];
    expect(Object.fromEntries(url.searchParams.entries())).toMatchObject({ latitude: "40.7128", longitude: "-74.006", timezone: "America/New_York" });
    expect(url.searchParams.get("current")).toContain("temperature_2m");
    expect(url.searchParams.get("current")).toContain("is_day");
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(result).toMatchObject({ regionId: "new-york", source: "live", fetchedAt: now.toISOString(), weather: { temperatureC: 20, weatherCode: 2, isDay: true } });
  });
  it.each([
    ["network", () => Promise.reject(new Error("offline"))],
    ["abort", () => Promise.reject(new DOMException("aborted", "AbortError"))],
    ["malformed", () => Promise.resolve({ ok: true, json: async () => ({ nope: true }) })],
    ["missing field", () => Promise.resolve({ ok: true, json: async () => ({ current: { ...payload.current, wind_speed_10m: undefined } }) })],
    ["http", () => Promise.resolve({ ok: false, json: async () => payload })],
  ] as const)("uses deterministic fallback on %s", async (_name, implementation) => {
    const result = await fetchRegionalSignal("berlin", { ...options, fetcher: implementation as typeof fetch });
    expect(result.source).toBe("offline-fallback");
    expect(result).toEqual(await fetchRegionalSignal("berlin", { ...options, fetcher: vi.fn().mockRejectedValue(new Error("offline")) }));
  });
});
