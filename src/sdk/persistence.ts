import { isValidMutationArmShape, type BanditPolicyState, type MutationVariantArm, type PersistedSiteState } from "../engine";
export type { PersistedSiteState } from "../engine";
const KEY_PREFIX = "dyno-dan-site:";
function storage(): Storage | undefined { try { return globalThis.localStorage; } catch { return undefined; } }
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const onlyKeys = (value: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(value).every(key => keys.includes(key));
const validArm = (value: unknown): value is MutationVariantArm => isValidMutationArmShape(value);
function validPosterior(value: unknown, key: string): boolean { return isRecord(value) && onlyKeys(value, ["armId", "alpha", "beta", "updatedAt"]) && value.armId === key && typeof value.alpha === "number" && Number.isFinite(value.alpha) && value.alpha > 0 && typeof value.beta === "number" && Number.isFinite(value.beta) && value.beta > 0 && typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt); }
function validPolicy(value: unknown): value is BanditPolicyState {
  if (!isRecord(value) || !onlyKeys(value, ["version", "globalPriors", "contextPosteriors", "decayFactor"]) || typeof value.version !== "number" || !Number.isInteger(value.version) || value.version < 1 || typeof value.decayFactor !== "number" || !Number.isFinite(value.decayFactor) || value.decayFactor < 0 || value.decayFactor > 1 || !isRecord(value.globalPriors) || !isRecord(value.contextPosteriors)) return false;
  if (Object.keys(value.globalPriors).some(key => ["__proto__", "constructor", "prototype"].includes(key)) || !Object.entries(value.globalPriors).every(([id, p]) => validPosterior(p, id))) return false;
  const contextKeyPattern = /^(RU|IN|US|DE|JP)\|(desktop|mobile)\|(day|night)\|(new|returning)\|(fast|slow)\|(motion|reduced)$/;
  return Object.entries(value.contextPosteriors).every(([key, row]) => contextKeyPattern.test(key) && isRecord(row) && Object.entries(row).every(([id, p]) => validPosterior(p, id)));
}
function validState(value: unknown, siteId?: string): value is PersistedSiteState {
  return isRecord(value) && onlyKeys(value, ["version", "siteId", "arms", "policy", "evolvedCount", "updatedAt"]) && value.version === 1 && typeof value.siteId === "string" && (!siteId || value.siteId === siteId) && Array.isArray(value.arms) && value.arms.every(validArm) && validPolicy(value.policy) && typeof value.evolvedCount === "number" && Number.isInteger(value.evolvedCount) && value.evolvedCount >= 0 && typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt);
}
export function loadPersistedSiteState(siteId: string): PersistedSiteState | undefined {
  try { const raw = storage()?.getItem(KEY_PREFIX + encodeURIComponent(siteId)); if (!raw) return undefined; const parsed: unknown = JSON.parse(raw); return validState(parsed, siteId) ? parsed : undefined; } catch { return undefined; }
}
export function savePersistedSiteState(state: PersistedSiteState): boolean {
  try { if (!validState(state)) return false; const target = storage(); if (!target) return false; const safe: PersistedSiteState = { version: 1, siteId: state.siteId, arms: state.arms, policy: state.policy, evolvedCount: state.evolvedCount, updatedAt: state.updatedAt }; target.setItem(KEY_PREFIX + encodeURIComponent(state.siteId), JSON.stringify(safe)); return true; } catch { return false; }
}
export function clearPersistedSiteState(siteId: string): void { try { storage()?.removeItem(KEY_PREFIX + encodeURIComponent(siteId)); } catch { /* unavailable storage is safe to ignore */ } }
