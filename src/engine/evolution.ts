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
const MIN_PULLS_BEFORE_PRUNE = 30;
const logGamma = (z: number): number => { const c = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7]; if (z < 0.5) return Math.log(Math.PI) - Math.log(Math.sin(Math.PI * z)) - logGamma(1 - z); let x = 0.9999999999998099; const n = z - 1; for (let i = 0; i < c.length; i++) x += c[i] / (n + i + 1); const t = n + c.length - 0.5; return 0.5 * Math.log(2 * Math.PI) + (n + 0.5) * Math.log(t) - t + Math.log(x); };
function betaFraction(a: number, b: number, x: number): number { const qab = a + b, qap = a + 1, qam = a - 1; let c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d; for (let m = 1; m <= 200; m++) { const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; h *= d * c; aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; const delta = d * c; h *= delta; if (Math.abs(delta - 1) < 3e-12) break; } return h; }
function betaCdf(x: number, a: number, b: number): number { if (x <= 0) return 0; if (x >= 1) return 1; const factor = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log1p(-x)); return x < (a + 1) / (a + b + 2) ? factor * betaFraction(a, b, x) / a : 1 - factor * betaFraction(b, a, 1 - x) / b; }
function betaQuantile(probability: number, a: number, b: number): number { let low = 0, high = 1; for (let i = 0; i < 60; i++) { const middle = (low + high) / 2; if (betaCdf(middle, a, b) < probability) low = middle; else high = middle; } return (low + high) / 2; }
function credibleBounds(posterior: ArmPosterior): { lower95: number; upper95: number } { return { lower95: betaQuantile(0.025, posterior.alpha, posterior.beta), upper95: betaQuantile(0.975, posterior.alpha, posterior.beta) }; }
const choose = <T,>(items: readonly T[], random: () => number): T | undefined => items.length ? items[Math.min(items.length - 1, Math.floor(Math.max(0, Math.min(0.999999999, random())) * items.length))] : undefined;
const posteriorMean = (arm: MutationVariantArm, policy: BanditPolicyState, contextKey: string): number => { const p = policy.contextPosteriors[contextKey]?.[arm.id] ?? policy.globalPriors[arm.id]; return p ? p.alpha / (p.alpha + p.beta) : 0.5; };
function structuralKey(arm: MutationVariantArm): string { return JSON.stringify({ layoutMode: arm.layoutMode, sectionOrder: arm.sectionOrder, collapsedIds: [...arm.collapsedIds].sort(), ctaPlacement: arm.ctaPlacement, themePalette: arm.themePalette, density: arm.density, motionTier: arm.motionTier, copyOverrides: arm.copyOverrides ?? {} }); }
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
  const maxPoolSize = input.maxPoolSize ?? 8; const prunedArmIds: string[] = [];
  if (input.arms.length >= maxPoolSize) {
    const pruneNow = now();
    const mature = input.arms.map((arm, index) => {
      const raw = input.policy.contextPosteriors[contextKey]?.[arm.id] ?? input.policy.globalPriors[arm.id];
      const posterior = decayPosterior(raw, pruneNow, input.policy.decayFactor);
      return { arm, index, posterior, bounds: posterior ? credibleBounds(posterior) : undefined, pulls: posterior ? posterior.alpha + posterior.beta - 2 : 0 };
    }).filter(item => item.index > 0 && item.posterior && item.bounds && item.pulls + 1e-3 >= MIN_PULLS_BEFORE_PRUNE);
    const weakest = mature.sort((a, b) => a.bounds!.upper95 - b.bounds!.upper95 || a.index - b.index)[0];
    if (weakest) {
      const otherMature = mature.filter(item => item.arm.id !== weakest.arm.id);
      const matureLeader = otherMature.sort((a, b) => b.bounds!.lower95 - a.bounds!.lower95)[0];
      if (matureLeader ? weakest.bounds!.upper95 < matureLeader.bounds!.lower95 : weakest.bounds!.upper95 < 0.25) prunedArmIds.push(weakest.arm.id);
    }
  }
  return { childArm: proposed, parentArmId: safeParent.id, mutatedGenes: genes, verification, admitted, prunedArmIds };
}
