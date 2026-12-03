import type { RegionId, RegionalSignal, WeatherSignal } from "../engine";
import { buildFallbackRegionalSignal, formatRegionalTime } from "./fallbackSignals";
import { getRegionPreset } from "./regionPresets";

export interface OpenMeteoOptions { timeoutMs?: number; fetcher?: typeof fetch; clock?: () => Date }

function validNumber(value: unknown): value is number { return typeof value === "number" && Number.isFinite(value); }
function parseCurrent(data: unknown, observedAt: string): WeatherSignal | null {
  if (!data || typeof data !== "object" || !("current" in data)) return null;
  const current = (data as { current?: Record<string, unknown> }).current;
  if (!current) return null;
  const fields: Array<[string, unknown]> = [["temperature_2m", current.temperature_2m], ["apparent_temperature", current.apparent_temperature], ["relative_humidity_2m", current.relative_humidity_2m], ["precipitation", current.precipitation], ["precipitation_probability", current.precipitation_probability], ["weather_code", current.weather_code], ["wind_speed_10m", current.wind_speed_10m], ["wind_gusts_10m", current.wind_gusts_10m], ["is_day", current.is_day]];
  if (!fields.every(([, value]) => validNumber(value))) return null;
  return { observedAt, temperatureC: current.temperature_2m as number, apparentTemperatureC: current.apparent_temperature as number, relativeHumidityPercent: current.relative_humidity_2m as number, precipitationMm: current.precipitation as number, precipitationProbabilityPercent: current.precipitation_probability as number, weatherCode: current.weather_code as number, windSpeedKph: current.wind_speed_10m as number, windGustKph: current.wind_gusts_10m as number, isDay: current.is_day === 1 };
}

export async function fetchRegionalSignal(regionId: RegionId, options: OpenMeteoOptions = {}): Promise<RegionalSignal> {
  const clock = options.clock ?? (() => new Date());
  const fallback = () => buildFallbackRegionalSignal(regionId, clock);
  const preset = getRegionPreset(regionId);
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => controller.abort(), options.timeoutMs ?? 6500);
  try {
    const url = new URL("https://api.open-meteo.com/v1/forecast");
    url.search = new URLSearchParams({ latitude: String(preset.latitude), longitude: String(preset.longitude), current: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,is_day", timezone: preset.timeZone }).toString();
    const response = await (options.fetcher ?? fetch)(url, { signal: controller.signal });
    if (!response.ok) return fallback();
    const payload: unknown = await response.json();
    const now = clock();
    const weather = parseCurrent(payload, now.toISOString());
    if (!weather) return fallback();
    return { regionId, source: "live", fetchedAt: now.toISOString(), localTime: formatRegionalTime(regionId, now), weather };
  } catch { return fallback(); }
  finally { globalThis.clearTimeout(timeout); }
}

export const fetchOpenMeteoSignal = fetchRegionalSignal;
