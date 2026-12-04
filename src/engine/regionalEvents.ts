import type { Region } from "./bandit";

export interface RegionalEventPreset {
  id: string;
  region: Region; month: number; name: string; theme: Readonly<{ background: string; foreground: string; accent: string; ctaBackground: string; ctaForeground: string }>; illustrative: true;
}
const theme = { background: "#ffffff", foreground: "#172033", accent: "#1d4ed8", ctaBackground: "#173b82", ctaForeground: "#ffffff" } as const;
const months: Readonly<Record<Region, readonly string[]>> = {
  IN: ["New Year", "Spring Festival", "Holi", "Spring Offers", "Summer Season", "Monsoon Season", "Monsoon Season", "Independence Season", "Festival Season", "Diwali Season", "Festival Season", "Year End"],
  RU: ["New Year", "Winter Season", "Spring Season", "Spring Season", "May Holidays", "Summer Season", "Summer Season", "Summer Season", "Autumn Season", "Autumn Season", "Autumn Season", "Winter Season"],
  US: ["New Year", "Winter Season", "Spring Season", "Spring Season", "Spring Season", "Summer Season", "Summer Season", "Summer Season", "Fall Season", "Fall Season", "Holiday Season", "Holiday Season"],
  DE: ["New Year", "Winter Season", "Spring Season", "Spring Season", "Spring Season", "Summer Season", "Summer Season", "Summer Season", "Autumn Season", "Autumn Season", "Winter Season", "Holiday Season"],
  JP: ["New Year", "Winter Season", "Spring Season", "Spring Season", "Golden Week Season", "Early Summer", "Summer Season", "Summer Season", "Autumn Season", "Autumn Season", "Autumn Season", "Winter Season"],
};
export const REGIONAL_EVENTS: readonly RegionalEventPreset[] = (Object.keys(months) as Region[]).flatMap(region => months[region].map((name, index) => ({ id: `${region.toLowerCase()}-${index + 1}`, region, month: index + 1, name, theme, illustrative: true as const })));

export function resolveRegionalEvent(region: Region, now: Date | number = Date.now(), timeZone?: string): RegionalEventPreset | undefined {
  const date = typeof now === "number" ? new Date(now) : now;
  if (!Number.isFinite(date.getTime())) return undefined;
  let month: number;
  try {
    const parts = new Intl.DateTimeFormat("en", { month: "numeric", ...(timeZone ? { timeZone } : {}) }).formatToParts(date);
    month = Number(parts.find(part => part.type === "month")?.value);
  } catch { return undefined; }
  return REGIONAL_EVENTS.find(event => event.region === region && event.month === month);
}
