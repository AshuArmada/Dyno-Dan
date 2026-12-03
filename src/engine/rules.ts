import type { DesignTokens, LocalizationData, PageAST, SectionNode } from "./ast";
import { BASE_PAGE_BLUEPRINT, CLEAN_LOCALIZATION_OVERRIDES, EVENT_LOCALIZATION_DICTIONARY, LOCALIZATION_DICTIONARY } from "./ast";
import { REGION_PRESETS, type BuildSignals, type EventType, type RegionId } from "./signals";

const slotOrder = ["alert", "hero", "primary", "secondary", "footer"] as const;

export function isDaytime(localTime: string, fallbackIsDay = true): boolean {
  const twelveHourMatch = /(?:^|[\s,])([0-9]{1,2}):([0-9]{2})\s*([AP]M)\b/i.exec(localTime);
  if (twelveHourMatch) {
    const hour = Number(twelveHourMatch[1]);
    if (hour >= 1 && hour <= 12) {
      const hour24 = hour % 12 + (twelveHourMatch[3].toUpperCase() === "PM" ? 12 : 0);
      return hour24 >= 6 && hour24 < 18;
    }
  }

  const twentyFourHourMatch = /(?:T|[\s,])([0-9]{1,2}):([0-9]{2})(?::[0-9]{2}(?:\.[0-9]+)?)?(?:\s|$|[+-][0-9]{2}:?[0-9]{2}|Z)/i.exec(localTime);
  if (twentyFourHourMatch) {
    const hour = Number(twentyFourHourMatch[1]);
    const minute = Number(twentyFourHourMatch[2]);
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) return hour >= 6 && hour < 18;
  }

  return fallbackIsDay;
}

export function celsiusToFahrenheit(celsius: number): number { return (celsius * 9) / 5 + 32; }
export function formatTemperature(celsius: number, unit: LocalizationData["temperatureUnit"]): string {
  const value = unit === "fahrenheit" ? celsiusToFahrenheit(celsius) : celsius;
  return `${Math.round(value)}°${unit === "fahrenheit" ? "F" : "C"}`;
}
export function formatCurrency(amount: number, localization: Pick<LocalizationData, "locale" | "currency">): string {
  return new Intl.NumberFormat(localization.locale, { style: "currency", currency: localization.currency }).format(amount);
}
export function getLocalization(regionId: RegionId, eventType: EventType, timeZone = REGION_PRESETS[regionId].timeZone): LocalizationData {
  return {
    locale: REGION_PRESETS[regionId].locale,
    currency: REGION_PRESETS[regionId].currency,
    temperatureUnit: REGION_PRESETS[regionId].temperatureUnit,
    timeZone,
    strings: { ...LOCALIZATION_DICTIONARY[regionId], ...CLEAN_LOCALIZATION_OVERRIDES[regionId], ...EVENT_LOCALIZATION_DICTIONARY[eventType] },
  };
}

function makeTokens(signals: BuildSignals): DesignTokens {
  const event = signals.event.type;
  if (event === "severe-weather-alert") return {
    colorScheme: "dark", colorSchemeReason: "weather", pageBackground: "#241313", surfaceBackground: "#401C1C", primaryText: "#FFFFFF", secondaryText: "#F0DADA",
    primaryActionBackground: "#FFD166", primaryActionText: "#241313", alertBackground: "#8C2020", alertText: "#FFFFFF", fontFamily: "system-ui, sans-serif", baseFontSizePx: 16, density: "comfortable", motion: "reduced",
  };
  const day = isDaytime(signals.regional.localTime, signals.regional.weather.isDay);
  if (event === "traffic-surge") return {
    colorScheme: "dark", colorSchemeReason: "surge", pageBackground: "#101820", surfaceBackground: "#1B2733", primaryText: "#FFFFFF", secondaryText: "#D0D8E0",
    primaryActionBackground: "#65B7FF", primaryActionText: "#07111A", alertBackground: "#FFD166", alertText: "#241313", fontFamily: "system-ui, sans-serif", baseFontSizePx: 16, density: "compact", motion: "reduced",
  };
  if (event === "flash-drop") return {
    colorScheme: "dark", colorSchemeReason: "event", pageBackground: "#101820", surfaceBackground: "#1B2733", primaryText: "#FFFFFF", secondaryText: "#D0D8E0",
    primaryActionBackground: "#65B7FF", primaryActionText: "#07111A", alertBackground: "#FFD166", alertText: "#241313", fontFamily: "system-ui, sans-serif", baseFontSizePx: 16, density: "comfortable", motion: "full",
  };
  return day ? {
    colorScheme: "light", colorSchemeReason: "day", pageBackground: "#FFFFFF", surfaceBackground: "#F3F5F7", primaryText: "#171717", secondaryText: "#444444",
    primaryActionBackground: "#0057B8", primaryActionText: "#FFFFFF", alertBackground: "#7A1A1A", alertText: "#FFFFFF", fontFamily: "system-ui, sans-serif", baseFontSizePx: 16, density: "comfortable", motion: "full",
  } : {
    colorScheme: "dark", colorSchemeReason: "night", pageBackground: "#101820", surfaceBackground: "#1B2733", primaryText: "#FFFFFF", secondaryText: "#D0D8E0",
    primaryActionBackground: "#65B7FF", primaryActionText: "#07111A", alertBackground: "#FFD166", alertText: "#241313", fontFamily: "system-ui, sans-serif", baseFontSizePx: 16, density: "comfortable", motion: "full",
  };
}

