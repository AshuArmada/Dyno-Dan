export type RegionId = "tokyo" | "mumbai" | "london" | "new-york" | "berlin";
export type EventType =
  | "normal-ops"
  | "flash-drop"
  | "severe-weather-alert"
  | "traffic-surge"
  | "regional-holiday";
export type TemperatureUnit = "celsius" | "fahrenheit";
export type SignalSource = "live" | "offline-fallback" | "simulated";

export interface RegionPreset {
  id: RegionId;
  name: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  locale: string;
  currency: "JPY" | "INR" | "GBP" | "USD" | "EUR";
  temperatureUnit: TemperatureUnit;
}

export const REGION_PRESETS: Readonly<Record<RegionId, RegionPreset>> = {
  tokyo: { id: "tokyo", name: "Tokyo", latitude: 35.6762, longitude: 139.6503, timeZone: "Asia/Tokyo", locale: "ja-JP", currency: "JPY", temperatureUnit: "celsius" },
  mumbai: { id: "mumbai", name: "Mumbai", latitude: 19.076, longitude: 72.8777, timeZone: "Asia/Kolkata", locale: "en-IN", currency: "INR", temperatureUnit: "celsius" },
  london: { id: "london", name: "London", latitude: 51.5072, longitude: -0.1276, timeZone: "Europe/London", locale: "en-GB", currency: "GBP", temperatureUnit: "celsius" },
  "new-york": { id: "new-york", name: "New York", latitude: 40.7128, longitude: -74.006, timeZone: "America/New_York", locale: "en-US", currency: "USD", temperatureUnit: "fahrenheit" },
  berlin: { id: "berlin", name: "Berlin", latitude: 52.52, longitude: 13.405, timeZone: "Europe/Berlin", locale: "de-DE", currency: "EUR", temperatureUnit: "celsius" },
};

export interface WeatherSignal {
  observedAt: string;
  temperatureC: number;
  apparentTemperatureC: number;
  relativeHumidityPercent: number;
  precipitationMm: number;
  precipitationProbabilityPercent: number;
  weatherCode: number;
  windSpeedKph: number;
  windGustKph: number;
  isDay: boolean;
}
export interface RegionalSignal { regionId: RegionId; source: SignalSource; fetchedAt: string; localTime: string; weather: WeatherSignal }
export interface EventSignal { type: EventType; activatedAt: string; label?: string }
export interface DriftTickState { enabled: boolean; tickIndex: number; intervalMs: number; startedAt?: string; lastTickAt?: string; seed: number }
export type FaultType = "remove-primary-cta" | "break-contrast" | "invalidate-ast" | "exceed-complexity-budget";
export interface FaultInjection { type: FaultType; requestedAt: string }
export interface BuildSignals { regional: RegionalSignal; event: EventSignal; drift: DriftTickState; fault?: FaultInjection }

/** Advances the deterministic drift state and signal values without mutating input. */
export function advanceDriftSignals(signals: BuildSignals, tickAt: string = signals.regional.fetchedAt): BuildSignals {
  const tickIndex = signals.drift.tickIndex + 1;
  const mixed = Math.abs(Math.sin((signals.drift.seed + tickIndex) * 12.9898) * 43758.5453);
  const fraction = mixed - Math.floor(mixed);
  const temperatureDelta = Math.round((fraction * 2 - 1) * 4 * 10) / 10;
  return {
    ...signals,
    regional: {
      ...signals.regional,
      source: "simulated",
      fetchedAt: tickAt,
      weather: { ...signals.regional.weather, observedAt: tickAt, temperatureC: Math.round((signals.regional.weather.temperatureC + temperatureDelta) * 10) / 10 },
    },
    drift: { ...signals.drift, tickIndex, lastTickAt: tickAt },
  };
}
