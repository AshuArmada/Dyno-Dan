import type { PageAST, RejectionCode, SectionNode } from "./ast";
import { contrastRatio } from "./contrast";
import type { BuildSignals } from "./signals";

export interface VerificationResult { passed: boolean; code?: RejectionCode; reason: string; complexity: number; complexityBudget: number }
const sectionKinds = ["status-banner", "hero", "countdown", "event-lineup", "ticket-inventory", "primary-cta", "weather-advisory", "travel-checklist", "venue-info", "regional-highlights", "promotions", "support"];
const slots = ["alert", "hero", "primary", "secondary", "footer"];
const visibilityValues = ["visible", "collapsed", "hidden"];
const motions = ["full", "reduced"];
const events = ["normal-ops", "flash-drop", "severe-weather-alert", "traffic-surge", "regional-holiday"];
const regions = ["tokyo", "mumbai", "london", "new-york", "berlin"];
const currencies = ["JPY", "INR", "GBP", "USD", "EUR"];

function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }
function fail(code: RejectionCode, reason: string, complexity = 0, complexityBudget = 24): VerificationResult { return { passed: false, code, reason, complexity, complexityBudget }; }
function validSection(value: unknown): value is SectionNode {
  if (!isRecord(value) || !isRecord(value.content)) return false;
  if (typeof value.id !== "string" || value.id.trim() === "" || !sectionKinds.includes(String(value.kind)) || !slots.includes(String(value.slot)) || !visibilityValues.includes(String(value.visibility)) || !motions.includes(String(value.motion))) return false;
  if (typeof value.priority !== "number" || !Number.isFinite(value.priority) || typeof value.complexityWeight !== "number" || !Number.isInteger(value.complexityWeight) || value.complexityWeight < 0) return false;
  if (typeof value.content.headingKey !== "string" || (value.content.bodyKey !== undefined && typeof value.content.bodyKey !== "string")) return false;
  if (value.content.ctas !== undefined && (!Array.isArray(value.content.ctas) || !value.content.ctas.every(cta => isRecord(cta) && typeof cta.id === "string" && cta.id.trim() !== "" && typeof cta.labelKey === "string" && typeof cta.href === "string"))) return false;
  return true;
}

function astValidity(page: PageAST): string | null {
  if (!isRecord(page)) return "Candidate page must be an object.";
  const candidate = page as unknown as Record<string, unknown>;
  if (candidate.schemaVersion !== 1 || candidate.pageId !== "dyno-dan-live" || typeof candidate.buildId !== "string" || !candidate.buildId || typeof candidate.createdAt !== "string" || Number.isNaN(Date.parse(candidate.createdAt))) return "Unsupported schema version or missing page metadata.";
  if (!regions.includes(String(candidate.regionId)) || !events.includes(String(candidate.eventType)) || typeof candidate.primaryCtaId !== "string" || !candidate.primaryCtaId) return "Page region, event, or primary CTA reference is invalid.";
  if (!Array.isArray(candidate.sections) || !candidate.sections.every(validSection)) return "A section is malformed or contains an invalid field.";
  const sections = candidate.sections as SectionNode[];
  if (new Set(sections.map(section => section.id)).size !== sections.length) return "Section IDs must be unique.";
  const ctaIds = sections.flatMap(section => section.content.ctas?.map(cta => cta.id) ?? []);
  if (new Set(ctaIds).size !== ctaIds.length) return "CTA IDs must be unique.";
  const localization = candidate.localization;
  if (!isRecord(localization) || typeof localization.locale !== "string" || !localization.locale || typeof localization.timeZone !== "string" || !localization.timeZone || !currencies.includes(String(localization.currency)) || !["celsius", "fahrenheit"].includes(String(localization.temperatureUnit)) || !isRecord(localization.strings) || !Object.entries(localization.strings).every(([key, value]) => Boolean(key) && typeof value === "string")) return "Localization data is invalid.";
  const tokens = candidate.designTokens;
  if (!isRecord(tokens) || !["light", "dark"].includes(String(tokens.colorScheme)) || !["day", "night", "event", "weather", "surge"].includes(String(tokens.colorSchemeReason)) || !["comfortable", "compact"].includes(String(tokens.density)) || !motions.includes(String(tokens.motion)) || typeof tokens.fontFamily !== "string" || !tokens.fontFamily || typeof tokens.baseFontSizePx !== "number" || !Number.isFinite(tokens.baseFontSizePx) || tokens.baseFontSizePx <= 0) return "Design tokens are invalid.";
  if (![tokens.pageBackground, tokens.surfaceBackground, tokens.primaryText, tokens.secondaryText, tokens.primaryActionBackground, tokens.primaryActionText, tokens.alertBackground, tokens.alertText].every(value => typeof value === "string")) return "Design token colors are missing.";
  for (const section of sections) {
    if (!localization.strings[section.content.headingKey] || (section.content.bodyKey && !localization.strings[section.content.bodyKey])) return `Section ${section.id} refers to a missing localization key.`;
    for (const cta of section.content.ctas ?? []) if (!cta.href.startsWith("/") || cta.href.startsWith("//") || /[\u0000-\u001f\\]/.test(cta.href) || !localization.strings[cta.labelKey]) return `CTA ${cta.id} has an unsafe path or missing label.`;
  }
  return null;
}

