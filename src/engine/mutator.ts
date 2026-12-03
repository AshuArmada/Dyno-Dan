import { BUILTIN_TARGETS, type TargetSiteAST } from "./siteAst";
import type { BanditContext, BanditPolicyState } from "./bandit";

export type LayoutMode = "split-hero" | "compact-stack" | "two-col-fast" | "parallax-showcase";
export type CtaPlacement = "hero" | "sticky-bottom" | "full-width-fast";
export type MotionTier = "full-parallax" | "reduced-motion" | "static-lite";
export type ThemePalette = Readonly<{ background: string; foreground: string; accent: string; ctaBackground: string; ctaForeground: string }>;
export interface MutationVariantArm { id: string; layoutMode: LayoutMode; sectionOrder: string[]; collapsedIds: string[]; ctaPlacement: CtaPlacement; themePalette: ThemePalette; density: "compact" | "comfortable" | "spacious"; motionTier: MotionTier; copyOverrides?: Readonly<Record<string, string>> }
export type BuiltinArmCatalog = Readonly<Record<string, readonly MutationVariantArm[]>>;
export interface MotionEnvironment { context?: Pick<BanditContext, "network" | "reducedMotionPref">; prefersReducedMotion?: boolean; performanceTier?: "standard" | "constrained"; surgeMode?: boolean; network?: "fast" | "slow" }
export function resolveEffectiveMotionTier(requested: MotionTier, env: MotionEnvironment): MotionTier {
  const reduced = env.prefersReducedMotion ?? env.context?.reducedMotionPref ?? false;
  if (reduced) return "static-lite";
  if (requested === "full-parallax" && (env.network === "slow" || env.context?.network === "slow" || env.performanceTier === "constrained" || env.surgeMode)) return "reduced-motion";
  if (env.performanceTier === "constrained" || env.surgeMode) return "static-lite";
  return requested;
}
const palette: ThemePalette = { background: "#ffffff", foreground: "#172033", accent: "#2563eb", ctaBackground: "#173b82", ctaForeground: "#ffffff" };
const dark: ThemePalette = { background: "#111827", foreground: "#f9fafb", accent: "#93c5fd", ctaBackground: "#f9fafb", ctaForeground: "#111827" };
const mk = (id: string, ast: TargetSiteAST, tweaks: Partial<MutationVariantArm> = {}): MutationVariantArm => ({ id, layoutMode: "split-hero", sectionOrder: ast.sections.map(s => s.id), collapsedIds: [], ctaPlacement: "hero", themePalette: palette, density: "comfortable", motionTier: "reduced-motion", ...tweaks });
export const BUILTIN_ARM_CATALOG: BuiltinArmCatalog = {
  "cloud-saas": [mk("saas-balanced", BUILTIN_TARGETS["cloud-saas"]), mk("dark-split-proof-first", BUILTIN_TARGETS["cloud-saas"], { id: "dark-split-proof-first", themePalette: dark, sectionOrder: ["saas-hero", "saas-proof", "saas-features", "saas-pricing", "saas-cta"] }), mk("mobile-compact-sticky-cta", BUILTIN_TARGETS["cloud-saas"], { id: "mobile-compact-sticky-cta", layoutMode: "compact-stack", density: "compact", ctaPlacement: "sticky-bottom", motionTier: "static-lite" }), mk("returning-fast-path", BUILTIN_TARGETS["cloud-saas"], { id: "returning-fast-path", layoutMode: "two-col-fast", ctaPlacement: "full-width-fast", motionTier: "static-lite" })],
  "online-store": [mk("store-product-focus", BUILTIN_TARGETS["online-store"]), mk("store-mobile-sticky", BUILTIN_TARGETS["online-store"], { id: "store-mobile-sticky", layoutMode: "compact-stack", density: "compact", ctaPlacement: "sticky-bottom", motionTier: "static-lite" }), mk("store-proof-first", BUILTIN_TARGETS["online-store"], { id: "store-proof-first", sectionOrder: ["store-hero", "store-proof", "store-gallery", "store-pricing", "store-cta"] })],
  "motion-studio": [mk("studio-balanced", BUILTIN_TARGETS["motion-studio"]), mk("parallax-showcase", BUILTIN_TARGETS["motion-studio"], { id: "parallax-showcase", layoutMode: "parallax-showcase", motionTier: "full-parallax", themePalette: dark }), mk("studio-static-accessible", BUILTIN_TARGETS["motion-studio"], { id: "studio-static-accessible", layoutMode: "two-col-fast", motionTier: "static-lite" })],
};

