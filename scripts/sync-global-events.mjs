import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = path.join(root, "src/engine/globalEventsCatalog.json");
const motifs = new Set(["diya", "sakura", "frost", "lantern", "market", "sun"]);
const categories = new Set(["cultural", "seasonal", "retail", "civic"]);
const countries = new Set(["IN", "US", "JP", "DE", "RU", "GB", "FR", "CA", "AU", "BR", "SG", "KR", "GLOBAL"]);
const countriesToSync = ["US", "JP", "DE", "RU", "GB", "FR", "CA", "AU", "BR", "SG", "KR"];
const validDate = value => {
  if (typeof value !== "string") return false;
  let month; let day;
  if (/^\d{2}-\d{2}$/.test(value)) [month, day] = value.split("-").map(Number);
  else if (/^\d{4}-\d{2}-\d{2}$/.test(value)) [, , month, day] = value.match(/^(\d{4})-(\d{2})-(\d{2})$/).map(Number);
  else return false;
  const max = new Date(Date.UTC(2024, month, 0)).getUTCDate();
  return month >= 1 && month <= 12 && day >= 1 && day <= max;
};
function validate(rows) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("Catalog must be a non-empty array");
  const ids = new Set();
  for (const [index, row] of rows.entries()) {
    for (const field of ["id", "name", "callout", "themeKey"]) if (typeof row[field] !== "string" || !row[field].trim()) throw new Error(`Entry ${index}: ${field} must be non-empty`);
    if (ids.has(row.id)) throw new Error(`Entry ${index}: duplicate id ${row.id}`);
    ids.add(row.id);
    if (!countries.has(row.region) || !countries.has(row.countryCode)) throw new Error(`Entry ${row.id}: unsupported region/country code`);
    if (!categories.has(row.category)) throw new Error(`Entry ${row.id}: invalid category`);
    if (!motifs.has(row.motif)) throw new Error(`Entry ${row.id}: invalid motif`);
    if (!validDate(row.startDate) || !validDate(row.endDate)) throw new Error(`Entry ${row.id}: invalid date range`);
    if (!Number.isFinite(row.priority)) throw new Error(`Entry ${row.id}: priority must be numeric`);
    if (row.tags !== undefined && (!Array.isArray(row.tags) || row.tags.some(tag => typeof tag !== "string"))) throw new Error(`Entry ${row.id}: tags must be strings`);
  }
}

const currentRows = JSON.parse(await readFile(catalogPath, "utf8"));
validate(currentRows);
if (process.argv.includes("--check")) {
  console.log(`Global events catalog valid (${currentRows.length} entries).`);
  process.exit(0);
}

const nowYear = new Date().getUTCFullYear();
const fetched = [];
for (const country of countriesToSync) {
  for (const year of [nowYear, nowYear + 1]) {
    const url = `https://date.nager.at/api/v3/PublicHolidays/${year}/${country}`;
    const response = await fetch(url, { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(`Nager.Date returned ${response.status} for ${country}/${year}`);
    const holidays = await response.json();
    if (!Array.isArray(holidays)) throw new Error(`Nager.Date returned invalid data for ${country}/${year}`);
    for (const holiday of holidays) {
      if (!validDate(holiday.date) || typeof holiday.name !== "string" || !holiday.name.trim()) continue;
      fetched.push({
        id: `holiday-${country.toLowerCase()}-${holiday.date}-${holiday.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`,
        name: holiday.localName || holiday.name, region: country, countryCode: country,
        startDate: holiday.date, endDate: holiday.date, category: "civic", motif: "sun",
        callout: `Observe ${holiday.localName || holiday.name}`, themeKey: "editorial", priority: 60,
        tags: [holiday.name, ...(holiday.types ?? [])],
      });
    }
  }
}
const merged = new Map();
for (const row of [...currentRows.filter(row => !row.id.startsWith("holiday-")), ...fetched]) if (!merged.has(row.id)) merged.set(row.id, row);
const result = [...merged.values()].sort((a, b) => a.id.localeCompare(b.id));
validate(result);
await writeFile(catalogPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");
console.log(`Updated global events catalog (${result.length} entries; ${fetched.length} public holidays fetched).`);
