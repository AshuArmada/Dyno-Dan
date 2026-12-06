import { verifyCandidateArm, type VerificationEnvironment, type VerificationIssue } from "../engine/verification";
import type { MutationVariantArm, MotionTier } from "../engine/mutator";
import type { TargetSiteAST } from "../engine/siteAst";

export { parseHexColor, linearizeSrgbChannel, relativeLuminance, contrastRatio, meetsContrastThreshold } from "../engine/contrast";
export { validateAST, verifyCandidateArm, verificationGate } from "../engine/verification";
export type { VerificationCode, VerificationIssue, VerificationEnvironment, VerificationResult, VerificationGate } from "../engine/verification";
export { isValidMutationArmShape, resolveEffectiveMotionTier, resolvePaletteContrast } from "../engine/mutator";
export type { LayoutMode, MotionTier, CtaPlacement, DensityTier, ThemePalette, MutationVariantArm } from "../engine/mutator";
export { isSafeHref, parseCustomHtmlToAST } from "../engine/siteAst";
export type { TargetSiteAST, SiteSection, SectionKind, SiteLink } from "../engine/siteAst";

export function assertSafeVariant(ast: TargetSiteAST, arm: MutationVariantArm, environment: VerificationEnvironment): { ok: true; effectiveMotionTier: MotionTier } | { ok: false; issues: VerificationIssue[] } {
  const result = verifyCandidateArm(ast, arm, environment);
  if (!result.accepted || !result.effectiveMotionTier) return { ok: false, issues: result.issues };
  return { ok: true, effectiveMotionTier: result.effectiveMotionTier };
}
