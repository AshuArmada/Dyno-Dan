import type { MutationVariantArm } from "./mutator";

export type Region = "RU" | "IN" | "US" | "DE" | "JP";
export type Device = "desktop" | "mobile";
export type TimeBucket = "day" | "night";
export type VisitorType = "new" | "returning";
export type Network = "fast" | "slow";
export interface BanditContext { region: Region; device: Device; timeBucket: TimeBucket; visitorType: VisitorType; network: Network; reducedMotionPref: boolean }
export type ContextKey = string;
export type ArmId = string;
export interface ArmPosterior { armId: ArmId; alpha: number; beta: number; updatedAt: number }
export interface BanditPolicyState { version: number; globalPriors: Readonly<Record<ArmId, ArmPosterior>>; contextPosteriors: Readonly<Record<ContextKey, Readonly<Record<ArmId, ArmPosterior>>>>; decayFactor: number }
export interface PersistedSiteState { version: number; siteId: string; arms: MutationVariantArm[]; policy: BanditPolicyState; evolvedCount: number; updatedAt: number; retiredArmIds?: string[] }
export interface BanditDependencies { random: () => number; now: () => number; holdoutRate?: number }
export interface RewardEvent { context: BanditContext; armId: ArmId; reward: number; timestamp?: number; upgradeFromBounce?: boolean; /** Evidence weight in (0, 1]; simulated visitors count less than real ones. */ weight?: number }
/** Evidence weight for rewards from URL-simulated visitors: they still teach the bandit, but forged context cannot dominate real traffic. */
export const SIMULATED_REWARD_WEIGHT = 0.25;
export interface VariantSelection { armId: ArmId; contextKey: ContextKey; usedGlobalPrior: boolean; assignmentMode?: "holdout-control" | "bandit" }
const DECAY_UNIT_MS = 60 * 60 * 1000;
export function decayPosterior(posterior: ArmPosterior | undefined, timestamp: number, decayFactor: number): ArmPosterior | undefined {
  if (!posterior) return undefined;
  const factor = Math.pow(Math.min(1, Math.max(0, decayFactor)), Math.max(0, timestamp - posterior.updatedAt) / DECAY_UNIT_MS);
  return { ...posterior, alpha: 1 + (posterior.alpha - 1) * factor, beta: 1 + (posterior.beta - 1) * factor, updatedAt: timestamp };
}

