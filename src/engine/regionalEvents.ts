import type { Region } from "./bandit";

export interface RegionalEventPreset {
  id: string;
  region: Region; month: number; name: string; theme: Readonly<{ background: string; foreground: string; accent: string; ctaBackground: string; ctaForeground: string }>; illustrative: true;
}
const palettes = {
  IN: { regular: { background: "#fffaf0", foreground: "#2b1808", accent: "#b45309", ctaBackground: "#92400e", ctaForeground: "#ffffff" }, festive: { background: "#1a1207", foreground: "#fef3c7", accent: "#f59e0b", ctaBackground: "#d97706", ctaForeground: "#140d04" } },
  ice: { background: "#f0f9ff", foreground: "#0c1b2a", accent: "#0369a1", ctaBackground: "#0c4a6e", ctaForeground: "#ffffff" },
  arctic: { background: "#081421", foreground: "#e0f2fe", accent: "#38bdf8", ctaBackground: "#0369a1", ctaForeground: "#ffffff" },
  editorial: { background: "#f8fafc", foreground: "#0f172a", accent: "#4338ca", ctaBackground: "#312e81", ctaForeground: "#ffffff" },
  holiday: { background: "#0b1623", foreground: "#ecfdf5", accent: "#10b981", ctaBackground: "#4338ca", ctaForeground: "#ffffff" },
} as const;
const months: Readonly<Record<Region, readonly string[]>> = {
  IN: ["New Year", "Spring Festival", "Holi", "Spring Offers", "Summer Season", "Monsoon Season", "Monsoon Season", "Independence Season", "Festival Season", "Diwali Season", "Festival Season", "Year End"],
  RU: ["New Year", "Winter Season", "Spring Season", "Spring Season", "May Holidays", "Summer Season", "Summer Season", "Summer Season", "Autumn Season", "Autumn Season", "Autumn Season", "Winter Season"],
  US: ["New Year", "Winter Season", "Spring Season", "Spring Season", "Spring Season", "Summer Season", "Summer Season", "Summer Season", "Fall Season", "Fall Season", "Holiday Season", "Holiday Season"],
  DE: ["New Year", "Winter Season", "Spring Season", "Spring Season", "Spring Season", "Summer Season", "Summer Season", "Summer Season", "Autumn Season", "Autumn Season", "Winter Season", "Holiday Season"],
  JP: ["New Year", "Winter Season", "Spring Season", "Spring Season", "Golden Week Season", "Early Summer", "Summer Season", "Summer Season", "Autumn Season", "Autumn Season", "Autumn Season", "Winter Season"],
};
export const REGIONAL_EVENTS: readonly RegionalEventPreset[] = (Object.keys(months) as Region[]).flatMap(region => months[region].map((name, index) => {
  const month = index + 1;
  const theme = region === "IN" ? ([3, 8, 10, 11, 12].includes(month) ? palettes.IN.festive : palettes.IN.regular)
    : region === "RU" || region === "JP" ? ([1, 2, 12].includes(month) ? palettes.arctic : palettes.ice)
      : [11, 12].includes(month) ? palettes.holiday : palettes.editorial;
  return { id: `${region.toLowerCase()}-${month}`, region, month, name, theme, illustrative: true as const };
}));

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
