import type { MutationVariantArm, TargetSiteAST, VerificationEnvironment } from "../engine";
import { applyVariantToDOM, restoreDOMState, type ApplyVariantResult } from "./domMutator";
import { createEngagementTracker, type EngagementTracker } from "./engagement";
export * from "./domMutator";
export * from "./engagement";
export * from "./session";
export * from "./exporter";
export interface DynoSDK { applyVariant(arm: MutationVariantArm): ApplyVariantResult; startTracking(): void; stop(): void }
export interface DynoSDKOptions { root: HTMLElement; ast: TargetSiteAST; environment: VerificationEnvironment }
export function createDynoSDK(options: DynoSDKOptions): DynoSDK { let tracker: EngagementTracker | undefined; return { applyVariant(arm) { return applyVariantToDOM(options.root, arm, options.ast, options.environment); }, startTracking() { tracker ??= createEngagementTracker(options.root); tracker.start(); }, stop() { tracker?.stop(); restoreDOMState(options.root); } }; }
