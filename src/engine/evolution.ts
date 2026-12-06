import { decayPosterior, encodeContextKey, type ArmPosterior, type BanditPolicyState } from "./bandit";
import type { TargetSiteAST } from "./siteAst";
import { resolveEffectiveMotionTier, type MutationVariantArm, type ThemePalette } from "./mutator";
import { verifyCandidateArm, type VerificationEnvironment, type VerificationResult } from "./verification";

export interface EvolutionResult { childArm: MutationVariantArm; parentArmId: string; mutatedGenes: string[]; verification: VerificationResult; admitted: boolean; prunedArmIds: string[] }
export interface EvolutionInput { ast: TargetSiteAST; arms: readonly MutationVariantArm[]; policy: BanditPolicyState; environment: VerificationEnvironment; maxPoolSize?: number; random?: () => number; now?: () => number }
const palettes: readonly ThemePalette[] = [
  { background: "#ffffff", foreground: "#172033", accent: "#2563eb", ctaBackground: "#173b82", ctaForeground: "#ffffff" },
  { background: "#f5f7f2", foreground: "#1c2b24", accent: "#087f5b", ctaBackground: "#14532d", ctaForeground: "#ffffff" },
  { background: "#101827", foreground: "#f8fafc", accent: "#7dd3fc", ctaBackground: "#f8fafc", ctaForeground: "#101827" },
  { background: "#fff7ed", foreground: "#431407", accent: "#c2410c", ctaBackground: "#7c2d12", ctaForeground: "#ffffff" },
];
const layouts = ["split-hero", "compact-stack", "two-col-fast", "parallax-showcase"] as const;
const ctas = ["hero", "sticky-bottom", "full-width-fast"] as const;
const densities = ["compact", "comfortable", "spacious"] as const;
export const MIN_PULLS_BEFORE_PRUNE = 30;
const logGamma = (z: number): number => { const c = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7]; if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z); let x = 0.9999999999998099; const n = z - 1; for (let i = 0; i < c.length; i++) x += c[i] / (n + i + 1); const t = n + c.length - 0.5; return 0.5 * Math.log(2 * Math.PI) + (n + 0.5) * Math.log(t) - t + Math.log(x); };
function betaFraction(a: number, b: number, x: number): number { const qab = a + b, qap = a + 1, qam = a - 1; let c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d; for (let m = 1; m <= 200; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; h *= d * c; aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; const delta = d * c; h *= delta; if (Math.abs(delta - 1) < 3e-12) break; } return h; }
function betaCdf(x: number, a: number, b: number): number { if (x <= 0) return 0; if (x >= 1) return 1; const factor = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log1p(-x)); return x < (a + 1) / (a + b + 2) ? factor * betaFraction(a, b, x) / a : 1 - factor * betaFraction(b, a, 1 - x) / b; }
function betaQuantile(probability: number, a: number, b: number): number { let low = 0, high = 1; for (let i = 0; i < 60; i++) { const middle = (low + high) / 2; if (betaCdf(middle, a, b) < probability) low = middle; else high = middle; } return (low + high) / 2; }
function credibleBounds(posterior: ArmPosterior): { lower95: number; upper95: number } { return { lower95: betaQuantile(0.025, posterior.alpha, posterior.beta), upper95: betaQuantile(0.975, posterior.alpha, posterior.beta) }; }
const choose = <T,>(items: readonly T[], random: () => number): T | undefined => items.length ? items[Math.min(items.length - 1, Math.floor(Math.max(0, Math.min(0.999999999, random())) * items.length))] : undefined;
const posteriorMean = (arm: MutationVariantArm, policy: BanditPolicyState, contextKey: string): number => { const p = policy.contextPosteriors[contextKey]?.[arm.id] ?? policy.globalPriors[arm.id]; return p ? p.alpha / (p.alpha + p.beta) : 0.5; };
function structuralKey(arm: MutationVariantArm): string { return JSON.stringify({ layoutMode: arm.layoutMode, sectionOrder: arm.sectionOrder, collapsedIds: [...arm.collapsedIds].sort(), ctaPlacement: arm.ctaPlacement, themePalette: arm.themePalette, density: arm.density, motionTier: arm.motionTier, copyOverrides: arm.copyOverrides ?? {} }); }

