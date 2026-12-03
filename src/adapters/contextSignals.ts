import type { BanditContext, Device, Network, Region, TimeBucket, VisitorType } from "../engine";

export interface RegionMetadata { code: Region; label: string; currency: string }
export const REGION_METADATA: Readonly<Record<Region, RegionMetadata>> = {
  RU: { code: "RU", label: "Russia", currency: "RUB" }, IN: { code: "IN", label: "India", currency: "INR" }, US: { code: "US", label: "United States", currency: "USD" }, DE: { code: "DE", label: "Germany", currency: "EUR" }, JP: { code: "JP", label: "Japan", currency: "JPY" },
};
export const COMPARISON_PERSONAS: Readonly<Record<"userA" | "userB" | "userC", BanditContext>> = {
  userA: { region: "RU", device: "desktop", timeBucket: "night", visitorType: "new", network: "fast", reducedMotionPref: false }, userB: { region: "IN", device: "mobile", timeBucket: "day", visitorType: "new", network: "slow", reducedMotionPref: false }, userC: { region: "IN", device: "desktop", timeBucket: "day", visitorType: "returning", network: "fast", reducedMotionPref: false },
};
export const PERSONA_PRESETS = COMPARISON_PERSONAS;
function regionFromLanguage(language: string | undefined): Region { const value = (language ?? "").toLowerCase(); if (value.startsWith("ru")) return "RU"; if (value.startsWith("hi") || value.startsWith("en-in")) return "IN"; if (value.startsWith("de")) return "DE"; if (value.startsWith("ja")) return "JP"; return "US"; }
function readNetwork(): Network { try { const connection = (globalThis.navigator as Navigator & { connection?: { effectiveType?: string } } | undefined)?.connection; return connection?.effectiveType && ["slow-2g", "2g", "3g"].includes(connection.effectiveType) ? "slow" : "fast"; } catch { return "fast"; } }
function readReducedMotion(): boolean { try { return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false; } catch { return false; } }
function readVisitorType(storage: Storage | undefined): VisitorType { if (!storage) return "new"; try { const seen = storage.getItem("dyno-dan-visitor-seen"); storage.setItem("dyno-dan-visitor-seen", "1"); return seen === "1" ? "returning" : "new"; } catch { return "new"; } }
export function detectBrowserContext(): BanditContext { const width = typeof globalThis.innerWidth === "number" ? globalThis.innerWidth : 1024; const hour = new Date().getHours(); let storage: Storage | undefined; try { storage = globalThis.sessionStorage; } catch { storage = undefined; } return { region: regionFromLanguage(globalThis.navigator?.language), device: width < 768 ? "mobile" : "desktop", timeBucket: hour >= 7 && hour < 19 ? "day" : "night", visitorType: readVisitorType(storage), network: readNetwork(), reducedMotionPref: readReducedMotion() }; }
export type { Device, Network, Region, TimeBucket, VisitorType };
