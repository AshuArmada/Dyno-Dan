import type { BanditContext, Device, Network, Region } from "../engine";

/** URL query keys a host page may use to boot the SDK as a simulated visitor. Anything else is ignored. */
export const SIMULATION_PARAM_KEYS = ["dyno_region", "dyno_date", "dyno_time", "dyno_device", "dyno_network", "dyno_motion"] as const;
const REGIONS: readonly Region[] = ["RU", "IN", "US", "DE", "JP"];
const DEVICES: readonly Device[] = ["mobile", "desktop"];
const NETWORKS: readonly Network[] = ["fast", "slow"];

export interface SimulationOverrides { region?: Region; date?: string; time?: string; device?: Device; network?: Network; reducedMotion?: boolean }
export interface SimulationState {
  active: boolean;
  overrides: SimulationOverrides;
  /** Epoch ms whose UTC wall clock equals the simulated date/time; resolve it with `SIMULATION_TIME_ZONE`. */
  simulatedNow?: number;
}
/** Simulated date/time are wall-clock values, so they are encoded as UTC and resolved in UTC. */
export const SIMULATION_TIME_ZONE = "UTC";

const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/;
const clock = /^([01]\d|2[0-3]):([0-5]\d)$/;

function validDate(value: string | null): string | undefined {
  const match = value ? isoDate.exec(value) : null; if (!match) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 2000 || year > 2100) return undefined;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? value! : undefined;
}
const pick = <T extends string>(value: string | null, allowed: readonly T[]): T | undefined => {
  const normalized = value?.trim(); const found = allowed.find(item => item.toLowerCase() === normalized?.toLowerCase()); return found;
};

/** Parse allow-listed `dyno_*` overrides. Invalid values are dropped individually; unknown keys are ignored. */
export function parseSimulationParams(search: string, now: number = Date.now()): SimulationState {
  let params: URLSearchParams; try { params = new URLSearchParams(search); } catch { return { active: false, overrides: {} }; }
  const overrides: SimulationOverrides = {};
  const region = pick(params.get("dyno_region")?.toUpperCase() ?? null, REGIONS); if (region) overrides.region = region;
  const date = validDate(params.get("dyno_date")); if (date) overrides.date = date;
  const time = clock.test(params.get("dyno_time") ?? "") ? params.get("dyno_time")! : undefined; if (time) overrides.time = time;
  const device = pick(params.get("dyno_device"), DEVICES); if (device) overrides.device = device;
  const network = pick(params.get("dyno_network"), NETWORKS); if (network) overrides.network = network;
  const motion = params.get("dyno_motion"); if (motion === "reduced") overrides.reducedMotion = true; else if (motion === "motion") overrides.reducedMotion = false;
  const active = Object.keys(overrides).length > 0;
  if (!active) return { active, overrides };
  return { active, overrides, ...(overrides.date || overrides.time ? { simulatedNow: simulatedEpoch(overrides, now) } : {}) };
}

/** Combine a simulated date/time into an epoch whose UTC wall clock is the requested moment. Missing parts keep the real UTC value. */
export function simulatedEpoch(overrides: Pick<SimulationOverrides, "date" | "time">, now: number = Date.now()): number {
  const base = new Date(now);
  const [year, month, day] = overrides.date ? overrides.date.split("-").map(Number) : [base.getUTCFullYear(), base.getUTCMonth() + 1, base.getUTCDate()];
  const [hour, minute] = overrides.time ? overrides.time.split(":").map(Number) : [base.getUTCHours(), base.getUTCMinutes()];
  return Date.UTC(year, month - 1, day, hour, minute);
}

/** Apply overrides to a detected context. Time-of-day comes from the simulated clock. */
export function applySimulation(context: BanditContext, simulation: SimulationState): BanditContext {
  if (!simulation.active) return context;
  const { region, device, network, time, reducedMotion } = simulation.overrides;
  const hour = time ? Number(time.slice(0, 2)) : undefined;
  return {
    ...context,
    ...(region ? { region } : {}),
    ...(device ? { device } : {}),
    ...(network ? { network } : {}),
    ...(reducedMotion !== undefined ? { reducedMotionPref: reducedMotion } : {}),
    ...(hour !== undefined ? { timeBucket: hour >= 6 && hour < 18 ? "day" as const : "night" as const } : {}),
  };
}

/** Build a target URL that boots the SDK as the given simulated visitor. Only safe http(s) targets are accepted. */
export function buildSimulationUrl(target: string, overrides: SimulationOverrides): string | undefined {
  let url: URL; try { url = new URL(target); } catch { return undefined; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
  for (const key of SIMULATION_PARAM_KEYS) url.searchParams.delete(key);
  if (overrides.region) url.searchParams.set("dyno_region", overrides.region);
  if (overrides.date && validDate(overrides.date)) url.searchParams.set("dyno_date", overrides.date);
  if (overrides.time && clock.test(overrides.time)) url.searchParams.set("dyno_time", overrides.time);
  if (overrides.device) url.searchParams.set("dyno_device", overrides.device);
  if (overrides.network) url.searchParams.set("dyno_network", overrides.network);
  if (overrides.reducedMotion !== undefined) url.searchParams.set("dyno_motion", overrides.reducedMotion ? "reduced" : "motion");
  return url.toString();
}

/** Same URL with every simulation key removed: the "Exit Simulation" destination. */
export function stripSimulationParams(href: string): string {
  try { const url = new URL(href); for (const key of SIMULATION_PARAM_KEYS) url.searchParams.delete(key); return url.toString(); } catch { return href; }
}

/** Simulated sessions keep their own sticky slot so they never overwrite or reuse a real visitor's selection. */
export const simulationStickyId = (siteId: string, simulation: SimulationState): string => simulation.active ? `${siteId}::simulated` : siteId;