export function computeWarmStartPrior(candidateArm: MutationVariantArm, existingArms: readonly MutationVariantArm[], policy: BanditPolicyState, now = Date.now(), contextKey?: string): ArmPosterior {
  let weightSum = 0, successWeight = 0;
  for (const arm of existingArms) {
    const traits = ["layoutMode", "ctaPlacement", "density", "motionTier"] as const;
    const matches = traits.reduce((count, trait) => count + Number(candidateArm[trait] === arm[trait]), 0);
    const similarity = Math.pow(matches / 4, 2);
    const local = contextKey ? decayPosterior(policy.contextPosteriors[contextKey]?.[arm.id], now, policy.decayFactor) : undefined;
    const localPulls = local ? Math.max(0, local.alpha + local.beta - 2) : 0;
    const posterior = localPulls > 0 ? local : decayPosterior(policy.globalPriors[arm.id], now, policy.decayFactor);
    const pulls = posterior ? Math.min(20, Math.max(0, posterior.alpha + posterior.beta - 2)) : 0;
    const weight = similarity * pulls;
    if (weight <= 0 || !posterior) continue;
    weightSum += weight;
    successWeight += weight * ((posterior.alpha - 1) / Math.max(1e-12, posterior.alpha + posterior.beta - 2));
  }
  if (weightSum <= 0) return { armId: candidateArm.id, alpha: 1, beta: 1, updatedAt: now };
  const pseudoPulls = Math.min(2, weightSum);
  const rate = Math.max(0, Math.min(1, successWeight / weightSum));
  return { armId: candidateArm.id, alpha: 1 + pseudoPulls * rate, beta: 1 + pseudoPulls * (1 - rate), updatedAt: now };
}

