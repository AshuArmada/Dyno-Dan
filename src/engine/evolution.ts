import { encodeContextKey, type BanditPolicyState } from "./bandit";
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
  const unlockedMovables = input.ast.sections.filter(s => !s.locked && s.id !== input.ast.primaryCtaId && s.kind !== "cta").map(s => s.id);
  for (const gene of candidates) {
    if (genes.length >= desired) break;
    if (gene === "sectionOrder") {
      const positions = child.sectionOrder.map((id, index) => ({ id, index })).filter(item => unlockedMovables.includes(item.id));
      if (positions.length >= 2) { const pair = choose(positions, random)!; const other = choose(positions.filter(p => p.index !== pair.index), random)!; [child.sectionOrder[pair.index], child.sectionOrder[other.index]] = [child.sectionOrder[other.index], child.sectionOrder[pair.index]]; genes.push(gene); }
    } else if (gene === "layoutMode") { const constrained = input.environment.performanceTier === "constrained" || input.environment.context.network === "slow" || input.environment.surgeMode; child.layoutMode = choose(layouts.filter(value => value !== child.layoutMode && (!constrained || value !== "parallax-showcase")), random) ?? child.layoutMode; genes.push(gene); }
    else if (gene === "collapsedIds") {
      const eligible = input.ast.sections.filter(s => !s.locked && !s.required && s.id !== input.ast.primaryCtaId && s.kind !== "cta");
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
    const weakest = input.arms.map((arm, index) => ({ arm, index, posterior: input.policy.contextPosteriors[contextKey]?.[arm.id] ?? input.policy.globalPriors[arm.id] })).filter(item => item.index > 0 && item.posterior && item.posterior.alpha + item.posterior.beta - 2 >= MIN_PULLS_BEFORE_PRUNE).sort((a, b) => posteriorMean(a.arm, input.policy, contextKey) - posteriorMean(b.arm, input.policy, contextKey) || a.index - b.index)[0];
    if (weakest) prunedArmIds.push(weakest.arm.id);
  }
  return { childArm: proposed, parentArmId: safeParent.id, mutatedGenes: genes, verification, admitted, prunedArmIds };
}
