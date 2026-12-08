import type { Region } from "./bandit";
import catalog from "./globalEventsCatalog.json";

export type FestivalMotif = "diya" | "sakura" | "frost" | "lantern" | "market" | "sun";
export type GlobalEventCategory = "cultural" | "seasonal" | "retail" | "civic";
export type GlobalEventRegion = Region | "GB" | "FR" | "CA" | "AU" | "BR" | "SG" | "KR" | "GLOBAL";
export interface GlobalEventEntry {
  id: string; name: string; region: GlobalEventRegion; countryCode: GlobalEventRegion;
  startDate: string; endDate: string; category: GlobalEventCategory; motif: FestivalMotif;
  callout: string; themeKey: string; priority: number; tags?: readonly string[];
  theme: RegionalEventPreset["theme"];
}
export interface GlobalEventQuery {
  region?: GlobalEventRegion; countryCode?: string; date?: Date | number | string; now?: Date | number | string;
  timeZone?: string; category?: GlobalEventCategory; motif?: FestivalMotif; search?: string;
}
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

const themeByKey: Readonly<Record<string, RegionalEventPreset["theme"]>> = {
  indiaFestive: palettes.indiaFestive, sakura: palettes.sakura, arctic: palettes.arctic,
  editorial: palettes.editorial, holiday: palettes.holiday, harvest: palettes.harvest,
};
type CatalogRow = Omit<GlobalEventEntry, "theme">;
const rows = catalog as CatalogRow[];
export const GLOBAL_EVENTS: readonly GlobalEventEntry[] = rows.map(row => ({ ...row, theme: themeByKey[row.themeKey] ?? palettes.editorial }));

function dateParts(value: Date | number | string, timeZone?: string): { year: number; month: number; day: number } | undefined {
  const date = value instanceof Date ? value : typeof value === "number" ? new Date(value) : new Date(value);
  if (!Number.isFinite(date.getTime())) return undefined;
  try {
    const parts = new Intl.DateTimeFormat("en", { year: "numeric", month: "2-digit", day: "2-digit", ...(timeZone ? { timeZone } : {}) }).formatToParts(date);
    return { year: Number(parts.find(part => part.type === "year")?.value), month: Number(parts.find(part => part.type === "month")?.value), day: Number(parts.find(part => part.type === "day")?.value) };
  } catch { return undefined; }
}
function ordinal(month: number, day: number): number { return month * 100 + day; }
function eventContainsDate(event: GlobalEventEntry, parts: { year: number; month: number; day: number }): boolean {
  const parse = (input: string): { value: number; fullDate: boolean } | undefined => {
    const monthDay = /^(\d{2})-(\d{2})$/.exec(input);
    if (monthDay) return { value: ordinal(Number(monthDay[1]), Number(monthDay[2])), fullDate: false };
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
    return iso ? { value: Number(iso[1]) * 10000 + ordinal(Number(iso[2]), Number(iso[3])), fullDate: true } : undefined;
  };
  const start = parse(event.startDate); const end = parse(event.endDate);
  if (!start || !end || start.fullDate !== end.fullDate) return false;
  const value = start.fullDate ? parts.year * 10000 + ordinal(parts.month, parts.day) : ordinal(parts.month, parts.day);
  return start.value <= end.value ? value >= start.value && value <= end.value : value >= start.value || value <= end.value;
}
function windowWidth(event: GlobalEventEntry): number {
  const parse = (input: string): { value: number; fullDate: boolean } => {
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
    if (iso) return { value: Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3])) / 86400000, fullDate: true };
    const monthDay = /^(\d{2})-(\d{2})$/.exec(input);
    return monthDay ? { value: ordinal(Number(monthDay[1]), Number(monthDay[2])), fullDate: false } : { value: 0, fullDate: false };
  };
  const start = parse(event.startDate); const end = parse(event.endDate);
  return start.fullDate && end.fullDate ? Math.abs(end.value - start.value) : start.value <= end.value ? end.value - start.value : 1231 - start.value + end.value;
}
export function queryGlobalEvents(query: GlobalEventQuery = {}): GlobalEventEntry[] {
  const selectedDate = query.date ?? query.now;
  const parts = selectedDate === undefined ? undefined : dateParts(selectedDate, query.timeZone);
  const search = query.search?.trim().toLocaleLowerCase();
  return GLOBAL_EVENTS.filter(event => {
    if (query.region && event.region !== query.region && event.region !== "GLOBAL") return false;
    if (query.countryCode && event.countryCode !== query.countryCode.toUpperCase() && event.countryCode !== "GLOBAL") return false;
    if (query.category && event.category !== query.category) return false;
    if (query.motif && event.motif !== query.motif) return false;
    if (selectedDate !== undefined && (!parts || !eventContainsDate(event, parts))) return false;
    if (search && ![event.name, event.callout, ...(event.tags ?? [])].some(value => value.toLocaleLowerCase().includes(search))) return false;
    return true;
  }).sort((a, b) => {
    const countryA = query.countryCode && a.countryCode === query.countryCode.toUpperCase() ? 1 : 0;
    const countryB = query.countryCode && b.countryCode === query.countryCode.toUpperCase() ? 1 : 0;
    const regionA = query.region && a.region === query.region ? 1 : 0;
    const regionB = query.region && b.region === query.region ? 1 : 0;
    return countryB - countryA || regionB - regionA || windowWidth(a) - windowWidth(b) || b.priority - a.priority || a.id.localeCompare(b.id);
  });
}

export function resolveRegionalEvent(region: Region, now: Date | number = Date.now(), timeZone?: string): RegionalEventPreset | undefined {
  const date = typeof now === "number" ? new Date(now) : now;
  if (!Number.isFinite(date.getTime())) return undefined;
  const parts = dateParts(date, timeZone); if (!parts) return undefined;
  const base = REGIONAL_EVENTS.find(event => event.region === region && event.month === parts.month);
  if (!base) return undefined;
  const matching = queryGlobalEvents({ region, date, timeZone }).filter(event => event.region === region && event.category === "cultural").sort((a, b) => b.priority - a.priority)[0];
  return matching ? { ...base, name: matching.name, theme: matching.theme, motif: matching.motif, callout: matching.callout, festivalTag: matching.id } : base;
}