/** Compiles an arm into a fresh AST and preserves locked section identity and position. */
export function compileMutatedAST(ast: TargetSiteAST, arm: MutationVariantArm, _env: MotionEnvironment = {}): TargetSiteAST {
  const byId = new Map(ast.sections.map(s => [s.id, s])); const orderedIds = arm.sectionOrder.filter((id, i, all) => byId.has(id) && all.indexOf(id) === i);
  for (const s of ast.sections) if (!orderedIds.includes(s.id)) orderedIds.push(s.id);
  const unlocked = orderedIds.map(id => byId.get(id)!).filter(s => !s.locked);
  const result: (typeof ast.sections[number] | undefined)[] = new Array(ast.sections.length);
  ast.sections.forEach((s, index) => { if (s.locked) result[index] = { ...s, links: s.links.map(link => ({ ...link })), metadata: s.metadata ? { ...s.metadata } : undefined }; });
  const slots = ast.sections.map((s, i) => s.locked ? -1 : i).filter(i => i >= 0);
  unlocked.forEach((s, n) => { const i = slots[n]; result[i] = { ...s, order: i, heading: arm.copyOverrides?.[`${s.id}.heading`] ?? s.heading, text: arm.copyOverrides?.[`${s.id}.text`] ?? s.text, links: s.links.map(link => ({ ...link })), metadata: { ...s.metadata, ...(arm.collapsedIds.includes(s.id) ? { collapsed: true } : {}) } }; });
  return { ...ast, sections: result.filter((s): s is NonNullable<typeof s> => !!s).map((s, i) => ({ ...s, order: i })) };
}

export interface CohortSimulationOptions { seed?: number; now?: () => number; random?: () => number; contexts?: readonly BanditContext[] }
export interface CohortSimulationResult { selections: Record<string, number>; rewards: Record<string, number>; conversionRate: number; policyState: BanditPolicyState; events: { context: BanditContext; armId: string; reward: number }[] }
function seeded(seed: number): () => number { let state = seed >>> 0; return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; }; }
const segments: BanditContext[] = [
  { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false },
  { region: "IN", device: "mobile", timeBucket: "day", visitorType: "new", network: "slow", reducedMotionPref: false },
  { region: "DE", device: "desktop", timeBucket: "day", visitorType: "returning", network: "fast", reducedMotionPref: false },
  { region: "JP", device: "mobile", timeBucket: "night", visitorType: "returning", network: "fast", reducedMotionPref: true },
];
function affinity(arm: MutationVariantArm, context: BanditContext): number {
  let p = 0.12;
  if (context.device === "mobile" && (arm.layoutMode === "compact-stack" || arm.ctaPlacement === "sticky-bottom")) p += 0.16;
  if (context.network === "slow" && arm.layoutMode === "two-col-fast") p += 0.17;
  if (context.visitorType === "returning" && arm.ctaPlacement === "full-width-fast") p += 0.16;
  if (!context.reducedMotionPref && arm.layoutMode === "parallax-showcase") p += 0.19;
  if (context.region === "DE" && arm.id.includes("proof")) p += 0.09;
  if (context.reducedMotionPref && arm.motionTier === "full-parallax") p -= 0.15;
  return Math.max(0.03, Math.min(0.8, p));
}
export function simulateVisitorCohort(ast: TargetSiteAST, arms: readonly MutationVariantArm[], policyState: BanditPolicyState, count: 50 | 200, options: CohortSimulationOptions = {}): CohortSimulationResult {
  const random = options.random ?? seeded(options.seed ?? 42); const now = options.now ?? (() => 0); const selections: Record<string, number> = {}; const rewards: Record<string, number> = {}; const events: CohortSimulationResult["events"] = []; let state = policyState; let conversions = 0;
  const candidates = arms.filter(a => a.sectionOrder.every(id => ast.sections.some(s => s.id === id)) && ast.sections.some(s => s.id === ast.primaryCtaId));
  for (let i = 0; i < count; i++) {
    const context = options.contexts?.[i % options.contexts.length] ?? segments[i % segments.length];
    const { selectVariantForContext, recordReward } = banditFns;
    const selected = selectVariantForContext(context, candidates, state, { random, now });
    if (!selected.armId) continue;
    const arm = candidates.find(a => a.id === selected.armId)!; const reward = random() < affinity(arm, context) ? 1 : 0; conversions += reward;
    selections[arm.id] = (selections[arm.id] ?? 0) + 1; rewards[arm.id] = (rewards[arm.id] ?? 0) + reward;
    events.push({ context, armId: arm.id, reward }); state = recordReward({ context, armId: arm.id, reward, timestamp: now() + i }, state, { random, now: () => now() + i });
  }
  return { selections, rewards, conversionRate: events.length ? conversions / events.length : 0, policyState: state, events };
}
import * as banditFns from "./bandit";