export function verifyCandidate(page: PageAST, signals: Pick<BuildSignals, "event">): VerificationResult {
  const budget = signals.event.type === "traffic-surge" ? 12 : 24;
  const complexity = Array.isArray(page?.sections) ? page.sections.filter(section => section?.visibility === "visible").reduce((sum, section) => sum + (Number.isFinite(section.complexityWeight) ? section.complexityWeight : 0), 0) : 0;
  const validityIssue = astValidity(page);
  if (validityIssue) return fail("invalid-ast", validityIssue, complexity, budget);

  const ctaSection = page.sections.find(section => (section.kind === "primary-cta" || section.kind === "ticket-inventory") && section.visibility === "visible" && section.content.ctas?.some(cta => cta.id === page.primaryCtaId && Boolean(page.localization.strings[cta.labelKey]) && cta.href.startsWith("/") && !cta.href.startsWith("//")));
  if (!ctaSection) return fail("missing-primary-cta", "The required primary CTA must be localized and attached to a visible purchase section.", complexity, budget);

  const tokens = page.designTokens;
  const normalPairs: ReadonlyArray<readonly [string, string, string]> = [
    [tokens.primaryText, tokens.pageBackground, "primary text on page"],
    [tokens.primaryText, tokens.surfaceBackground, "primary text on surface"],
    [tokens.secondaryText, tokens.pageBackground, "secondary text on page"],
    [tokens.secondaryText, tokens.surfaceBackground, "secondary text on surface"],
    [tokens.primaryActionText, tokens.primaryActionBackground, "primary action text"],
    [tokens.alertText, tokens.alertBackground, "alert text"],
  ];
  for (const [foreground, background, label] of normalPairs) {
    const ratio = contrastRatio(foreground, background);
    if (ratio === null || ratio < 4.5) return fail("insufficient-contrast", `${label} fails the 4.5:1 contrast requirement.`, complexity, budget);
  }
  const largePairs: ReadonlyArray<readonly [string, string, string]> = [[tokens.primaryActionText, tokens.primaryActionBackground, "primary action large text"], [tokens.alertText, tokens.alertBackground, "alert large text"]];
  for (const [foreground, background, label] of largePairs) {
    const ratio = contrastRatio(foreground, background);
    if (ratio === null || ratio < 3) return fail("insufficient-contrast", `${label} fails the 3:1 contrast requirement.`, complexity, budget);
  }

  if (complexity > budget) return fail("complexity-budget-exceeded", `Rendered complexity ${complexity} exceeds the ${budget}-point budget.`, complexity, budget);
  return { passed: true, reason: "Candidate passed all verification checks.", complexity, complexityBudget: budget };
}

export const verifyPageAST = verifyCandidate;
