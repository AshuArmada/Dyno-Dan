import { BUILTIN_TARGETS, encodeContextKey, isSafeHref, resolveEffectiveMotionTier, resolveRegionalEvent, selectVariantForContext, verifyCandidateArm, type BanditContext, type BanditPolicyState, type MutationVariantArm, type SiteSection, type TargetSiteAST, type VerificationEnvironment } from "../engine";
import { applyVariantToDOM, restoreDOMState } from "./domMutator";
import { createEngagementTracker, type EngagementTracker } from "./engagement";
import { fetchRemotePolicy, sendRemoteReward } from "./remoteSync";
import { readStickySelection, writeStickySelection, type SessionSelection } from "./session";
import { detectBrowserContext } from "../adapters/contextSignals";
export interface EmbedSnippetOptions { sdkUrl?: string; policyUrl?: string; baseUrl?: string; targetSiteId: string; globalName?: string }
function safeArm(arm: MutationVariantArm): MutationVariantArm { return { id: arm.id, layoutMode: arm.layoutMode, sectionOrder: [...arm.sectionOrder], collapsedIds: [...arm.collapsedIds], ctaPlacement: arm.ctaPlacement, themePalette: { ...arm.themePalette }, density: arm.density, motionTier: arm.motionTier, ...(arm.copyOverrides ? { copyOverrides: { ...arm.copyOverrides } } : {}) }; }
export function exportPolicyJSON(policy: BanditPolicyState, eligibleArms: readonly MutationVariantArm[], targetSiteId: string): string { const arms = eligibleArms.filter(arm => arm.id && arm.sectionOrder.every(id => typeof id === "string") && Object.values(arm.copyOverrides ?? {}).every(value => typeof value === "string" && !/^(javascript|data|vbscript):/i.test(value))); const clean = { targetSiteId, version: policy.version, decayFactor: policy.decayFactor, eligibleArms: arms.map(safeArm), globalPriors: Object.fromEntries(Object.entries(policy.globalPriors).map(([id, posterior]) => [id, { armId: posterior.armId, alpha: posterior.alpha, beta: posterior.beta, updatedAt: posterior.updatedAt }])), contextPosteriors: Object.fromEntries(Object.entries(policy.contextPosteriors).map(([key, posteriors]) => [key, Object.fromEntries(Object.entries(posteriors).map(([id, posterior]) => [id, { armId: posterior.armId, alpha: posterior.alpha, beta: posterior.beta, updatedAt: posterior.updatedAt }]))])), linksAreSafe: true }; return JSON.stringify(clean); }
export function generateEmbedSnippet(options: EmbedSnippetOptions): string { const site = options.targetSiteId.replace(/["<>]/g, ""); const browserOrigin = typeof globalThis.location !== "undefined" && /^https?:/i.test(globalThis.location.origin) ? globalThis.location.origin : ""; const baseUrl = (options.baseUrl ?? browserOrigin).replace(/\/+$/, ""); const sdk = (options.sdkUrl ?? `${baseUrl}/dyno-sdk.global.js`).replace(/["<>]/g, ""); const policy = (options.policyUrl ?? `${baseUrl}/api/policy?siteId=${encodeURIComponent(site)}`).replace(/["<>]/g, ""); const name = (options.globalName ?? "DynoDan").replace(/[^A-Za-z0-9_$]/g, ""); return `<script src="${sdk}" data-dyno-policy="${policy}" data-dyno-site="${site}" data-dyno-global="${name}"></script>`; }

export interface BootDynoOptions { script?: HTMLScriptElement; root?: HTMLElement; fetch?: typeof fetch; ast?: TargetSiteAST; environment?: VerificationEnvironment; context?: BanditContext; siteId?: string; policyUrl?: string; rewardUrl?: string; localTimeZone?: string }
export interface BootDynoResult { applied: boolean; armId?: string; context: BanditContext & { timeZone: string }; regionalEvent?: ReturnType<typeof resolveRegionalEvent>; stop: () => void; session?: SessionSelection }

function hasFreshSessionToken(token: string | undefined): boolean {
  if (!token) return false;
  try {
    const [payload] = token.split(".");
    if (!payload) return false;
    const decoded = JSON.parse(globalThis.atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: unknown };
    return typeof decoded.exp === "number" && Number.isFinite(decoded.exp) && decoded.exp > Date.now();
  } catch { return false; }
}

function inferSectionKind(element: HTMLElement, isCta: boolean): SiteSection["kind"] {
  if (element.hasAttribute("data-dyno-lock") || /^(canvas|video|form)$/i.test(element.tagName)) return "locked-scene";
  if (isCta || /cta|call-to-action|signup|sign-up|contact/i.test(`${element.dataset.dynoKind ?? ""} ${element.className}`)) return "cta";
  const marker = `${element.dataset.dynoKind ?? ""} ${element.className} ${element.tagName}`.toLowerCase();
  if (/hero|banner|masthead|header/.test(marker)) return "hero";
  if (/feature|benefit/.test(marker)) return "features";
  if (/proof|testimonial|review|trust/.test(marker)) return "proof";
  if (/pricing|price|plan/.test(marker)) return "pricing";
  return "gallery";
}

/** Build the smallest safe AST needed to operate on an already-marked host. */
export function inferAstFromDOM(root: HTMLElement, siteId: string): TargetSiteAST {
  const builtin = (BUILTIN_TARGETS as Record<string, TargetSiteAST>)[siteId];
  if (builtin) return builtin;
  const sections: SiteSection[] = [];
  root.querySelectorAll<HTMLElement>("[data-dyno-section]").forEach((element, index) => {
    const id = element.dataset.dynoSection && /^[A-Za-z][\w.-]*$/.test(element.dataset.dynoSection) ? element.dataset.dynoSection : `section-${index + 1}`;
    const cta = Boolean(element.querySelector("[data-dyno-cta]"));
    const links: SiteSection["links"] = [];
    element.querySelectorAll<HTMLAnchorElement>("a[href]").forEach(link => { if (isSafeHref(link.getAttribute("href") ?? "")) links.push({ href: link.getAttribute("href")!, label: link.textContent?.trim() || "Learn more" }); });
    const heading = element.querySelector<HTMLElement>("h1,h2,h3,h4,h5,h6")?.textContent?.trim();
    const text = Array.from(element.querySelectorAll<HTMLElement>("p")).map(node => node.textContent?.trim()).filter(Boolean).join(" ");
    sections.push({ id, kind: inferSectionKind(element, cta), ...(heading ? { heading } : {}), ...(text ? { text } : {}), links, locked: element.hasAttribute("data-dyno-lock"), order: index, ...(cta ? { required: true } : {}) });
  });
  const primary = sections.find(section => section.kind === "cta") ?? sections[0];
  if (primary) { primary.kind = "cta"; primary.required = true; }
  return { siteId, title: root.getAttribute("aria-label") || document.title || "Target Website", sections, primaryCtaId: primary?.id ?? "", source: "custom-html", version: 1 };
}

export function bootDynoFromScript(options: BootDynoOptions = {}): BootDynoResult {
  const script = options.script ?? (typeof document !== "undefined" ? document.currentScript as HTMLScriptElement | null : null);
  const siteId = options.siteId ?? script?.dataset.dynoSite ?? "default";
  const policyUrl = options.policyUrl ?? script?.dataset.dynoPolicy ?? `/api/policy?siteId=${encodeURIComponent(siteId)}`;
  const root = options.root ?? (typeof document !== "undefined" ? document.body : undefined);
  const timeZone = options.localTimeZone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const context = options.context ?? options.environment?.context ?? detectBrowserContext();
  const result: BootDynoResult = { applied: false, context: { ...context, timeZone }, regionalEvent: resolveRegionalEvent(context.region, Date.now(), timeZone), stop: () => undefined };
  let tracker: EngagementTracker | undefined; let stopped = false; let current: MutationVariantArm | undefined;
  const start = async () => {
    if (!root || !isSafeHref(policyUrl) || policyUrl.trim() === "#") return;
    const ast = options.ast ?? inferAstFromDOM(root, siteId);
    const environment = options.environment ?? { context, prefersReducedMotion: context.reducedMotionPref, performanceTier: context.network === "slow" ? "constrained" as const : "standard" as const, surgeMode: false, localTimeZone: timeZone };
    const parsed = new URL(policyUrl, location.href); const baseUrl = parsed.origin === location.origin ? "" : parsed.origin;
    const policyEndpoint = /(?:\?|&)siteId=/.test(parsed.search) ? `${parsed.pathname}${parsed.search}` : `${parsed.pathname}${parsed.search ? `${parsed.search}&` : "?"}siteId=${encodeURIComponent(siteId)}`;
    const remote = await fetchRemotePolicy(siteId, { baseUrl, fetch: options.fetch, endpoint: policyEndpoint });
    if (stopped || !remote) return;
    const eligible = remote.arms.filter(arm => verifyCandidateArm(ast, arm, environment).accepted);
    const sticky = readStickySelection(siteId); const stickyArm = sticky?.policyVersion === remote.policy.version ? eligible.find(arm => arm.id === sticky.armId) : undefined;
    const selectedId = stickyArm?.id ?? selectVariantForContext(context, eligible, remote.policy, { random: Math.random, now: Date.now }).armId;
    const chosen = eligible.find(arm => arm.id === selectedId);
    if (!chosen) return;
    current = { ...chosen, motionTier: resolveEffectiveMotionTier(chosen.motionTier, environment) };
    const applied = applyVariantToDOM(root, current, ast, environment); if (!applied.applied) return;
    result.applied = true; result.armId = current.id;
    const matchingSticky = Boolean(stickyArm && sticky?.armId === current.id);
    const reusableSticky = matchingSticky && Boolean(sticky?.sessionId) && hasFreshSessionToken(sticky?.sessionToken);
    if (!reusableSticky) {
      writeStickySelection({ armId: current.id, policyVersion: remote.policy.version, contextKey: encodeContextKey(context), ...(reusableSticky ? { rewardState: sticky?.rewardState, rewarded: sticky?.rewarded } : {}), sessionId: remote.sessionId, sessionToken: remote.sessionToken }, siteId);
    }
    result.session = readStickySelection(siteId);
    tracker = createEngagementTracker(root, { primaryCtaId: ast.primaryCtaId });
    tracker.subscribe(item => {
      if (item.type !== "cta-click" && item.type !== "bounce") return;
      const selection = readStickySelection(siteId); if (!selection?.sessionId || !current || selection.rewardState === "converted") return;
      const reward = item.type === "cta-click" ? 1 as const : 0 as const; const upgrade = reward === 1 && selection.rewardState === "bounced";
      if (reward === 0 && selection.rewardState === "bounced") return;
      writeStickySelection({ ...selection, rewardState: reward ? "converted" : "bounced", rewarded: Boolean(reward) }, siteId);
      const configuredReward = options.rewardUrl ?? script?.dataset.dynoReward;
      let rewardEndpoint = policyEndpoint.replace(/\/api\/policy(?:\?.*)?$/, "/api/reward");
      if (configuredReward && isSafeHref(configuredReward) && configuredReward.trim() !== "#") { const reward = new URL(configuredReward, location.href); rewardEndpoint = `${reward.pathname}${reward.search}`; }
      void sendRemoteReward({ siteId, context, armId: current.id, reward, sessionId: selection.sessionId, sessionToken: selection.sessionToken, ...(upgrade ? { upgradeFromBounce: true } : {}) }, { baseUrl, fetch: options.fetch, endpoint: rewardEndpoint, keepalive: item.type === "bounce" });
    }); tracker.start();
  };
  result.stop = () => { if (stopped) return; stopped = true; tracker?.stop(); if (root) restoreDOMState(root); };
  void start();
  const globalName = script?.dataset.dynoGlobal || "DynoDan"; (globalThis as typeof globalThis & Record<string, unknown>)[globalName] = result;
  return result;
}

if (typeof document !== "undefined" && document.currentScript?.hasAttribute("data-dyno-policy")) bootDynoFromScript();
