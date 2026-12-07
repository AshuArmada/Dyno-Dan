import type { Region } from "./bandit";

export type FestivalMotif = "diya" | "sakura" | "frost" | "lantern" | "market" | "sun";
export interface RegionalEventPreset {
  id: string; region: Region; month: number; name: string;
  theme: Readonly<{ background: string; foreground: string; accent: string; ctaBackground: string; ctaForeground: string }>;
  festivalTag: string; motif: FestivalMotif; callout: string; illustrative: true;
}
const palettes = {
  india: { background: "#fffaf0", foreground: "#2b1808", accent: "#92400e", ctaBackground: "#92400e", ctaForeground: "#ffffff" },
  indiaFestive: { background: "#1a1207", foreground: "#fef3c7", accent: "#f59e0b", ctaBackground: "#d97706", ctaForeground: "#140d04" },
  ice: { background: "#f0f9ff", foreground: "#0c1b2a", accent: "#0369a1", ctaBackground: "#0c4a6e", ctaForeground: "#ffffff" },
  arctic: { background: "#081421", foreground: "#e0f2fe", accent: "#38bdf8", ctaBackground: "#0369a1", ctaForeground: "#ffffff" },
  editorial: { background: "#f8fafc", foreground: "#0f172a", accent: "#4338ca", ctaBackground: "#312e81", ctaForeground: "#ffffff" },
  holiday: { background: "#0b1623", foreground: "#ecfdf5", accent: "#10b981", ctaBackground: "#4338ca", ctaForeground: "#ffffff" },
  sakura: { background: "#fffaf0", foreground: "#35213b", accent: "#704264", ctaBackground: "#5b3159", ctaForeground: "#fffaf0" },
  harvest: { background: "#fffaf0", foreground: "#422006", accent: "#92400e", ctaBackground: "#92400e", ctaForeground: "#fffaf0" },
} as const;
type MonthPreset = readonly [name: string, motif?: FestivalMotif];
const months: Readonly<Record<Region, readonly MonthPreset[]>> = {
  IN: [["New Year"], ["Spring Festival"], ["Holi", "diya"], ["Spring Offers"], ["Summer Season", "sun"], ["Monsoon Season"], ["Monsoon Season"], ["Independence Week", "sun"], ["Ganesh & Festive Season", "diya"], ["Diwali Season", "diya"], ["Festive Finale", "lantern"], ["Year End", "lantern"]],
  JP: [["New Year"], ["Late Winter", "frost"], ["Early Sakura", "sakura"], ["Sakura Season", "sakura"], ["Golden Week", "sun"], ["Rainy Season"], ["Tanabata Summer", "lantern"], ["Obon Summer", "lantern"], ["Autumn Leaves", "market"], ["Harvest Season", "market"], ["Late Autumn"], ["Winter Illumination", "frost"]],
  US: [["New Year"], ["Winter Season", "frost"], ["Spring Kickoff", "sun"], ["Spring Blooms", "sun"], ["Memorial Spring"], ["Early Summer", "sun"], ["Independence Week", "sun"], ["Late Summer"], ["Fall Harvest", "market"], ["Autumn Halloween", "lantern"], ["Thanksgiving Week", "market"], ["Holiday Season", "frost"]],
  DE: [["New Year"], ["Carnival Season", "lantern"], ["Early Spring"], ["Spring Easter", "sun"], ["Spring Finale"], ["Midsummer", "sun"], ["Summer Travel"], ["Late Summer"], ["Autumn Harvest", "market"], ["Oktoberfest Season", "market"], ["St. Martin & Lantern", "lantern"], ["Winter Market", "frost"]],
  RU: [["Frost & New Year", "frost"], ["Late Winter", "frost"], ["Maslenitsa Spring", "sun"], ["Spring Thaw", "sun"], ["May Spring Week", "sun"], ["White Nights", "sun"], ["Midsummer", "sun"], ["Harvest Month", "market"], ["Golden Autumn", "market"], ["Late Autumn"], ["Early Frost", "frost"], ["Frost Season", "frost"]],
};
const motifFor = (region: Region, month: number, specified?: FestivalMotif): FestivalMotif => specified ?? (region === "IN" ? "diya" : region === "RU" ? "frost" : month >= 9 ? "market" : "sun");
export const REGIONAL_EVENTS: readonly RegionalEventPreset[] = (Object.keys(months) as Region[]).flatMap(region => months[region].map(([name, specifiedMotif], index) => {
  const month = index + 1; const motif = motifFor(region, month, specifiedMotif);
  const theme = region === "IN" ? ([3, 8, 9, 10, 11, 12].includes(month) ? palettes.indiaFestive : palettes.india)
    : (region === "JP" && motif === "sakura" ? palettes.sakura : motif === "market" && (region === "DE" || region === "US") ? palettes.harvest : region === "RU" || region === "JP" ? ([1, 2, 12].includes(month) ? palettes.arctic : palettes.ice) : [11, 12].includes(month) ? palettes.holiday : palettes.editorial);
  return { id: `${region.toLowerCase()}-${month}`, region, month, name, theme, festivalTag: `${region.toLowerCase()}-${month}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`, motif, callout: `${name} inspiration for ${region}`, illustrative: true as const };
}));

export function resolveRegionalEvent(region: Region, now: Date | number = Date.now(), timeZone?: string): RegionalEventPreset | undefined {
  const date = typeof now === "number" ? new Date(now) : now;
  if (!Number.isFinite(date.getTime())) return undefined;
  let month: number;
  try { const parts = new Intl.DateTimeFormat("en", { month: "numeric", ...(timeZone ? { timeZone } : {}) }).formatToParts(date); month = Number(parts.find(part => part.type === "month")?.value); }
  catch { return undefined; }
  return REGIONAL_EVENTS.find(event => event.region === region && event.month === month);
}