function applyEventRules(sections: SectionNode[], signals: BuildSignals): void {
  const byId = new Map(sections.map(section => [section.id, section]));
  const update = (id: string, values: Partial<SectionNode>): void => {
    const section = byId.get(id);
    if (section) Object.assign(section, values);
  };
  switch (signals.event.type) {
    case "normal-ops": break;
    case "flash-drop":
      update("countdown", { visibility: "visible", slot: "primary", priority: 10 });
      update("tickets", { slot: "primary", priority: 20 });
      update("primary-cta", { slot: "primary", priority: 30 });
      update("regional", { visibility: "collapsed" }); update("promotions", { visibility: "collapsed" });
      break;
    case "severe-weather-alert":
      update("status", { visibility: "visible", slot: "alert", priority: 10 });
      update("weather", { visibility: "visible", slot: "alert", priority: 20 });
      update("travel", { visibility: "visible", slot: "primary", priority: 5 });
      update("hero", { slot: "primary", priority: 10 });
      update("promotions", { visibility: "collapsed" }); update("regional", { visibility: "collapsed" });
      for (const section of sections) section.motion = "reduced";
      break;
    case "traffic-surge":
      update("tickets", { slot: "primary", priority: 10 }); update("primary-cta", { slot: "primary", priority: 20 });
      update("promotions", { visibility: "collapsed" }); update("lineup", { visibility: "collapsed" });
      update("venue", { visibility: "collapsed" }); update("regional", { visibility: "collapsed" });
      for (const section of sections) section.motion = "reduced";
      break;
    case "regional-holiday":
      update("regional", { slot: "hero", priority: 5 }); update("hero", { slot: "hero", priority: 10 });
      update("primary-cta", { slot: "primary", priority: 10 });
      break;
  }
}

export function sortSections(sections: readonly SectionNode[]): SectionNode[] {
  return sections.map(section => ({ ...section, content: { ...section.content, ctas: section.content.ctas?.map(cta => ({ ...cta })) } }))
    .sort((a, b) => slotOrder.indexOf(a.slot) - slotOrder.indexOf(b.slot) || a.priority - b.priority || a.id.localeCompare(b.id));
}

export function buildBasePage(signals: BuildSignals, metadata: { buildId: string; createdAt: string }): PageAST {
  const sections = BASE_PAGE_BLUEPRINT.map(section => ({ ...section, content: { ...section.content, ctas: section.content.ctas?.map(cta => ({ ...cta })) } }));
  applyEventRules(sections, signals);
  const localization = getLocalization(signals.regional.regionId, signals.event.type);
  if (signals.event.type === "regional-holiday" && signals.event.label) {
    localization.strings = { ...localization.strings, "event.holidayLabel": signals.event.label };
  }
  if (signals.event.type === "regional-holiday" && signals.event.label) {
    const hero = sections.find(section => section.id === "hero");
    if (hero) hero.content = { ...hero.content, contentKey: "event.holidayLabel" };
  }
  return {
    schemaVersion: 1, pageId: "dyno-dan-live", buildId: metadata.buildId, createdAt: metadata.createdAt,
    regionId: signals.regional.regionId, eventType: signals.event.type, primaryCtaId: "primary-buy",
    sections: sortSections(sections), designTokens: makeTokens(signals), localization,
  };
}
