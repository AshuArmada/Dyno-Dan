import { contrastRatio } from "./contrast";
import type { BanditContext } from "./bandit";
import { resolveEffectiveMotionTier, type MotionTier, type MutationVariantArm } from "./mutator";
import { isSafeHref, type SectionKind, type TargetSiteAST } from "./siteAst";

export type VerificationCode = "invalid-ast" | "missing-primary-cta" | "unsafe-link" | "insufficient-contrast" | "reduced-motion-violation" | "performance-budget-exceeded" | "invalid-mutation-reference";
export interface VerificationIssue { code: VerificationCode; message: string; sectionId?: string; armId?: string }
export interface VerificationEnvironment { context: BanditContext; prefersReducedMotion: boolean; performanceTier: "standard" | "constrained"; surgeMode: boolean }
export interface VerificationResult { accepted: boolean; issues: VerificationIssue[]; effectiveMotionTier?: MotionTier }
export interface VerificationGate { verify(ast: TargetSiteAST, arm: MutationVariantArm, environment: VerificationEnvironment): VerificationResult }
const kinds: SectionKind[] = ["hero", "features", "proof", "pricing", "gallery", "cta", "locked-scene"];
export function validateAST(ast: TargetSiteAST): VerificationIssue[] {
  const issues: VerificationIssue[] = []; const ids = new Set<string>();
  if (!ast || !Array.isArray(ast.sections) || !ast.siteId || !ast.title || !Number.isFinite(ast.version)) return [{ code: "invalid-ast", message: "AST fields are incomplete or malformed." }];
  for (const section of ast.sections) {
    if (!section.id || ids.has(section.id) || !kinds.includes(section.kind) || !Number.isInteger(section.order) || section.order < 0 || !Array.isArray(section.links)) issues.push({ code: "invalid-ast", message: "Section identity, kind, order, or links are invalid.", sectionId: section.id });
    ids.add(section.id);
    for (const link of section.links) if (!link || typeof link.href !== "string" || !isSafeHref(link.href)) issues.push({ code: "unsafe-link", message: "Section contains an unsafe or malformed link.", sectionId: section.id });
  }
  const cta = ast.sections.find(s => s.id === ast.primaryCtaId);
  if (!cta || cta.kind !== "cta") issues.push({ code: "missing-primary-cta", message: "The required primary CTA section is missing or invalid.", sectionId: ast.primaryCtaId });
  return issues;
}
export function verifyCandidateArm(ast: TargetSiteAST, arm: MutationVariantArm, env: VerificationEnvironment): VerificationResult {
  const issues = validateAST(ast); const ids = new Set(ast.sections.map(s => s.id));
  if (issues.some(i => i.code === "unsafe-link")) return { accepted: false, issues, effectiveMotionTier: resolveEffectiveMotionTier(arm.motionTier, env) };
  for (const id of [...arm.sectionOrder, ...arm.collapsedIds]) if (!ids.has(id)) issues.push({ code: "invalid-mutation-reference", message: `Mutation references unknown section '${id}'.`, sectionId: id, armId: arm.id });
  const cta = ast.sections.find(s => s.id === ast.primaryCtaId);
  if (!cta || arm.collapsedIds.includes(ast.primaryCtaId) || !arm.sectionOrder.includes(ast.primaryCtaId)) issues.push({ code: "missing-primary-cta", message: "The required primary CTA would not be visible in this arm.", sectionId: ast.primaryCtaId, armId: arm.id });
  const p = arm.themePalette;
  if ((contrastRatio(p.foreground, p.background) ?? 0) < 4.5 || (contrastRatio(p.ctaForeground, p.ctaBackground) ?? 0) < 4.5 || (contrastRatio(p.accent, p.background) ?? 0) < 3) issues.push({ code: "insufficient-contrast", message: "Palette fails WCAG contrast thresholds.", armId: arm.id });
  const effectiveMotionTier = resolveEffectiveMotionTier(arm.motionTier, env);
  if ((env.prefersReducedMotion || env.context.reducedMotionPref) && (arm.motionTier === "full-parallax" || effectiveMotionTier === "full-parallax")) issues.push({ code: "reduced-motion-violation", message: "Full parallax is prohibited when reduced motion is preferred.", armId: arm.id });
  const complex = arm.layoutMode === "parallax-showcase" || effectiveMotionTier === "full-parallax";
  const constrained = env.performanceTier === "constrained" || env.context.network === "slow" || env.surgeMode;
  if (constrained && (complex || effectiveMotionTier !== "static-lite")) issues.push({ code: "performance-budget-exceeded", message: "Motion or layout complexity exceeds the current performance budget.", armId: arm.id });
  return { accepted: issues.length === 0, issues, effectiveMotionTier };
}
export const verificationGate: VerificationGate = { verify: verifyCandidateArm };
