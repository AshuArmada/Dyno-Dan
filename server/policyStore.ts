import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, admitVerifiedArms, createInitialPolicyState, encodeContextKey, recordReward, SIMULATED_REWARD_WEIGHT, validateAST, verifyCandidateArm, type BanditContext, type BanditPolicyState, type MutationVariantArm, type PersistedSiteState, type TargetSiteAST, type VerificationEnvironment } from "../src/engine";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_MAX_SESSIONS_PER_SITE = 1000;
export interface SessionReward { armId: string; policyVersion: number; rewardState: "bounced" | "converted"; timestamp: number }
interface StoreData { sites: Record<string, PersistedSiteState>; sessionRewards: Record<string, Record<string, SessionReward>> }
export interface RecordSessionRewardInput { siteId: string; context: BanditContext; armId: string; reward: 0 | 1; sessionId: string; upgradeFromBounce?: boolean; simulated?: boolean }
export interface PolicyStoreOptions { sessionTtlMs?: number; maxSessionsPerSite?: number; now?: () => number; sitesFile?: string }
const empty = (): StoreData => ({ sites: Object.create(null) as Record<string, PersistedSiteState>, sessionRewards: Object.create(null) as Record<string, Record<string, SessionReward>> });
const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const forbidden = new Set(["__proto__", "constructor", "prototype"]);
const safeKey = (key: string): boolean => key.length > 0 && key.length <= 180 && !forbidden.has(key) && /^[\w.-]+$/.test(key);
const safeContextKey = (key: string): boolean => /^(RU|IN|US|DE|JP)\|(desktop|mobile)\|(day|night)\|(new|returning)\|(fast|slow)\|(motion|reduced)$/.test(key);
const defaultEnvironment: VerificationEnvironment = { context: { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false }, prefersReducedMotion: false, performanceTier: "standard", surgeMode: false };
const validPosterior = (value: unknown, armId: string): boolean => record(value) && safeKey(armId) && value.armId === armId && typeof value.alpha === "number" && Number.isFinite(value.alpha) && value.alpha > 0 && typeof value.beta === "number" && Number.isFinite(value.beta) && value.beta > 0 && typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt);

