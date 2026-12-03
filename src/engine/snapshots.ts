import type { BuildSnapshot, PageAST, RebuildAuditEntry, RejectionCode } from "./ast";
import { applyFaultInjection, compileCandidateAST } from "./compiler";
import { computePageDiff } from "./diff";
import type { BuildSignals } from "./signals";
import { verifyCandidate } from "./verification";

function clonePage(page: PageAST): PageAST {
  return {
    ...page,
    sections: page.sections.map(section => ({ ...section, content: { ...section.content, ctas: section.content.ctas?.map(cta => ({ ...cta })) } })),
    designTokens: { ...page.designTokens },
    localization: { ...page.localization, strings: { ...page.localization.strings } },
  };
}
function cloneSignals(signals: BuildSignals): BuildSignals {
  return { ...signals, regional: { ...signals.regional, weather: { ...signals.regional.weather } }, event: { ...signals.event }, drift: { ...signals.drift }, fault: signals.fault ? { ...signals.fault } : undefined };
}
function emptyDiff() { return { addedSectionIds: [], removedSectionIds: [], changedSectionIds: [], reorderedSectionIds: [] }; }

export interface RebuildResult {
  outcome: "promoted" | "rejected";
  candidateBuildId: string;
  buildNumber: number;
  candidate?: PageAST;
  currentSnapshot?: BuildSnapshot;
  rejectionCode?: RejectionCode;
  reason: string;
  diff: ReturnType<typeof computePageDiff>;
  auditEntries: RebuildAuditEntry[];
}

export class SnapshotStore {
  private nextBuildNumber = 1;
  private snapshots: BuildSnapshot[] = [];
  private auditEntries: RebuildAuditEntry[] = [];

  get currentSnapshot(): BuildSnapshot | undefined { return this.snapshots.find(snapshot => snapshot.healthy); }
  get history(): readonly BuildSnapshot[] { return this.snapshots.map(snapshot => ({ ...snapshot, page: clonePage(snapshot.page), signals: cloneSignals(snapshot.signals) })); }
  get auditLog(): readonly RebuildAuditEntry[] { return this.auditEntries.map(entry => ({ ...entry, signalSummary: { ...entry.signalSummary }, diffSummary: { ...entry.diffSummary, addedSectionIds: [...entry.diffSummary.addedSectionIds], removedSectionIds: [...entry.diffSummary.removedSectionIds], changedSectionIds: [...entry.diffSummary.changedSectionIds], reorderedSectionIds: [...entry.diffSummary.reorderedSectionIds] } })); }

  rebuildWithGuardrails(signals: BuildSignals, createdAt: string = signals.regional.fetchedAt): RebuildResult {
    const buildNumber = this.nextBuildNumber++;
    const candidateBuildId = `build-${buildNumber}`;
    const prior = this.currentSnapshot;
    let candidate: PageAST | undefined;
    let code: RejectionCode | undefined;
    let reason = "";
    try {
      candidate = compileCandidateAST(signals, { buildId: candidateBuildId, createdAt });
      candidate = applyFaultInjection(candidate, signals.fault);
      const verification = verifyCandidate(candidate, signals);
      if (!verification.passed) {
        code = verification.code;
        reason = signals.fault ? `Fault injection "${signals.fault.type}": ${verification.reason}` : verification.reason;
      }
      else reason = verification.reason;
    } catch (error) {
      code = "compiler-error";
      reason = `Compiler failed: ${error instanceof Error ? error.message : "unknown error"}`;
    }
    const diff = candidate ? computePageDiff(prior?.page, candidate) : { ...emptyDiff(), highlights: ["Candidate compilation failed."], humanReadableHighlights: ["Candidate compilation failed."] };
    const signalSummary = { regionId: signals.regional.regionId, eventType: signals.event.type, driftTickIndex: signals.drift.tickIndex };
    const entries: RebuildAuditEntry[] = [];

    if (!code && candidate) {
      const promoted: BuildSnapshot = { buildId: candidateBuildId, buildNumber, createdAt, page: clonePage(candidate), signals: cloneSignals(signals), healthy: true };
      this.snapshots = this.snapshots.map(snapshot => snapshot.healthy ? { ...snapshot, healthy: false } : snapshot);
      this.snapshots.push(promoted);
      entries.push({ id: `${candidateBuildId}-promoted`, timestamp: createdAt, candidateBuildId, previousHealthyBuildId: prior?.buildId, outcome: "promoted", reason, signalSummary, diffSummary: diff });
      this.auditEntries.push(...entries);
      return { outcome: "promoted", candidateBuildId, buildNumber, candidate: clonePage(candidate), currentSnapshot: { ...promoted, page: clonePage(promoted.page), signals: cloneSignals(promoted.signals) }, reason, diff, auditEntries: entries };
    }

    const rejectionCode = code ?? "compiler-error";
    entries.push({ id: `${candidateBuildId}-rejected`, timestamp: createdAt, candidateBuildId, previousHealthyBuildId: prior?.buildId, outcome: "rejected", reasonCode: rejectionCode, reason, signalSummary, diffSummary: diff });
    if (prior) entries.push({ id: `${candidateBuildId}-rolled-back`, timestamp: createdAt, candidateBuildId, previousHealthyBuildId: prior.buildId, outcome: "rolled-back", reason: `Restored healthy build ${prior.buildId} after rejection.`, signalSummary, diffSummary: emptyDiff() });
    this.auditEntries.push(...entries);
    const current = this.currentSnapshot;
    return { outcome: "rejected", candidateBuildId, buildNumber, candidate: candidate ? clonePage(candidate) : undefined, currentSnapshot: current ? { ...current, page: clonePage(current.page), signals: cloneSignals(current.signals) } : undefined, rejectionCode, reason, diff, auditEntries: entries };
  }
}

export function rebuildWithGuardrails(store: SnapshotStore, signals: BuildSignals, createdAt?: string): RebuildResult {
  return store.rebuildWithGuardrails(signals, createdAt);
}