export interface PruneOptions { maxPoolSize?: number; now?: number; contextKey?: string }
export interface BaselineLiftReport { baselineArmId?: string; bestArmId?: string; baselinePulls: number; bestPulls: number; baselineRate: number; bestRate: number; absoluteLiftPp: number; relativeLiftPct: number; zScore: number; pValue: number; confident95: boolean; summary: string }
export function computeBaselineLiftReport(arms: readonly MutationVariantArm[], policy: BanditPolicyState, options: { baselineArmId?: string; now?: number; contextKey?: string } = {}): BaselineLiftReport {
  const baselineArmId = options.baselineArmId ?? arms[0]?.id;
  const now = options.now ?? Date.now();
  const stats = (id: string) => {
    const posterior = decayPosterior(options.contextKey ? policy.contextPosteriors[options.contextKey]?.[id] ?? policy.globalPriors[id] : policy.globalPriors[id], now, policy.decayFactor);
    const pulls = Math.max(0, (posterior?.alpha ?? 1) + (posterior?.beta ?? 1) - 2);
    const conversions = Math.max(0, (posterior?.alpha ?? 1) - 1);
    return { pulls, conversions, rate: pulls > 0 ? conversions / pulls : 0.5 };
  };
  const base = baselineArmId ? stats(baselineArmId) : { pulls: 0, conversions: 0, rate: 0.5 };
  const contenders = arms.filter(arm => arm.id !== baselineArmId).map(arm => ({ id: arm.id, ...stats(arm.id) })).sort((a, b) => b.rate - a.rate || b.pulls - a.pulls || a.id.localeCompare(b.id));
  const best = contenders[0];
  if (!best) return { ...(baselineArmId ? { baselineArmId } : {}), baselinePulls: base.pulls, bestPulls: 0, baselineRate: base.rate, bestRate: base.rate, absoluteLiftPp: 0, relativeLiftPct: 0, zScore: 0, pValue: 1, confident95: false, summary: "Add a treatment arm to compare it with the baseline." };
  const absoluteLiftPp = (best.rate - base.rate) * 100;
  const relativeLiftPct = base.rate > 0 ? ((best.rate - base.rate) / base.rate) * 100 : best.rate > 0 ? Infinity : 0;
  const pooled = base.pulls + best.pulls > 0 ? (base.conversions + best.conversions) / (base.pulls + best.pulls) : 0;
  const standardError = Math.sqrt(pooled * (1 - pooled) * (1 / Math.max(1, base.pulls) + 1 / Math.max(1, best.pulls)));
  const zScore = standardError > 0 ? (best.rate - base.rate) / standardError : 0;
  const pValue = Math.min(1, 2 * (1 - normalCdf(Math.abs(zScore))));
  const confident95 = pValue < 0.05 && base.pulls >= 10 && best.pulls >= 10;
  const direction = absoluteLiftPp >= 0 ? "ahead of" : "behind";
  const summary = confident95 ? `${best.id} is significantly ${direction} ${baselineArmId} by ${Math.abs(absoluteLiftPp).toFixed(1)} percentage points (two-proportion p=${pValue.toFixed(3)}).` : `${best.id} is ${direction} ${baselineArmId} by ${Math.abs(absoluteLiftPp).toFixed(1)} percentage points; more data is needed for a confident 95% result.`;
  return { ...(baselineArmId ? { baselineArmId } : {}), bestArmId: best.id, baselinePulls: base.pulls, bestPulls: best.pulls, baselineRate: base.rate, bestRate: best.rate, absoluteLiftPp, relativeLiftPct, zScore, pValue, confident95, summary };
}
function normalCdf(value: number): number { const x = Math.abs(value) / Math.sqrt(2); const t = 1 / (1 + 0.3275911 * x); const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return 0.5 * (1 + Math.sign(value) * erf); }
export function selectDominatedPruneIds(arms: readonly MutationVariantArm[], policy: BanditPolicyState, options: PruneOptions = {}): string[] {
  const maxPoolSize = options.maxPoolSize ?? 8;
  if (arms.length < maxPoolSize) return [];
  const now = options.now ?? Date.now();
  const mature = arms.map((arm, index) => {
    const local = options.contextKey ? decayPosterior(policy.contextPosteriors[options.contextKey]?.[arm.id], now, policy.decayFactor) : undefined;
    const localPulls = local ? local.alpha + local.beta - 2 : 0;
    const raw = localPulls > 0 ? local : policy.globalPriors[arm.id];
    const posterior = decayPosterior(raw, now, policy.decayFactor);
    return { arm, index, posterior, bounds: posterior ? credibleBounds(posterior) : undefined, pulls: posterior ? posterior.alpha + posterior.beta - 2 : 0 };
  }).filter(item => item.index > 0 && item.posterior && item.bounds && item.pulls + 1e-3 >= MIN_PULLS_BEFORE_PRUNE);
  const weakest = mature.sort((a, b) => a.bounds!.upper95 - b.bounds!.upper95 || a.index - b.index)[0];
  if (!weakest) return [];
  const matureLeader = mature.filter(item => item.arm.id !== weakest.arm.id).sort((a, b) => b.bounds!.lower95 - a.bounds!.lower95)[0];
  return (matureLeader ? weakest.bounds!.upper95 < matureLeader.bounds!.lower95 : weakest.bounds!.upper95 < 0.25) ? [weakest.arm.id] : [];
}

