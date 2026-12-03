import type { BuildSignals, EventType, RegionId, TemperatureUnit } from "./signals";

export type HexColor = `#${string}`;
export type SectionKind = "status-banner" | "hero" | "countdown" | "event-lineup" | "ticket-inventory" | "primary-cta" | "weather-advisory" | "travel-checklist" | "venue-info" | "regional-highlights" | "promotions" | "support";
export type LayoutSlot = "alert" | "hero" | "primary" | "secondary" | "footer";
export type SectionVisibility = "visible" | "collapsed" | "hidden";
export type MotionPreference = "full" | "reduced";
export interface CallToAction { id: string; labelKey: string; href: string }
export interface SectionContent { headingKey: string; bodyKey?: string; ctas?: CallToAction[]; contentKey?: string }
export interface SectionNode { id: string; kind: SectionKind; slot: LayoutSlot; priority: number; visibility: SectionVisibility; content: SectionContent; complexityWeight: number; motion: MotionPreference }
export interface DesignTokens {
  colorScheme: "light" | "dark"; colorSchemeReason: "day" | "night" | "event" | "weather" | "surge";
  pageBackground: HexColor; surfaceBackground: HexColor; primaryText: HexColor; secondaryText: HexColor;
  primaryActionBackground: HexColor; primaryActionText: HexColor; alertBackground: HexColor; alertText: HexColor;
  fontFamily: string; baseFontSizePx: number; density: "comfortable" | "compact"; motion: MotionPreference;
}
export interface LocalizationData { locale: string; currency: "JPY" | "INR" | "GBP" | "USD" | "EUR"; temperatureUnit: TemperatureUnit; strings: Readonly<Record<string, string>>; timeZone: string }
export interface PageAST { schemaVersion: 1; pageId: "dyno-dan-live"; buildId: string; createdAt: string; regionId: RegionId; eventType: EventType; primaryCtaId: string; sections: SectionNode[]; designTokens: DesignTokens; localization: LocalizationData }
export type AuditOutcome = "promoted" | "rejected" | "rolled-back";
export type RejectionCode = "invalid-ast" | "missing-primary-cta" | "insufficient-contrast" | "complexity-budget-exceeded" | "compiler-error";
export interface RebuildAuditEntry { id: string; timestamp: string; candidateBuildId: string; previousHealthyBuildId?: string; outcome: AuditOutcome; reasonCode?: RejectionCode; reason: string; signalSummary: { regionId: RegionId; eventType: EventType; driftTickIndex: number }; diffSummary: { addedSectionIds: string[]; removedSectionIds: string[]; changedSectionIds: string[]; reorderedSectionIds: string[] } }
export interface BuildSnapshot { buildId: string; buildNumber: number; createdAt: string; page: PageAST; signals: BuildSignals; healthy: boolean }

const commonStrings: Readonly<Record<string, string>> = {
  "hero.heading": "Discover the festival", "hero.body": "A weekend of music, food, and unforgettable moments.",
  "lineup.heading": "Festival lineup", "tickets.heading": "Tickets", "tickets.body": "Choose your pass and join us.",
  "cta.buy": "Get tickets", "cta.flash": "Claim your tickets", "cta.holiday": "Celebrate with us",
  "venue.heading": "Venue information", "region.heading": "Local highlights", "promotions.heading": "Festival offers",
  "support.heading": "Need help?", "countdown.heading": "Limited-time drop", "status.heading": "Event update",
  "weather.heading": "Weather advisory", "travel.heading": "Travel checklist", "event.status": "Check the latest event information before you travel.",
};