export const encodeContextKey = (context: BanditContext): ContextKey => [context.region, context.device, context.timeBucket, context.visitorType, context.network, context.reducedMotionPref ? "reduced" : "motion"].join("|");
export function createInitialPolicyState(armIds: readonly string[] = [], now = 0, decayFactor = 0.999): BanditPolicyState {
  const globalPriors: Record<string, ArmPosterior> = {};
  for (const armId of armIds) globalPriors[armId] = { armId, alpha: 1, beta: 1, updatedAt: now };
  return { version: 1, globalPriors, contextPosteriors: {}, decayFactor: Math.min(1, Math.max(0, decayFactor)) };
}
const uniform = (dependencies: BanditDependencies) => Math.min(1 - Number.EPSILON, Math.max(Number.EPSILON, dependencies.random()));
function sampleGamma(shape: number, dependencies: BanditDependencies): number {
  if (shape < 1) return sampleGamma(shape + 1, dependencies) * Math.pow(uniform(dependencies), 1 / shape);
  const d = shape - 1 / 3; const c = 1 / Math.sqrt(9 * d);
  for (let attempt = 0; attempt < 1000; attempt++) {
    const u1 = uniform(dependencies); const u2 = uniform(dependencies);
    const x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); const v0 = 1 + c * x;
    if (v0 <= 0) continue;
    const v = v0 * v0 * v0; const u = uniform(dependencies);
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
  return shape;
}
export function sampleBeta(alpha: number, beta: number, dependencies: BanditDependencies): number {
  if (!(alpha > 0) || !(beta > 0)) throw new RangeError("Beta parameters must be positive.");
  const a = sampleGamma(alpha, dependencies); const b = sampleGamma(beta, dependencies); return a + b === 0 ? 0.5 : a / (a + b);
}
export function selectVariantForContext(context: BanditContext, eligibleArms: readonly MutationVariantArm[], state: BanditPolicyState, dependencies: BanditDependencies): VariantSelection {
  const contextKey = encodeContextKey(context); const local = state.contextPosteriors[contextKey] ?? {};
  const holdoutRate = Math.min(0.5, Math.max(0, dependencies.holdoutRate ?? 0));
  if (eligibleArms.length > 1 && holdoutRate > 0 && dependencies.random() < holdoutRate) return { armId: eligibleArms[0].id, contextKey, usedGlobalPrior: false, assignmentMode: "holdout-control" };
  let best: MutationVariantArm | undefined; let bestScore = -1; let bestUsedGlobal = false;
  for (const arm of eligibleArms) {
    const timestamp = dependencies.now();
    const localPosterior = decayPosterior(local[arm.id], timestamp, state.decayFactor);
    const globalPosterior = decayPosterior(state.globalPriors[arm.id], timestamp, state.decayFactor);
    const localPulls = localPosterior ? localPosterior.alpha + localPosterior.beta - 2 : 0;
    const sparseWeight = Math.max(0, (5 - localPulls) / 5);
    const otherAlpha = Math.max(0, (globalPosterior?.alpha ?? 1) - (localPosterior?.alpha ?? 1));
    const otherBeta = Math.max(0, (globalPosterior?.beta ?? 1) - (localPosterior?.beta ?? 1));
    const posterior = localPosterior && sparseWeight > 0 && globalPosterior
      ? { ...localPosterior, alpha: localPosterior.alpha + otherAlpha * sparseWeight, beta: localPosterior.beta + otherBeta * sparseWeight }
      : localPosterior ?? globalPosterior ?? { armId: arm.id, alpha: 1, beta: 1, updatedAt: dependencies.now() };
    const score = sampleBeta(posterior.alpha, posterior.beta, dependencies);
    if (!best || score > bestScore) { best = arm; bestScore = score; bestUsedGlobal = !localPosterior || (localPulls < 5 && Boolean(globalPosterior)); }
  }
  // Empty armId is the documented safe-default result when no verified candidate is eligible.
  if (!best) return { armId: "", contextKey, usedGlobalPrior: false };
  return { armId: best.id, contextKey, usedGlobalPrior: bestUsedGlobal, assignmentMode: "bandit" };
}
export function recordReward(event: RewardEvent, state: BanditPolicyState, dependencies: BanditDependencies): BanditPolicyState {
  if (!Number.isFinite(event.reward) || event.reward < 0 || event.reward > 1) throw new RangeError("Reward must be between 0 and 1.");
  const weight = event.weight === undefined ? 1 : event.weight;
  if (!Number.isFinite(weight) || weight <= 0 || weight > 1) throw new RangeError("Reward weight must be in (0, 1].");
  const timestamp = event.timestamp ?? dependencies.now(); const key = encodeContextKey(event.context); const context = { ...(state.contextPosteriors[key] ?? {}) };
  const update = (previous: ArmPosterior | undefined): ArmPosterior => {
    const base = decayPosterior(previous ?? { armId: event.armId, alpha: 1, beta: 1, updatedAt: timestamp }, timestamp, state.decayFactor)!;
    const factor = Math.pow(state.decayFactor, Math.max(0, timestamp - (previous?.updatedAt ?? timestamp)) / DECAY_UNIT_MS);
    const reverseTentativeMiss = Boolean(event.upgradeFromBounce && event.reward === 1);
    return { armId: event.armId, alpha: Math.max(1e-6, base.alpha + event.reward * weight), beta: Math.max(1e-6, (reverseTentativeMiss ? Math.max(1, base.beta - factor * weight) : base.beta) + (1 - event.reward) * weight), updatedAt: timestamp };
  };
  context[event.armId] = update(context[event.armId]);
  return { ...state, globalPriors: { ...state.globalPriors, [event.armId]: update(state.globalPriors[event.armId]) }, contextPosteriors: { ...state.contextPosteriors, [key]: context } };
}