export interface ContextPowerAssessment { status: "significant-winner" | "exploring" | "insufficient-data"; pullsRemaining: number; totalPulls: number; bestArmId?: string; runnerUpArmId?: string; summary: string }
export function assessContextPower(posteriors: Readonly<Record<string, ArmPosterior>>, options: { minPulls?: number; now?: number; decayFactor?: number } = {}): ContextPowerAssessment {
  const minPulls = Math.max(1, options.minPulls ?? MIN_PULLS_BEFORE_PRUNE); const now = options.now ?? Date.now(); const decayFactor = options.decayFactor ?? 1;
  const ranked = Object.values(posteriors).map(posterior => { const p = decayPosterior(posterior, now, decayFactor)!; return { id: posterior.armId, pulls: Math.max(0, p.alpha + p.beta - 2), rate: p.alpha / (p.alpha + p.beta), ...credibleBounds(p) }; }).sort((a, b) => b.rate - a.rate || b.pulls - a.pulls || a.id.localeCompare(b.id));
  const totalPulls = ranked.reduce((sum, item) => sum + item.pulls, 0); const contenders = ranked.filter(item => item.pulls >= minPulls); const leader = contenders[0]; const runnerUp = contenders[1];
  if (leader && runnerUp) { const significant = leader.lower95 > runnerUp.upper95; return { status: significant ? "significant-winner" : "exploring", pullsRemaining: 0, totalPulls, bestArmId: leader.id, runnerUpArmId: runnerUp.id, summary: significant ? `${leader.id} leads with statistically separated 95% credible intervals.` : `Top contenders ${leader.id} and ${runnerUp.id} still have overlapping 95% credible intervals.` }; }
  const pullsRemaining = ranked.length < 2 ? Math.ceil(Math.max(0, minPulls - (ranked[0]?.pulls ?? 0))) : Math.ceil(ranked.slice(0, 2).reduce((sum, item) => sum + Math.max(0, minPulls - item.pulls), 0));
  return { status: "insufficient-data", pullsRemaining, totalPulls, ...(ranked[0] ? { bestArmId: ranked[0].id } : {}), ...(ranked[1] ? { runnerUpArmId: ranked[1].id } : {}), summary: `Collect about ${pullsRemaining} more visits for the top arms to reach ${minPulls} pulls each.` };
}

export interface TelemetryDigest {
  laggingContexts: { contextKey: string; pulls: number; bestRate: number }[];
  topArms: { armId: string; pulls: number; winRate: number }[];
  winningTraits: Partial<Record<"layoutMode" | "ctaPlacement" | "density" | "motionTier", string>>;
  avoidPatterns: { armId: string; pulls: number; winRate: number; traits: Partial<Record<"layoutMode" | "ctaPlacement" | "density" | "motionTier", string>> }[];
}
export interface TelemetryDigestOptions { now?: number; avoidArmIds?: readonly string[] }
export function buildTelemetryDigest(policy: BanditPolicyState, arms: readonly MutationVariantArm[], options: TelemetryDigestOptions = {}): TelemetryDigest {
  const now = options.now ?? Date.now();
  const stats = (posterior: ArmPosterior | undefined) => { const p = decayPosterior(posterior, now, policy.decayFactor); const pulls = p ? Math.max(0, p.alpha + p.beta - 2) : 0; return { pulls, rate: pulls ? (p!.alpha - 1) / pulls : 0.5 }; };
  const armStats = arms.map(arm => ({ arm, ...stats(policy.globalPriors[arm.id]) }));
  const topArms = [...armStats].sort((a, b) => b.rate - a.rate || b.pulls - a.pulls).slice(0, 3).map(({ arm, pulls, rate }) => ({ armId: arm.id, pulls, winRate: rate }));
  const laggingContexts = Object.entries(policy.contextPosteriors).map(([contextKey, row]) => {
    const values = arms.map(arm => stats(row[arm.id])).filter(item => item.pulls > 0);
    return { contextKey, pulls: values.reduce((sum, item) => sum + item.pulls, 0), bestRate: values.length ? Math.max(...values.map(item => item.rate)) : 0.5 };
  }).filter(item => item.pulls >= 2).sort((a, b) => a.bestRate - b.bestRate || b.pulls - a.pulls).slice(0, 3);
  const genes = ["layoutMode", "ctaPlacement", "density", "motionTier"] as const;
  const winningTraits: TelemetryDigest["winningTraits"] = {};
  for (const gene of genes) {
    const totals = new Map<string, { wins: number; pulls: number }>();
    for (const { arm, pulls, rate } of armStats) { if (!pulls) continue; const value = arm[gene]; const item = totals.get(value) ?? { wins: 0, pulls: 0 }; item.wins += pulls * rate; item.pulls += pulls; totals.set(value, item); }
    const winner = [...totals.entries()].sort((a, b) => b[1].wins / b[1].pulls - a[1].wins / a[1].pulls)[0];
    if (winner) winningTraits[gene] = winner[0];
  }
  const avoid = new Set(options.avoidArmIds ?? []);
  const avoidPatterns = armStats.filter(item => (item.pulls >= 5 && item.rate < 0.25) || avoid.has(item.arm.id)).map(({ arm, pulls, rate }) => ({ armId: arm.id, pulls, winRate: rate, traits: Object.fromEntries(genes.map(gene => [gene, arm[gene]])) }));
  return { laggingContexts, topArms, winningTraits, avoidPatterns };
}