export const LOCALIZATION_DICTIONARY: Readonly<Record<RegionId, Readonly<Record<string, string>>>> = {
  tokyo: { ...commonStrings, "cta.buy": "ãƒã‚±ãƒƒãƒˆã‚’è³¼å…¥", "hero.heading": "ãƒ•ã‚§ã‚¹ãƒ†ã‚£ãƒãƒ«ã‚’æ¥½ã—ã‚‚ã†", "lineup.heading": "å‡ºæ¼”è€…", "tickets.heading": "ãƒã‚±ãƒƒãƒˆ", "venue.heading": "ä¼šå ´æƒ…å ±", "region.heading": "åœ°åŸŸã®ãŠã™ã™ã‚", "support.heading": "ã‚µãƒãƒ¼ãƒˆ", "weather.heading": "å¤©æ°—ã®ãŠçŸ¥ã‚‰ã›", "travel.heading": "äº¤é€šæ¡ˆå†…" },
  mumbai: { ...commonStrings, "hero.heading": "Discover the festival", "region.heading": "Mumbai highlights" },
  london: { ...commonStrings, "hero.heading": "Discover the festival", "tickets.heading": "Tickets", "region.heading": "London highlights" },
  "new-york": { ...commonStrings, "hero.heading": "Discover the festival", "tickets.heading": "Tickets", "region.heading": "New York highlights" },
  berlin: { ...commonStrings, "hero.heading": "Entdecke das Festival", "lineup.heading": "Festival-Line-up", "tickets.heading": "Tickets", "cta.buy": "Tickets kaufen", "venue.heading": "Veranstaltungsort", "region.heading": "Highlights aus Berlin", "support.heading": "Hilfe benÃ¶tigt?", "weather.heading": "Wetterhinweis", "travel.heading": "Anreise-Checkliste" },
};

export const EVENT_LOCALIZATION_DICTIONARY: Readonly<Record<EventType, Readonly<Record<string, string>>>> = {
  "normal-ops": {}, "flash-drop": { "hero.heading": "A surprise ticket drop is live", "countdown.heading": "Limited-time drop", "cta.buy": "Claim your tickets" },
  "severe-weather-alert": { "status.heading": "Important event update", "weather.heading": "Severe weather advisory", "travel.heading": "Check travel conditions" },
  "traffic-surge": { "tickets.body": "Tickets are in high demand. Secure your pass now." },
  "regional-holiday": { "hero.heading": "Celebrate the festival", "cta.buy": "Celebrate with us" },
};

export const BASE_PAGE_BLUEPRINT: ReadonlyArray<SectionNode> = [
  { id: "status", kind: "status-banner", slot: "alert", priority: 10, visibility: "hidden", content: { headingKey: "status.heading", bodyKey: "event.status" }, complexityWeight: 2, motion: "reduced" },
  { id: "hero", kind: "hero", slot: "hero", priority: 10, visibility: "visible", content: { headingKey: "hero.heading", bodyKey: "hero.body", contentKey: "festival-hero" }, complexityWeight: 3, motion: "full" },
  { id: "countdown", kind: "countdown", slot: "primary", priority: 10, visibility: "hidden", content: { headingKey: "countdown.heading" }, complexityWeight: 2, motion: "full" },
  { id: "lineup", kind: "event-lineup", slot: "primary", priority: 20, visibility: "visible", content: { headingKey: "lineup.heading" }, complexityWeight: 4, motion: "full" },
  { id: "tickets", kind: "ticket-inventory", slot: "primary", priority: 40, visibility: "visible", content: { headingKey: "tickets.heading", bodyKey: "tickets.body", ctas: [{ id: "buy-tickets", labelKey: "cta.buy", href: "/tickets" }] }, complexityWeight: 4, motion: "full" },
  { id: "primary-cta", kind: "primary-cta", slot: "primary", priority: 50, visibility: "visible", content: { headingKey: "tickets.heading", ctas: [{ id: "primary-buy", labelKey: "cta.buy", href: "/tickets" }] }, complexityWeight: 1, motion: "full" },
  { id: "weather", kind: "weather-advisory", slot: "secondary", priority: 10, visibility: "hidden", content: { headingKey: "weather.heading" }, complexityWeight: 2, motion: "reduced" },
  { id: "travel", kind: "travel-checklist", slot: "secondary", priority: 20, visibility: "hidden", content: { headingKey: "travel.heading" }, complexityWeight: 3, motion: "reduced" },
  { id: "venue", kind: "venue-info", slot: "secondary", priority: 30, visibility: "visible", content: { headingKey: "venue.heading" }, complexityWeight: 2, motion: "full" },
  { id: "regional", kind: "regional-highlights", slot: "secondary", priority: 40, visibility: "visible", content: { headingKey: "region.heading" }, complexityWeight: 3, motion: "full" },
  { id: "promotions", kind: "promotions", slot: "secondary", priority: 50, visibility: "visible", content: { headingKey: "promotions.heading" }, complexityWeight: 2, motion: "full" },
  { id: "support", kind: "support", slot: "footer", priority: 10, visibility: "visible", content: { headingKey: "support.heading" }, complexityWeight: 1, motion: "reduced" },
];
