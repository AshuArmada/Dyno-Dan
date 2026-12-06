import { BUILTIN_TARGETS, type TargetSiteAST } from "./siteAst";
import type { BanditContext, BanditPolicyState } from "./bandit";
import { verifyCandidateArm } from "./verification";
import { contrastRatio } from "./contrast";

export type LayoutMode = "split-hero" | "compact-stack" | "two-col-fast" | "parallax-showcase";
export type CtaPlacement = "hero" | "sticky-bottom" | "full-width-fast";
export type MotionTier = "full-parallax" | "reduced-motion" | "static-lite";
export type DensityTier = "compact" | "comfortable" | "spacious";
export const LAYOUT_MODES = ["split-hero", "compact-stack", "two-col-fast", "parallax-showcase"] as const;
export const CTA_PLACEMENTS = ["hero", "sticky-bottom", "full-width-fast"] as const;
export const MOTION_TIERS = ["full-parallax", "reduced-motion", "static-lite"] as const;
export const DENSITY_MODES = ["compact", "comfortable", "spacious"] as const;
export type ThemePalette = Readonly<{ background: string; foreground: string; accent: string; ctaBackground: string; ctaForeground: string }>;
export interface MutationVariantArm { id: string; layoutMode: LayoutMode; sectionOrder: string[]; collapsedIds: string[]; ctaPlacement: CtaPlacement; themePalette: ThemePalette; density: DensityTier; motionTier: MotionTier; copyOverrides?: Readonly<Record<string, string>> }
export function resolvePaletteContrast(palette: ThemePalette): { foreground: number | null; accent: number | null; cta: number | null; passes: boolean } {
  const foreground = contrastRatio(palette.foreground, palette.background);
  const accent = contrastRatio(palette.accent, palette.background);
  const cta = contrastRatio(palette.ctaForeground, palette.ctaBackground);
  return { foreground, accent, cta, passes: (foreground ?? 0) >= 4.5 && (accent ?? 0) >= 3 && (cta ?? 0) >= 4.5 };
}
const SAFE_KEYS = (value: Record<string, unknown>) => Object.keys(value).every(key => !["__proto__", "constructor", "prototype"].includes(key));
const safeRecord = (value: object): boolean => { const prototype = Object.getPrototypeOf(value); return prototype === null || prototype === Object.prototype; };
const paletteKeys = ["background", "foreground", "accent", "ctaBackground", "ctaForeground"] as const;
export function isValidThemePalette(value: unknown): value is ThemePalette {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return safeRecord(item) && SAFE_KEYS(item) && Object.keys(item).length === paletteKeys.length && paletteKeys.every(key => typeof item[key] === "string" && /^#(?:[\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(item[key] as string));
}
export function isValidMutationArmShape(value: unknown): value is MutationVariantArm {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const arm = value as Record<string, unknown>;
  const armKeys = Object.keys(arm);
  if (!safeRecord(arm) || !SAFE_KEYS(arm) || armKeys.some(key => !["id", "layoutMode", "sectionOrder", "collapsedIds", "ctaPlacement", "themePalette", "density", "motionTier", "copyOverrides"].includes(key)) || typeof arm.id !== "string" || !/^(?!__proto__$|constructor$|prototype$)[\w.-]{1,120}$/.test(arm.id) || !LAYOUT_MODES.includes(arm.layoutMode as LayoutMode) || !CTA_PLACEMENTS.includes(arm.ctaPlacement as CtaPlacement) || !MOTION_TIERS.includes(arm.motionTier as MotionTier) || !DENSITY_MODES.includes(arm.density as MutationVariantArm["density"]) || !isValidThemePalette(arm.themePalette)) return false;
  const safeIds = (value: unknown): value is string[] => Array.isArray(value) && value.every(id => typeof id === "string" && /^(?!__proto__$|constructor$|prototype$)[\w.-]+$/.test(id));
  if (!safeIds(arm.sectionOrder) || !safeIds(arm.collapsedIds)) return false;
  if (arm.copyOverrides === undefined) return true;
  if (!arm.copyOverrides || typeof arm.copyOverrides !== "object" || Array.isArray(arm.copyOverrides)) return false;
  const copy = arm.copyOverrides as Record<string, unknown>; const entries = Object.entries(copy);
  const urlLike = /(?:https?:\/\/|www\.)|\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\b|\/)|\b(?:\d{1,3}\.){3}\d{1,3}\b/i;
  return safeRecord(copy) && SAFE_KEYS(copy) && entries.length <= 20 && entries.every(([key, text]) => /^[\w.-]+\.(?:heading|text)$/.test(key) && !["__proto__", "constructor", "prototype"].includes(key.slice(0, key.lastIndexOf("."))) && typeof text === "string" && text.length >= 1 && text.length <= 140 && !/[\u0000-\u001f\u007f\u0080-\u009f<>]/.test(text) && !urlLike.test(text));
}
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
  const unlocked = orderedIds.map(id => byId.get(id)!).filter(s => !s.locked && s.kind !== "locked-scene");
  const result: (typeof ast.sections[number] | undefined)[] = new Array(ast.sections.length);
  ast.sections.forEach((s, index) => { if (s.locked || s.kind === "locked-scene") result[index] = { ...s, links: s.links.map(link => ({ ...link })), metadata: s.metadata ? { ...s.metadata } : undefined }; });
  const slots = ast.sections.map((s, i) => s.locked || s.kind === "locked-scene" ? -1 : i).filter(i => i >= 0);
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
/** Synthetic cohort affinity is a deterministic illustrative reward model, not observed visitor behavior. */
export function syntheticContextAffinity(arm: MutationVariantArm, context: BanditContext): number {
  let p = 0.12;
  if (context.device === "mobile" && (arm.layoutMode === "compact-stack" || arm.ctaPlacement === "sticky-bottom")) p += 0.16;
  if (context.network === "slow" && arm.layoutMode === "two-col-fast") p += 0.17;
  if (context.visitorType === "returning" && arm.ctaPlacement === "full-width-fast") p += 0.16;
  if (!context.reducedMotionPref && arm.layoutMode === "parallax-showcase") p += 0.19;
  if (context.region === "DE" && arm.id.includes("proof")) p += 0.09;
  if (context.reducedMotionPref && arm.motionTier === "full-parallax") p -= 0.15;
  return Math.max(0.03, Math.min(0.8, p));
}
export function simulateVisitorCohort(ast: TargetSiteAST, arms: readonly MutationVariantArm[], policyState: BanditPolicyState, count: number, options: CohortSimulationOptions = {}): CohortSimulationResult {
  const sampleCount = Math.max(1, Math.min(500, Math.floor(count)));
  const random = options.random ?? seeded(options.seed ?? 42); const now = options.now ?? (() => 0); const selections: Record<string, number> = {}; const rewards: Record<string, number> = {}; const events: CohortSimulationResult["events"] = []; let state = policyState; let conversions = 0;
  const candidates = arms.filter(a => verifyCandidateArm(ast, a, { context: segments[0], prefersReducedMotion: false, performanceTier: "standard", surgeMode: false }).accepted);
  for (let i = 0; i < sampleCount; i++) {
    const context = options.contexts?.[i % options.contexts.length] ?? segments[i % segments.length];
    const { selectVariantForContext, recordReward } = banditFns;
    const eligible = candidates.filter(a => verifyCandidateArm(ast, a, { context, prefersReducedMotion: context.reducedMotionPref, performanceTier: context.network === "slow" ? "constrained" : "standard", surgeMode: false }).accepted);
    const selected = selectVariantForContext(context, eligible, state, { random, now });
    if (!selected.armId) continue;
    const arm = eligible.find(a => a.id === selected.armId)!; const reward = random() < syntheticContextAffinity(arm, context) ? 1 : 0; conversions += reward;
    selections[arm.id] = (selections[arm.id] ?? 0) + 1; rewards[arm.id] = (rewards[arm.id] ?? 0) + reward;
    events.push({ context, armId: arm.id, reward }); state = recordReward({ context, armId: arm.id, reward, timestamp: now() + i }, state, { random, now: () => now() + i });
  }
  return { selections, rewards, conversionRate: events.length ? conversions / events.length : 0, policyState: state, events };
}
import * as banditFns from "./bandit";
