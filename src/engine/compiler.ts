import type { PageAST } from "./ast";
import type { BuildSignals } from "./signals";
import { buildBasePage } from "./rules";

export interface BuildMetadata { buildId: string; createdAt: string }

/** Produces a fresh candidate page for these signals and deterministic metadata. */
export function compileCandidateAST(signals: BuildSignals, metadata: BuildMetadata): PageAST {
  return buildBasePage(signals, metadata);
}

/** Applies one simulator fault to a deep copy; the source candidate remains untouched. */
export function applyFaultInjection(candidate: PageAST, fault: BuildSignals["fault"]): PageAST {
  const copy: PageAST = {
    ...candidate,
    sections: candidate.sections.map(section => ({
      ...section,
      content: { ...section.content, ctas: section.content.ctas?.map(cta => ({ ...cta })) },
    })),
    designTokens: { ...candidate.designTokens },
    localization: { ...candidate.localization, strings: { ...candidate.localization.strings } },
  };
  if (!fault) return copy;
  switch (fault.type) {
    case "remove-primary-cta": {
      const target = copy.sections.find(section => section.content.ctas?.some(cta => cta.id === copy.primaryCtaId));
      if (target) target.content = { ...target.content, ctas: target.content.ctas?.filter(cta => cta.id !== copy.primaryCtaId) };
      break;
    }
    case "break-contrast":
      copy.designTokens.primaryText = copy.designTokens.pageBackground;
      break;
    case "invalidate-ast":
      (copy as unknown as { schemaVersion: number }).schemaVersion = 0;
      break;
    case "exceed-complexity-budget": {
      const target = copy.sections.find(section => section.visibility === "visible");
      if (target) target.complexityWeight += 100;
      break;
    }
  }
  return copy;
}