export class PolicyStore {
  private data: StoreData = empty();
  private readonly canonical = new Map<string, { ast: TargetSiteAST; initialArms: MutationVariantArm[] }>();
  private readonly sessionTtlMs: number;
  private readonly maxSessionsPerSite: number;
  private readonly now: () => number;
  private revision = 0;
  private persistedRevision = 0;
  private pendingWrite: Promise<void> | undefined;
  constructor(private readonly dataPath = "server/data/policies.json", options: PolicyStoreOptions = {}) {
    this.sessionTtlMs = Math.max(0, options.sessionTtlMs ?? SESSION_TTL_MS);
    this.maxSessionsPerSite = Math.max(0, Math.floor(options.maxSessionsPerSite ?? DEFAULT_MAX_SESSIONS_PER_SITE));
    this.now = options.now ?? Date.now;
    for (const [siteId, ast] of Object.entries(BUILTIN_TARGETS)) this.canonical.set(siteId, { ast, initialArms: [...(BUILTIN_ARM_CATALOG[siteId] ?? [])] });
    if (options.sitesFile) this.loadSitesFile(options.sitesFile);
    for (const [siteId, config] of this.canonical) {
      if (validateAST(config.ast).length) throw new Error(`Invalid canonical AST for site '${siteId}'.`);
      for (const arm of config.initialArms) if (!verifyCandidateArm(config.ast, arm, defaultEnvironment).accepted) throw new Error(`Invalid initial arm for site '${siteId}'.`);
    }
    try {
      const loaded: unknown = JSON.parse(readFileSync(dataPath, "utf8"));
      if (record(loaded) && record(loaded.sites) && record(loaded.sessionRewards)) {
        const data = empty();
        for (const [siteId, state] of Object.entries(loaded.sites)) {
          const config = this.canonical.get(siteId);
          if (!safeKey(siteId) || !config || !record(state) || Object.keys(state).some(key => forbidden.has(key)) || state.siteId !== siteId || state.version !== 1 || !Array.isArray(state.arms) || !record(state.policy) || !Number.isInteger(state.evolvedCount) || (state.evolvedCount as number) < 0 || typeof state.updatedAt !== "number" || !Number.isFinite(state.updatedAt)) continue;
          if (!state.arms.every(arm => record(arm) && safeKey(String(arm.id)) && verifyCandidateArm(config.ast, arm as unknown as MutationVariantArm, defaultEnvironment).accepted)) continue;
          if (state.retiredArmIds !== undefined && (!Array.isArray(state.retiredArmIds) || !state.retiredArmIds.every(id => typeof id === "string" && safeKey(id)))) continue;
          const policy = state.policy;
          if (typeof policy.version !== "number" || !Number.isInteger(policy.version) || policy.version < 1 || typeof policy.decayFactor !== "number" || !Number.isFinite(policy.decayFactor) || policy.decayFactor < 0 || policy.decayFactor > 1 || !record(policy.globalPriors) || !record(policy.contextPosteriors)) continue;
          if (Object.keys(policy.globalPriors).some(key => !safeKey(key)) || !Object.entries(policy.globalPriors).every(([key, posterior]) => validPosterior(posterior, key))) continue;
          if (Object.keys(policy.contextPosteriors).some(key => !safeContextKey(key)) || !Object.values(policy.contextPosteriors).every(row => record(row) && Object.keys(row).every(key => safeKey(key)) && Object.entries(row).every(([key, posterior]) => validPosterior(posterior, key)))) continue;
          data.sites[siteId] = state as unknown as PersistedSiteState;
        }
        for (const [siteId, ledger] of Object.entries(loaded.sessionRewards)) if (safeKey(siteId) && this.canonical.has(siteId) && record(ledger)) { const safeLedger = Object.create(null) as Record<string, SessionReward>; for (const [sessionId, reward] of Object.entries(ledger)) if (safeKey(sessionId) && record(reward) && safeKey(String(reward.armId)) && Number.isInteger(reward.policyVersion) && (reward.rewardState === "bounced" || reward.rewardState === "converted") && typeof reward.timestamp === "number" && Number.isFinite(reward.timestamp)) safeLedger[sessionId] = reward as unknown as SessionReward; data.sessionRewards[siteId] = safeLedger; }
        this.data = data;
      }
    } catch { /* a missing or malformed persistence file starts from clean canonical state */ }
  }
  private loadSitesFile(path: string): void {
    const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
    const items: unknown[] = Array.isArray(parsed) ? parsed : record(parsed) && Array.isArray(parsed.sites) ? parsed.sites : record(parsed) && record(parsed.sites) ? Object.entries(parsed.sites).map(([siteId, value]) => record(value) && "ast" in value ? { ...value, siteId } : { ast: value, siteId }) : record(parsed) ? Object.entries(parsed).map(([siteId, value]) => record(value) && "ast" in value ? { ...value, siteId } : { ast: value, siteId }) : [];
    if (!items.length) throw new Error("DYNO_SITES_FILE must contain at least one site definition.");
    for (const value of items) {
      if (!record(value) || !record(value.ast)) throw new Error("Invalid site definition in DYNO_SITES_FILE.");
      const ast = value.ast as unknown as TargetSiteAST; const siteId = typeof value.siteId === "string" ? value.siteId : ast.siteId;
      if (!safeKey(siteId) || siteId !== ast.siteId || validateAST(ast).length) throw new Error(`Invalid canonical AST for site '${siteId}'.`);
      const arms = Array.isArray(value.arms) ? value.arms as MutationVariantArm[] : [];
      for (const arm of arms) if (!verifyCandidateArm(ast, arm, defaultEnvironment).accepted) throw new Error(`Invalid initial arm for site '${siteId}'.`);
      this.canonical.set(siteId, { ast, initialArms: arms });
    }
  }
  private persist(): void { this.revision++; void this.flush().catch(() => undefined); }
  async flush(): Promise<void> {
    if (this.pendingWrite) { await this.pendingWrite; if (this.persistedRevision < this.revision) return this.flush(); return; }
    if (this.persistedRevision >= this.revision) return;
    const revision = this.revision; const snapshot = JSON.stringify(this.data); const temp = `${this.dataPath}.${revision}.tmp`;
    this.pendingWrite = (async () => { await mkdir(dirname(this.dataPath), { recursive: true }); await writeFile(temp, snapshot, "utf8"); if (revision >= this.persistedRevision) { await rename(temp, this.dataPath); this.persistedRevision = revision; } })();
    try { await this.pendingWrite; } finally { this.pendingWrite = undefined; }
    if (this.persistedRevision < this.revision) await this.flush();
  }
  flushSync(): void {
    if (this.persistedRevision >= this.revision) return;
    mkdirSync(dirname(this.dataPath), { recursive: true }); const temp = `${this.dataPath}.sync.tmp`; writeFileSync(temp, JSON.stringify(this.data), "utf8"); renameSync(temp, this.dataPath); this.persistedRevision = this.revision;
  }
  private makeInitial(siteId: string): PersistedSiteState | undefined {
    const config = this.canonical.get(siteId); if (!config) return undefined;
    const now = this.now(); const arms = config.initialArms.map(arm => structuredClone(arm));
    return { version: 1, siteId, arms, policy: createInitialPolicyState(arms.map(arm => arm.id), now), evolvedCount: 0, updatedAt: now };
  }
  private pruneSessionRewards(siteId: string, now: number): boolean {
    const ledger = this.data.sessionRewards[siteId]; if (!ledger) return false;
    let changed = false; const cutoff = now - this.sessionTtlMs;
    for (const [sessionId, reward] of Object.entries(ledger)) if (typeof reward.timestamp !== "number" || reward.timestamp <= cutoff) { delete ledger[sessionId]; changed = true; }
    const retained = Object.entries(ledger).sort(([leftId, left], [rightId, right]) => left.timestamp - right.timestamp || leftId.localeCompare(rightId));
    for (const [sessionId] of retained.slice(0, Math.max(0, retained.length - this.maxSessionsPerSite))) { delete ledger[sessionId]; changed = true; }
    if (Object.keys(ledger).length === 0) delete this.data.sessionRewards[siteId];
    return changed;
  }
  getCanonicalAST(siteId: string): TargetSiteAST | undefined { const ast = this.canonical.get(siteId)?.ast; return ast ? structuredClone(ast) : undefined; }
  getPolicy(siteId: string): PersistedSiteState | undefined {
    if (!safeKey(siteId) || !this.canonical.has(siteId)) return undefined;
    let state = this.data.sites[siteId]; if (!Object.hasOwn(this.data.sites, siteId) || !state) { const initial = this.makeInitial(siteId); if (!initial) return undefined; state = initial; this.data.sites[siteId] = initial; this.persist(); }
    return structuredClone(state);
  }
  recordSessionReward(input: RecordSessionRewardInput): { accepted: boolean; state?: PersistedSiteState } {
    if (!safeKey(input.siteId) || !safeKey(input.armId) || !safeKey(input.sessionId) || (input.reward !== 0 && input.reward !== 1)) return { accepted: false };
    const state = this.getPolicy(input.siteId); if (!state) return { accepted: false };
    const now = this.now(); if (this.pruneSessionRewards(input.siteId, now)) this.persist();
    const ledger = this.data.sessionRewards[input.siteId] ?? (this.data.sessionRewards[input.siteId] = Object.create(null) as Record<string, SessionReward>); const prior = ledger[input.sessionId];
    const admitted = state.arms.some(arm => arm.id === input.armId) || state.retiredArmIds?.includes(input.armId) || prior?.armId === input.armId;
    if (!admitted) return { accepted: false };
    if (prior?.rewardState === "converted") return { accepted: true, state };
    if (input.reward === 0 && prior) return { accepted: true, state };
    if (prior && (prior.armId !== input.armId || prior.policyVersion !== state.policy.version)) return { accepted: false };
    const policy = recordReward({ context: input.context, armId: input.armId, reward: input.reward, timestamp: now, upgradeFromBounce: input.reward === 1 && prior?.rewardState === "bounced", ...(input.simulated === true ? { weight: SIMULATED_REWARD_WEIGHT } : {}) }, state.policy, { random: Math.random, now: () => now });
    ledger[input.sessionId] = { armId: input.armId, policyVersion: state.policy.version, rewardState: input.reward === 1 ? "converted" : "bounced", timestamp: now };
    this.pruneSessionRewards(input.siteId, now);
    const next = { ...state, policy, updatedAt: now }; this.data.sites[input.siteId] = next; this.persist(); return { accepted: true, state: structuredClone(next) };
  }
  admitArm(input: { siteId: string; arm: MutationVariantArm; ast?: TargetSiteAST; environment: VerificationEnvironment }): { accepted: boolean; state?: PersistedSiteState } {
    if (!safeKey(input.siteId) || !safeKey(input.arm?.id)) return { accepted: false };
    // VerificationEnvironment flags are trusted here because /api/arms/admit authenticates DYNO_ADMIN_SECRET first.
    const canonical = this.canonical.get(input.siteId); if (!canonical || !verifyCandidateArm(canonical.ast, input.arm, input.environment).accepted) return { accepted: false };
    const current = this.getPolicy(input.siteId); if (!current) return { accepted: false };
    if (current.arms.some(arm => arm.id === input.arm.id)) return { accepted: true, state: current };
    const now = this.now(); const admission = admitVerifiedArms({ arms: current.arms, policy: current.policy, candidates: [structuredClone(input.arm)], now, contextKey: encodeContextKey(input.environment.context) });
    if (!admission.admittedArmIds.includes(input.arm.id)) return { accepted: false };
    const retiredArmIds = [...new Set([...(current.retiredArmIds ?? []), ...admission.prunedArmIds])].filter(safeKey).slice(-32);
    const next = { ...current, arms: admission.arms, policy: admission.policy, retiredArmIds, updatedAt: now }; this.data.sites[input.siteId] = next; this.persist(); return { accepted: true, state: structuredClone(next) };
  }
  resetSite(siteId: string): PersistedSiteState | undefined {
    if (!safeKey(siteId)) return undefined; const current = this.data.sites[siteId] ?? this.makeInitial(siteId); if (!current) return undefined;
    const now = this.now(); const version = current.policy.version + 1; const policy: BanditPolicyState = { ...createInitialPolicyState(current.arms.map(arm => arm.id), now, current.policy.decayFactor), version };
    const next = { ...current, policy, evolvedCount: 0, retiredArmIds: [], updatedAt: now }; this.data.sites[siteId] = next; delete this.data.sessionRewards[siteId]; this.persist(); return structuredClone(next);
  }
}