export interface AdmissionInput { arms: readonly MutationVariantArm[]; policy: BanditPolicyState; candidates: readonly MutationVariantArm[]; maxPoolSize?: number; now?: number; contextKey?: string }
export interface AdmissionResult { arms: MutationVariantArm[]; policy: BanditPolicyState; admittedArmIds: string[]; prunedArmIds: string[] }
export function admitVerifiedArms(input: AdmissionInput): AdmissionResult {
  const now = input.now ?? Date.now(); const maxPoolSize = input.maxPoolSize ?? 8;
  let arms = [...input.arms]; let policy = input.policy; const admittedArmIds: string[] = []; const pruned = new Set<string>(); const seen = new Set(arms.map(arm => arm.id));
  const clean = (ids: Set<string>) => {
    const globalPriors = Object.assign(Object.create(null) as Record<string, ArmPosterior>, policy.globalPriors);
    for (const id of ids) delete globalPriors[id];
    const contextPosteriors = Object.create(null) as Record<string, Record<string, ArmPosterior>>;
    for (const [key, row] of Object.entries(policy.contextPosteriors)) { const safeRow = Object.assign(Object.create(null) as Record<string, ArmPosterior>, row); for (const id of ids) delete safeRow[id]; contextPosteriors[key] = safeRow; }
    policy = { ...policy, globalPriors, contextPosteriors };
  };
  for (const candidate of input.candidates) {
    if (seen.has(candidate.id)) continue;
    if (arms.length >= maxPoolSize) {
      const ids = selectDominatedPruneIds(arms, policy, { maxPoolSize, now, contextKey: input.contextKey });
      if (!ids.length) continue;
      const removed = new Set(ids); ids.forEach(id => pruned.add(id)); arms = arms.filter(arm => !removed.has(arm.id)); clean(removed);
    }
    const prior = computeWarmStartPrior(candidate, arms, policy, now, input.contextKey);
    arms.push(candidate); seen.add(candidate.id); admittedArmIds.push(candidate.id);
    const globalPriors = Object.assign(Object.create(null) as Record<string, ArmPosterior>, policy.globalPriors, { [candidate.id]: prior });
    policy = { ...policy, globalPriors };
  }
  return { arms, policy, admittedArmIds, prunedArmIds: [...pruned] };
}
export function evolveVariantGeneration(input: EvolutionInput): EvolutionResult {
  const random = input.random ?? Math.random; const now = input.now ?? Date.now;
  const contextKey = encodeContextKey(input.environment.context);
  const ranked = input.arms.map((arm, index) => ({ arm, index })).filter(({ arm }) => verifyCandidateArm(input.ast, arm, input.environment).accepted).map(({ arm, index }) => ({ arm, index, score: posteriorMean(arm, input.policy, contextKey) })).sort((a, b) => b.score - a.score || a.index - b.index);
  const bestScore = ranked[0]?.score ?? 0.5; const tied = ranked.filter(entry => entry.score === bestScore);
  const parent = choose(tied.map(entry => entry.arm), random) ?? input.arms[0];
  const safeParent = parent ?? { id: `${input.ast.siteId}-baseline`, layoutMode: "split-hero" as const, sectionOrder: input.ast.sections.map(s => s.id), collapsedIds: [], ctaPlacement: "hero" as const, themePalette: palettes[0], density: "comfortable" as const, motionTier: "static-lite" as const };
  const child: MutationVariantArm = { ...safeParent, sectionOrder: [...safeParent.sectionOrder], collapsedIds: [...safeParent.collapsedIds], themePalette: { ...safeParent.themePalette } };
  const genes: string[] = []; const candidates = ["sectionOrder", "layoutMode", "collapsedIds", "ctaPlacement", "density", "themePalette"];
  // Shuffle genes with the injected PRNG, then apply exactly two or three independent gene changes.
  for (let i = candidates.length - 1; i > 0; i--) { const j = Math.floor(Math.max(0, Math.min(0.999999999, random())) * (i + 1)); [candidates[i], candidates[j]] = [candidates[j], candidates[i]]; }
  const desired = 2 + Math.floor(Math.max(0, Math.min(0.999999999, random())) * 2);
  const unlockedMovables = input.ast.sections.filter(s => !s.locked && s.kind !== "locked-scene" && s.id !== input.ast.primaryCtaId && s.kind !== "cta").map(s => s.id);
  for (const gene of candidates) {
    if (genes.length >= desired) break;
    if (gene === "sectionOrder") {
      const positions = child.sectionOrder.map((id, index) => ({ id, index })).filter(item => unlockedMovables.includes(item.id));
      if (positions.length >= 2) { const pair = choose(positions, random)!; const other = choose(positions.filter(p => p.index !== pair.index), random)!; [child.sectionOrder[pair.index], child.sectionOrder[other.index]] = [child.sectionOrder[other.index], child.sectionOrder[pair.index]]; genes.push(gene); }
    } else if (gene === "layoutMode") { const constrained = input.environment.performanceTier === "constrained" || input.environment.context.network === "slow" || input.environment.surgeMode; child.layoutMode = choose(layouts.filter(value => value !== child.layoutMode && (!constrained || value !== "parallax-showcase")), random) ?? child.layoutMode; genes.push(gene); }
    else if (gene === "collapsedIds") {
      const eligible = input.ast.sections.filter(s => !s.locked && s.kind !== "locked-scene" && !s.required && s.id !== input.ast.primaryCtaId && s.kind !== "cta");
      const section = choose(eligible, random); if (section) { child.collapsedIds = child.collapsedIds.includes(section.id) ? child.collapsedIds.filter(id => id !== section.id) : [...child.collapsedIds, section.id]; genes.push(gene); }
    } else if (gene === "ctaPlacement") { child.ctaPlacement = choose(ctas.filter(value => value !== child.ctaPlacement), random)!; genes.push(gene); }
    else if (gene === "density") { child.density = choose(densities.filter(value => value !== child.density), random)!; genes.push(gene); }
    else { child.themePalette = { ...(choose(palettes.filter(value => JSON.stringify(value) !== JSON.stringify(child.themePalette)), random) ?? palettes[0]) }; genes.push(gene); }
  }
  child.motionTier = resolveEffectiveMotionTier(child.motionTier, input.environment);
  const stamp = Math.max(0, Math.floor(now())); const id = `${safeParent.id}-evolved-${stamp}-${Math.floor(random() * 1_000_000).toString(36)}`;
  const proposed: MutationVariantArm = { ...child, id };
  const verification = verifyCandidateArm(input.ast, proposed, input.environment);
  const duplicate = input.arms.some(arm => structuralKey(arm) === structuralKey(proposed));
  const admitted = verification.accepted && !duplicate && genes.length >= 2;
  const prunedArmIds = selectDominatedPruneIds(input.arms, input.policy, { maxPoolSize: input.maxPoolSize ?? 8, now: now(), contextKey });
  return { childArm: proposed, parentArmId: safeParent.id, mutatedGenes: genes, verification, admitted, prunedArmIds };
}
