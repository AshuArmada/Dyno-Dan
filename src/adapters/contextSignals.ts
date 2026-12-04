import type { BanditContext, Device, Network, Region, TimeBucket, VisitorType } from "../engine";

export interface RegionMetadata { code: Region; label: string; currency: string }
export const REGION_METADATA: Readonly<Record<Region, RegionMetadata>> = {
  RU: { code: "RU", label: "Russia", currency: "RUB" }, IN: { code: "IN", label: "India", currency: "INR" }, US: { code: "US", label: "United States", currency: "USD" }, DE: { code: "DE", label: "Germany", currency: "EUR" }, JP: { code: "JP", label: "Japan", currency: "JPY" },
};
export const COMPARISON_PERSONAS: Readonly<Record<"userA" | "userB" | "userC", BanditContext>> = {
  userA: { region: "RU", device: "desktop", timeBucket: "night", visitorType: "new", network: "fast", reducedMotionPref: false }, userB: { region: "IN", device: "mobile", timeBucket: "day", visitorType: "new", network: "slow", reducedMotionPref: false }, userC: { region: "IN", device: "desktop", timeBucket: "day", visitorType: "returning", network: "fast", reducedMotionPref: false },
};
export const PERSONA_PRESETS = COMPARISON_PERSONAS;
export interface VisitorOrigin { region: Region; countryCode: string; city?: string; timeZone: string; locale: string; source: "geo-ip" | "browser-intl" | "manual"; detectedAt: number }
function regionFromSignals(timeZone: string, language: string | undefined): Region { const zone = timeZone.toLowerCase(); const value = (language ?? "").toLowerCase(); if (zone.includes("kolkata") || zone.includes("calcutta") || value.startsWith("hi") || value.startsWith("en-in")) return "IN"; if (zone.includes("moscow") || value.startsWith("ru")) return "RU"; if (zone.includes("berlin") || value.startsWith("de")) return "DE"; if (zone.includes("tokyo") || value.startsWith("ja")) return "JP"; return "US"; }
function regionFromLanguage(language: string | undefined): Region { return regionFromSignals("", language); }
function localeCountry(locale: string): string { const parts = locale.replace(/_/g, "-").split("-").slice(1); return parts.find(part => /^[A-Za-z]{2}$/.test(part) || /^\d{3}$/.test(part))?.toUpperCase() ?? ""; }
function browserOrigin(now: number): VisitorOrigin { let timeZone = "UTC"; let locale = "en-US"; try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || timeZone; } catch { /* safe fallback */ } try { locale = globalThis.navigator?.language || locale; } catch { /* safe fallback */ } const region = regionFromSignals(timeZone, locale); const countryCode = localeCountry(locale) || region; return { region, countryCode, timeZone, locale, source: "browser-intl", detectedAt: now }; }
function readNetwork(): Network { try { const connection = (globalThis.navigator as Navigator & { connection?: { effectiveType?: string } } | undefined)?.connection; return connection?.effectiveType && ["slow-2g", "2g", "3g"].includes(connection.effectiveType) ? "slow" : "fast"; } catch { return "fast"; } }
function readReducedMotion(): boolean { try { return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false; } catch { return false; } }
export function readVisitorType(): VisitorType {
  try { const type = globalThis.sessionStorage?.getItem("dyno-dan-session-visitor-type"); if (type === "new" || type === "returning") return type; } catch { /* storage is optional */ }
  try { return globalThis.localStorage?.getItem("dyno-dan-visitor-seen") === "1" ? "returning" : "new"; } catch { return "new"; }
}
export function recordVisitorSessionStart(): VisitorType {
  const current = readVisitorType();
  try { const storage = globalThis.sessionStorage; if (storage?.getItem("dyno-dan-session-visitor-type") === "new" || storage?.getItem("dyno-dan-session-visitor-type") === "returning") return readVisitorType(); } catch { /* storage is optional */ }
  try { globalThis.sessionStorage?.setItem("dyno-dan-session-visitor-type", current); } catch { /* storage is optional */ }
  try { globalThis.localStorage?.setItem("dyno-dan-visitor-seen", "1"); } catch { /* storage is optional */ }
  return current;
}
export function detectBrowserContext(): BanditContext { const width = typeof globalThis.innerWidth === "number" ? globalThis.innerWidth : 1024; const hour = new Date().getHours(); return { region: regionFromLanguage(globalThis.navigator?.language), device: width < 768 ? "mobile" : "desktop", timeBucket: hour >= 6 && hour < 18 ? "day" : "night", visitorType: readVisitorType(), network: readNetwork(), reducedMotionPref: readReducedMotion() }; }
export async function detectVisitorOrigin(options: { fetcher?: typeof fetch; timeoutMs?: number; now?: () => number; allowGeoIp?: boolean } = {}): Promise<{ origin: VisitorOrigin; context: BanditContext }> {
  const now = options.now ?? Date.now; const detectedAt = now(); const fallback = browserOrigin(detectedAt); const width = typeof globalThis.innerWidth === "number" ? globalThis.innerWidth : 1024; const visitorType = recordVisitorSessionStart();
  const browserContext = (): BanditContext => ({ region: fallback.region, device: width < 768 ? "mobile" : "desktop", timeBucket: new Date(detectedAt).getHours() >= 6 && new Date(detectedAt).getHours() < 18 ? "day" : "night", visitorType, network: readNetwork(), reducedMotionPref: readReducedMotion() });
  if (options.allowGeoIp !== true) return { origin: fallback, context: browserContext() };
  const fetcher = options.fetcher ?? (typeof globalThis.fetch === "function" ? globalThis.fetch.bind(globalThis) : undefined); const timeoutMs = options.timeoutMs ?? 1800;
  if (!fetcher) return { origin: fallback, context: browserContext() };
  const controller = typeof AbortController !== "undefined" ? new AbortController() : undefined; const timer = controller ? globalThis.setTimeout(() => controller.abort(), timeoutMs) : undefined;
  try { const response = await fetcher("https://ipwho.is/", controller ? { signal: controller.signal } : undefined); if (!response.ok) throw new Error("geo-ip request failed"); const data: unknown = await response.json(); if (!data || typeof data !== "object") throw new Error("invalid geo-ip response"); const value = data as { success?: boolean; country_code?: unknown; city?: unknown; timezone?: { id?: unknown } }; const countryCode = typeof value.country_code === "string" ? value.country_code.toUpperCase() : ""; if (value.success === false || !/^[A-Z]{2}$/.test(countryCode)) throw new Error("invalid geo-ip country"); const zone = typeof value.timezone?.id === "string" && value.timezone.id ? value.timezone.id : fallback.timeZone; const region = ["RU", "IN", "US", "DE", "JP"].includes(countryCode) ? countryCode as Region : regionFromSignals(zone, fallback.locale); const origin: VisitorOrigin = { region, countryCode, ...(typeof value.city === "string" && value.city ? { city: value.city } : {}), timeZone: zone, locale: fallback.locale, source: "geo-ip", detectedAt }; const hour = new Date(detectedAt).toLocaleString("en-US", { timeZone: zone, hour: "numeric", hour12: false }); const numericHour = Number.parseInt(hour, 10); return { origin, context: { ...browserContext(), region, timeBucket: numericHour >= 6 && numericHour < 18 ? "day" : "night" } }; } catch { return { origin: fallback, context: browserContext() }; } finally { if (timer !== undefined) globalThis.clearTimeout(timer); }
}
export type { Device, Network, Region, TimeBucket, VisitorType };
