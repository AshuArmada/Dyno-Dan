import { recordReward, createInitialPolicyState, type BanditContext, type BanditPolicyState, type MutationVariantArm, type TargetSiteAST, type VerificationEnvironment } from "../src/engine";
import { verifyCandidateArm } from "../src/engine/verification";
import type { PersistedSiteState } from "../src/sdk/persistence";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_MAX_SESSIONS_PER_SITE = 1000;
export interface SessionReward { armId: string; policyVersion: number; rewardState: "bounced" | "converted"; timestamp: number }
interface StoreData { sites: Record<string, PersistedSiteState>; sessionRewards: Record<string, Record<string, SessionReward>> }
export interface RecordSessionRewardInput { siteId: string; context: BanditContext; armId: string; reward: 0 | 1; sessionId: string; upgradeFromBounce?: boolean }
export interface PolicyStoreOptions { sessionTtlMs?: number; maxSessionsPerSite?: number; now?: () => number }
const empty = (): StoreData => ({ sites: {}, sessionRewards: {} });
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));

export class PolicyStore {
  private data: StoreData;
  private readonly sessionTtlMs: number;
  private readonly maxSessionsPerSite: number;
  private readonly now: () => number;
  constructor(private readonly dataPath = "server/data/policies.json", options: PolicyStoreOptions = {}) {
    this.sessionTtlMs = Math.max(0, options.sessionTtlMs ?? SESSION_TTL_MS);
    this.maxSessionsPerSite = Math.max(0, Math.floor(options.maxSessionsPerSite ?? DEFAULT_MAX_SESSIONS_PER_SITE));
    this.now = options.now ?? Date.now;
    try { const loaded: unknown = JSON.parse(readFileSync(dataPath, "utf8")); this.data = record(loaded) && record(loaded.sites) && record(loaded.sessionRewards) ? loaded as unknown as StoreData : empty(); }
    catch { this.data = empty(); }
  }
  private persist(): void { mkdirSync(dirname(this.dataPath), { recursive: true }); const temp = `${this.dataPath}.tmp`; writeFileSync(temp, JSON.stringify(this.data), "utf8"); renameSync(temp, this.dataPath); }
  private pruneSessionRewards(siteId: string, now: number): boolean {
    const ledger = this.data.sessionRewards[siteId]; if (!ledger) return false;
    let changed = false; const cutoff = now - this.sessionTtlMs;
    for (const [sessionId, reward] of Object.entries(ledger)) {
      if (typeof reward.timestamp !== "number" || reward.timestamp <= cutoff) { delete ledger[sessionId]; changed = true; }
    }
    const retained = Object.entries(ledger).sort(([leftId, left], [rightId, right]) => left.timestamp - right.timestamp || leftId.localeCompare(rightId));
    for (const [sessionId] of retained.slice(0, Math.max(0, retained.length - this.maxSessionsPerSite))) { delete ledger[sessionId]; changed = true; }
    if (Object.keys(ledger).length === 0) delete this.data.sessionRewards[siteId];
    return changed;
  }
  getPolicy(siteId: string): PersistedSiteState | undefined { let state = this.data.sites[siteId]; if (!state) { state = { version: 1, siteId, arms: [], policy: createInitialPolicyState([], Date.now()), evolvedCount: 0, updatedAt: Date.now() }; this.data.sites[siteId] = state; this.persist(); } return structuredClone(state); }
  recordSessionReward(input: RecordSessionRewardInput): { accepted: boolean; state?: PersistedSiteState } {
    if (!input.siteId || !input.armId || !input.sessionId || (input.reward !== 0 && input.reward !== 1)) return { accepted: false };
    const now = this.now();
    if (this.pruneSessionRewards(input.siteId, now)) this.persist();
    const ledger = this.data.sessionRewards[input.siteId] ?? (this.data.sessionRewards[input.siteId] = {}); const prior = ledger[input.sessionId];
    if (prior?.rewardState === "converted") return { accepted: true, state: this.getPolicy(input.siteId) };
    if (input.reward === 0 && prior) return { accepted: true, state: this.getPolicy(input.siteId) };
    if (prior && (prior.armId !== input.armId || prior.policyVersion !== (this.data.sites[input.siteId]?.policy.version ?? 1))) return { accepted: false };
    const state = this.data.sites[input.siteId] ?? { version: 1, siteId: input.siteId, arms: [], policy: createInitialPolicyState([input.armId], Date.now()), evolvedCount: 0, updatedAt: Date.now() };
    const policy = recordReward({ context: input.context, armId: input.armId, reward: input.reward, upgradeFromBounce: input.reward === 1 && prior?.rewardState === "bounced" }, state.policy, { random: Math.random, now: () => now });
    const rewardState = input.reward === 1 ? "converted" : "bounced";
    ledger[input.sessionId] = { armId: input.armId, policyVersion: state.policy.version, rewardState, timestamp: now };
    this.pruneSessionRewards(input.siteId, now);
    const next = { ...state, policy, updatedAt: now }; this.data.sites[input.siteId] = next; this.persist(); return { accepted: true, state: structuredClone(next) };
  }
  admitArm(input: { siteId: string; arm: MutationVariantArm; ast: TargetSiteAST; environment: VerificationEnvironment }): { accepted: boolean; state?: PersistedSiteState } {
    if (!input.siteId || !verifyCandidateArm(input.ast, input.arm, input.environment).accepted) return { accepted: false };
    const current = this.data.sites[input.siteId] ?? { version: 1, siteId: input.siteId, arms: [], policy: createInitialPolicyState([], Date.now()), evolvedCount: 0, updatedAt: Date.now() };
    if (current.arms.some(arm => arm.id === input.arm.id)) return { accepted: true, state: structuredClone(current) };
    const arms = [...current.arms, structuredClone(input.arm)]; const globalPriors = { ...current.policy.globalPriors, [input.arm.id]: { armId: input.arm.id, alpha: 1, beta: 1, updatedAt: Date.now() } };
    const next = { ...current, arms, policy: { ...current.policy, globalPriors }, updatedAt: Date.now() }; this.data.sites[input.siteId] = next; this.persist(); return { accepted: true, state: structuredClone(next) };
  }
  resetSite(siteId: string): PersistedSiteState | undefined {
    const current = this.data.sites[siteId]; if (!current) return undefined;
    const version = current.policy.version + 1; const policy: BanditPolicyState = { ...createInitialPolicyState(current.arms.map(arm => arm.id), Date.now(), current.policy.decayFactor), version };
    const next = { ...current, policy, evolvedCount: 0, updatedAt: Date.now() }; this.data.sites[siteId] = next; delete this.data.sessionRewards[siteId]; this.persist(); return structuredClone(next);
  }
}
