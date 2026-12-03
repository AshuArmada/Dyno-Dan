import type { RegionId, RegionalSignal, WeatherSignal } from "../engine";
import { getRegionPreset } from "./regionPresets";

type Clock = () => Date;

const FALLBACK_WEATHER: Readonly<Record<RegionId, Omit<WeatherSignal, "observedAt">>> = {
  tokyo: { temperatureC: 18, apparentTemperatureC: 18.7, relativeHumidityPercent: 62, precipitationMm: 0, precipitationProbabilityPercent: 18, weatherCode: 2, windSpeedKph: 11, windGustKph: 19, isDay: true },
  mumbai: { temperatureC: 29, apparentTemperatureC: 31.4, relativeHumidityPercent: 71, precipitationMm: 0.2, precipitationProbabilityPercent: 32, weatherCode: 3, windSpeedKph: 14, windGustKph: 24, isDay: true },
  london: { temperatureC: 12, apparentTemperatureC: 10.8, relativeHumidityPercent: 76, precipitationMm: 0.5, precipitationProbabilityPercent: 48, weatherCode: 61, windSpeedKph: 16, windGustKph: 27, isDay: true },
  "new-york": { temperatureC: 16, apparentTemperatureC: 15.2, relativeHumidityPercent: 58, precipitationMm: 0, precipitationProbabilityPercent: 12, weatherCode: 1, windSpeedKph: 13, windGustKph: 22, isDay: true },
  berlin: { temperatureC: 14, apparentTemperatureC: 13.1, relativeHumidityPercent: 68, precipitationMm: 0, precipitationProbabilityPercent: 22, weatherCode: 2, windSpeedKph: 9, windGustKph: 17, isDay: true },
};

export function buildFallbackWeather(regionId: RegionId, now: Date = new Date()): WeatherSignal {
  return { observedAt: now.toISOString(), ...FALLBACK_WEATHER[regionId] };
}

export function formatRegionalTime(regionId: RegionId, date: Date): string {
  const preset = getRegionPreset(regionId);
  return new Intl.DateTimeFormat(preset.locale, { timeZone: preset.timeZone, dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function buildFallbackRegionalSignal(regionId: RegionId, clock: Clock = () => new Date()): RegionalSignal {
  const now = clock();
  return { regionId, source: "offline-fallback", fetchedAt: now.toISOString(), localTime: formatRegionalTime(regionId, now), weather: buildFallbackWeather(regionId, now) };
}
