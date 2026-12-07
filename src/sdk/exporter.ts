import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, admitVerifiedArms, createInitialPolicyState, encodeContextKey, isSafeHref, resolveEffectiveMotionTier, resolveRegionalEvent, selectVariantForContext, verifyCandidateArm, type BanditContext, type BanditPolicyState, type MutationVariantArm, type SiteSection, type TargetSiteAST, type VerificationEnvironment } from "../engine";
import { applyVariantToDOM, restoreDOMState } from "./domMutator";
import { createEngagementTracker, type EngagementTracker } from "./engagement";
import { admitRemoteArm, fetchRemotePolicy, resetRemotePolicy, sendRemoteReward } from "./remoteSync";
import { clearStickySelection, readStickySelection, writeStickySelection, type SessionSelection } from "./session";
import { detectBrowserContext } from "../adapters/contextSignals";
import { isValidMutationArmShape } from "../engine/mutator";
import { applySimulation, parseSimulationParams, simulationStickyId, stripSimulationParams, type SimulationState } from "./simulation";
import type { Device, Network, Region, TimeBucket } from "../engine";
export interface EmbedSnippetOptions { sdkUrl?: string; policyUrl?: string; baseUrl?: string; targetSiteId: string; globalName?: string }
function safeArm(arm: MutationVariantArm): MutationVariantArm { return { id: arm.id, layoutMode: arm.layoutMode, sectionOrder: [...arm.sectionOrder], collapsedIds: [...arm.collapsedIds], ctaPlacement: arm.ctaPlacement, themePalette: { ...arm.themePalette }, density: arm.density, motionTier: arm.motionTier, ...(arm.copyOverrides ? { copyOverrides: { ...arm.copyOverrides } } : {}) }; }
export function exportPolicyJSON(policy: BanditPolicyState, eligibleArms: readonly MutationVariantArm[], targetSiteId: string): string { const arms = eligibleArms.filter(arm => arm.id && arm.sectionOrder.every(id => typeof id === "string") && Object.values(arm.copyOverrides ?? {}).every(value => typeof value === "string" && !/^(javascript|data|vbscript):/i.test(value))); const clean = { targetSiteId, version: policy.version, decayFactor: policy.decayFactor, eligibleArms: arms.map(safeArm), globalPriors: Object.fromEntries(Object.entries(policy.globalPriors).map(([id, posterior]) => [id, { armId: posterior.armId, alpha: posterior.alpha, beta: posterior.beta, updatedAt: posterior.updatedAt }])), contextPosteriors: Object.fromEntries(Object.entries(policy.contextPosteriors).map(([key, posteriors]) => [key, Object.fromEntries(Object.entries(posteriors).map(([id, posterior]) => [id, { armId: posterior.armId, alpha: posterior.alpha, beta: posterior.beta, updatedAt: posterior.updatedAt }]))])), linksAreSafe: true }; return JSON.stringify(clean); }
export function generateEmbedSnippet(options: EmbedSnippetOptions): string { const site = options.targetSiteId.replace(/["<>]/g, ""); const browserOrigin = typeof globalThis.location !== "undefined" && /^https?:/i.test(globalThis.location.origin) ? globalThis.location.origin : ""; const baseUrl = (options.baseUrl ?? browserOrigin).replace(/\/+$/, ""); const sdk = (options.sdkUrl ?? `${baseUrl}/dyno-sdk.global.js`).replace(/["<>]/g, ""); const policy = (options.policyUrl ?? `${baseUrl}/api/policy?siteId=${encodeURIComponent(site)}`).replace(/["<>]/g, ""); const name = (options.globalName ?? "DynoDan").replace(/[^A-Za-z0-9_$]/g, ""); return `<script src="${sdk}" data-dyno-policy="${policy}" data-dyno-site="${site}" data-dyno-global="${name}"></script>`; }
export function buildAntiFlickerSnippet(timeoutMs = 1500): string { const timeout = Math.max(0, Math.min(10000, Math.floor(timeoutMs))); return `<style>html.dyno-pending body{visibility:hidden}</style><script>(function(){var d=document.documentElement,t=${timeout};d.classList.add('dyno-pending');var done=function(){d.classList.remove('dyno-pending');};var o=new MutationObserver(function(){if(document.querySelector('[data-dyno-layout]')){o.disconnect();done();}});o.observe(d,{subtree:true,attributes:true,attributeFilter:['data-dyno-layout']});setTimeout(function(){o.disconnect();done();},t);})();</script>`; }

export interface DynoControlSnapshot { siteId: string; syncMode: string; activeArm?: MutationVariantArm; motionTier?: string; context: BanditContext & { timeZone: string }; regionalEvent?: ReturnType<typeof resolveRegionalEvent>; simulated?: boolean; session?: SessionSelection; ast?: TargetSiteAST; environment?: VerificationEnvironment; policy?: BanditPolicyState; arms?: MutationVariantArm[]; recentEvents?: unknown[] }
export interface DynoControlRuntimeBridge { readonly adminAuthorized: boolean; authorizeAdmin(adminToken: string): Promise<{ ok: boolean; error?: string }>; getSnapshot(): DynoControlSnapshot; previewArm(arm: MutationVariantArm): boolean; admitArm(arm: MutationVariantArm, adminToken?: string): Promise<boolean>; resetPolicy(adminToken?: string): Promise<void>; clearStickiness(): void; closeControl(): void; subscribe(listener: () => void): () => void }
export interface DynoControlModule { mount(bridge: DynoControlRuntimeBridge, mountTarget?: HTMLElement): () => void }
export interface BootDynoOptions { script?: HTMLScriptElement; root?: HTMLElement; fetch?: typeof fetch; ast?: TargetSiteAST; environment?: VerificationEnvironment; context?: BanditContext; siteId?: string; policyUrl?: string; rewardUrl?: string; localTimeZone?: string; controlUrl?: string; controlEnabled?: boolean; loadControl?: () => Promise<DynoControlModule>; holdoutRate?: number; /** Clock override (epoch ms) for regional-event resolution; URL `dyno_date`/`dyno_time` set it automatically. */ simulatedNow?: number; /** Parse allow-listed `dyno_*` URL overrides (default true). */ allowSimulationParams?: boolean; onGoal?: (event: { siteId: string; armId: string; goalName: string; goalValue?: number }) => void }
export interface BootDynoResult { applied: boolean; armId?: string; context: BanditContext & { timeZone: string }; regionalEvent?: ReturnType<typeof resolveRegionalEvent>; simulated?: boolean; stop: () => void; session?: SessionSelection; trackGoal?: (goalName: string, goalValue?: number) => boolean; openControl(mountTarget?: HTMLElement): Promise<void>; closeControl(): void; mountControl(container: HTMLElement): Promise<() => void>; /** Present when the visit is simulated via URL overrides; hosts render a banner from it. */ simulation?: SimulationState; /** Leave simulation: drops the simulated sticky slot and reloads without `dyno_*` params. */ exitSimulation(): void }

export interface SimulationOverridesResult { simulated: boolean; region?: Region; device?: Device; network?: Network; timeBucket?: TimeBucket; reducedMotionPref?: boolean; simulatedNow?: number }
/** Parse only recognized, valid simulation query values. Date/time are interpreted as wall time in the supplied zone. */
export function parseSimulationOverrides(search: string, timeZone: string): SimulationOverridesResult {
  const parsed = parseSimulationParams(search);
  const result: SimulationOverridesResult = {
    simulated: parsed.active,
    ...(parsed.overrides.region ? { region: parsed.overrides.region } : {}),
    ...(parsed.overrides.device ? { device: parsed.overrides.device } : {}),
    ...(parsed.overrides.network ? { network: parsed.overrides.network } : {}),
    ...(parsed.overrides.reducedMotion !== undefined ? { reducedMotionPref: parsed.overrides.reducedMotion } : {}),
  };
  const { date, time } = parsed.overrides;
  if (date || time) {
    const localDate = Object.fromEntries(new Intl.DateTimeFormat("en", { timeZone: safeTimeZone(timeZone), year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map(part => [part.type, part.value]));
    const wallDate = date ?? `${localDate.year}-${localDate.month}-${localDate.day}`;
    const wallTime = time ?? "12:00";
    const [year, month, day] = wallDate.split("-").map(Number);
    const [hour, minute] = wallTime.split(":").map(Number);
    const wallUtc = Date.UTC(year, month - 1, day, hour, minute);
    let instant = wallUtc;
    try {
      const zone = safeTimeZone(timeZone);
      for (let i = 0; i < 3; i++) {
        const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(instant));
        const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
        const renderedUtc = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), Number(values.hour), Number(values.minute));
        instant += wallUtc - renderedUtc;
      }
    } catch { instant = wallUtc; }
    if (Number.isFinite(instant)) {
      result.simulatedNow = instant;
      result.timeBucket = hour >= 6 && hour < 18 ? "day" : "night";
    }
  }
  return result;
}

function safeTimeZone(timeZone: string): string {
  try { new Intl.DateTimeFormat("en", { timeZone }).format(0); return timeZone; }
  catch { return "UTC"; }
}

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
  const siteId = options.siteId ?? script?.dataset.dynoSite ?? options.ast?.siteId ?? "default";
  const policyUrl = options.policyUrl ?? script?.dataset.dynoPolicy ?? `/api/policy?siteId=${encodeURIComponent(siteId)}`;
  const root = options.root ?? (typeof document !== "undefined" ? document.body : undefined);
  const baseUrl = typeof globalThis.location === "undefined" ? "" : (() => { try { const parsed = new URL(policyUrl, globalThis.location.href); return parsed.origin === globalThis.location.origin ? "" : parsed.origin; } catch { return ""; } })();
  const simulation: SimulationState = options.allowSimulationParams !== false && typeof globalThis.location !== "undefined" ? parseSimulationParams(globalThis.location.search) : { active: false, overrides: {} };
  const timeZone = options.localTimeZone ?? options.environment?.localTimeZone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC");
  const urlSim = options.allowSimulationParams !== false && typeof globalThis.location !== "undefined" ? parseSimulationOverrides(globalThis.location.search, timeZone) : { simulated: false };
  const simulatedNow = options.simulatedNow ?? options.environment?.simulatedNow ?? urlSim.simulatedNow ?? simulation.simulatedNow;
  const context = { ...applySimulation(options.context ?? options.environment?.context ?? detectBrowserContext(), simulation), ...(urlSim.region ? { region: urlSim.region } : {}), ...(urlSim.device ? { device: urlSim.device } : {}), ...(urlSim.network ? { network: urlSim.network } : {}), ...(urlSim.timeBucket ? { timeBucket: urlSim.timeBucket } : {}) };
  const stickyId = simulationStickyId(siteId, simulation);
  const result: BootDynoResult = { applied: false, context: { ...context, timeZone }, regionalEvent: resolveRegionalEvent(context.region, simulatedNow ?? Date.now(), simulatedNow !== undefined && urlSim.simulatedNow === undefined ? "UTC" : timeZone), simulated: Boolean(urlSim.simulated || options.simulatedNow !== undefined), ...(simulation.active ? { simulation } : {}), exitSimulation: () => { clearStickySelection(stickyId); if (simulation.active && typeof globalThis.location !== "undefined") globalThis.location.assign(stripSimulationParams(globalThis.location.href)); }, stop: () => undefined, openControl: async () => undefined, closeControl: () => undefined, mountControl: async () => () => undefined };
  const controlOpenKey = `dyno-control-open:${encodeURIComponent(siteId)}`;
  let tracker: EngagementTracker | undefined; let stopped = false; let syncMode = "local-preview"; let current: MutationVariantArm | undefined; let activeAst: TargetSiteAST | undefined; let activeEnvironment: VerificationEnvironment | undefined; let activePolicy: BanditPolicyState | undefined; let activeArms: MutationVariantArm[] = []; let controlLoad: Promise<DynoControlModule> | undefined; let drawerCleanup: (() => void) | undefined; const controlCleanups = new Set<() => void>(); const subscribers = new Set<() => void>(); const activity: unknown[] = [];
  const recordActivity = (type: string, armId?: string, reason?: string) => { activity.push({ type, timestamp: Date.now(), ...(armId ? { armId } : {}), ...(reason ? { reason } : {}) }); if (activity.length > 20) activity.shift(); };
  const controlEnabled = options.controlEnabled !== false && script?.dataset.dynoControl !== "off";
  const controlUrl = (() => { const scriptPath = script?.src && /dyno-sdk(?:\.global)?\.js(?:\?.*)?$/i.test(script.src) ? script.src.replace(/dyno-sdk(?:\.global)?\.js(?:\?.*)?$/i, "dyno-control.global.js") : "./dyno-control.global.js"; const value = options.controlUrl ?? scriptPath; return isSafeHref(value) && value.trim() !== "#" ? value : undefined; })();
  let loaderElement: HTMLScriptElement | undefined; let loaderCleanup: (() => void) | undefined;
  let adminPolicyEndpoint = `/api/policy?siteId=${encodeURIComponent(siteId)}`; let rewardEndpoint = "/api/reward";
  const attachTracker = (ast: TargetSiteAST): void => {
    if (!root || tracker) return;
    tracker = createEngagementTracker(root, { primaryCtaId: ast.primaryCtaId });
    tracker.subscribe(item => {
      if (item.type !== "cta-click" && item.type !== "bounce") return;
      const selection = readStickySelection(stickyId); if (!selection?.sessionId || !current || selection.rewardState === "converted") return;
      const reward = item.type === "cta-click" ? 1 as const : 0 as const; const upgrade = reward === 1 && selection.rewardState === "bounced";
      if (reward === 0 && selection.rewardState === "bounced") return;
      writeStickySelection({ ...selection, rewardState: reward ? "converted" : "bounced", rewarded: Boolean(reward) }, stickyId);
      void sendRemoteReward({ siteId, context, armId: current.id, reward, sessionId: selection.sessionId, sessionToken: selection.sessionToken, ...(upgrade ? { upgradeFromBounce: true } : {}), ...(simulation.active ? { simulated: true } : {}) }, { baseUrl, fetch: options.fetch, endpoint: rewardEndpoint, keepalive: item.type === "bounce" });
    });
    tracker.start();
  };
  const goalReward = (goalName: string, goalValue?: number): boolean => {
    if (!goalName.trim() || !current || !result.applied) return false;
    const selection = readStickySelection(stickyId); if (!selection?.sessionId || selection.rewardState === "converted") return false;
    const upgrade = selection.rewardState === "bounced";
    const updated = { ...selection, armId: current.id, arm: safeArm(current), rewardState: "converted" as const, rewarded: true, goalName: goalName.trim(), ...(typeof goalValue === "number" && Number.isFinite(goalValue) ? { goalValue } : {}) };
    if (!writeStickySelection(updated, stickyId)) return false;
    result.session = readStickySelection(stickyId); recordActivity("goal-converted", current.id, goalName.trim()); subscribers.forEach(listener => listener());
    void sendRemoteReward({ siteId, context, armId: current.id, reward: 1, sessionId: selection.sessionId, sessionToken: selection.sessionToken, ...(upgrade ? { upgradeFromBounce: true } : {}), ...(simulation.active ? { simulated: true } : {}), goalName: goalName.trim(), ...(typeof goalValue === "number" && Number.isFinite(goalValue) ? { goalValue } : {}) }, { baseUrl, fetch: options.fetch, endpoint: rewardEndpoint });
    try { options.onGoal?.({ siteId, armId: current.id, goalName: goalName.trim(), ...(typeof goalValue === "number" && Number.isFinite(goalValue) ? { goalValue } : {}) }); } catch { /* host callbacks cannot break the runtime */ }
    return true;
  };
  result.trackGoal = goalReward;
  const loadControl = (): Promise<DynoControlModule> => { if (controlLoad) return controlLoad; controlLoad = options.loadControl ? options.loadControl() : new Promise((resolve, reject) => { if (!controlUrl || typeof document === "undefined") { reject(new Error("Control panel URL is unavailable")); return; } const existing = (globalThis as Record<string, unknown>).DynoDanControl as { mount?: DynoControlModule["mount"] } | undefined; if (existing?.mount) { resolve({ mount: existing.mount }); return; } const loader = document.createElement("script"); loaderElement = loader; loader.src = controlUrl; loader.async = true; const cleanup = () => { loader.removeEventListener("load", onLoad); loader.removeEventListener("error", onError); loaderCleanup = undefined; }; loaderCleanup = cleanup; const onLoad = () => { cleanup(); const loaded = (globalThis as Record<string, unknown>).DynoDanControl as { mount?: DynoControlModule["mount"] } | undefined; if (loaded?.mount) resolve({ mount: loaded.mount }); else reject(new Error("Control bundle did not register")); }; const onError = () => { cleanup(); loader.remove(); reject(new Error("Control bundle failed to load")); }; loader.addEventListener("load", onLoad); loader.addEventListener("error", onError); document.head.appendChild(loader); }); return controlLoad; };
  const bridge = { getSnapshot: () => ({ siteId, syncMode, activeArm: current, motionTier: current?.motionTier, context: result.context, regionalEvent: result.regionalEvent, session: result.session, ast: activeAst, environment: activeEnvironment, policy: activePolicy, arms: [...activeArms], recentEvents: [...activity] }), closeControl: () => result.closeControl(), previewArm: (arm: MutationVariantArm) => { if (!root || !activeAst || !activeEnvironment) return false; const verification = verifyCandidateArm(activeAst, arm, activeEnvironment); if (!verification.accepted) { recordActivity("preview-failed", arm.id, verification.issues.map(issue => issue.message).join(" ")); subscribers.forEach(listener => listener()); return false; } restoreDOMState(root); const applied = applyVariantToDOM(root, arm, activeAst, activeEnvironment); if (applied.applied) { current = arm; result.armId = arm.id; recordActivity("preview", arm.id); subscribers.forEach(listener => listener()); } else { recordActivity("preview-failed", arm.id, applied.reason); subscribers.forEach(listener => listener()); } return applied.applied; }, admitArm: async (arm: MutationVariantArm, adminToken?: string) => { if (!activeAst || !activeEnvironment || !verifyCandidateArm(activeAst, arm, activeEnvironment).accepted) return false; const basePolicy = activePolicy ?? createInitialPolicyState(activeArms.map(item => item.id), Date.now()); const admission = admitVerifiedArms({ arms: activeArms, policy: basePolicy, candidates: [arm], now: Date.now(), contextKey: encodeContextKey(result.context) }); if (!admission.admittedArmIds.includes(arm.id)) return false; const admittedVariant = admission.arms.find(item => item.id === arm.id); if (!admittedVariant) return false; activeArms = admission.arms; activePolicy = admission.policy; bridge.previewArm(admittedVariant); recordActivity("arm-admitted", arm.id); subscribers.forEach(listener => listener()); const remoteOk = await admitRemoteArm({ siteId, arm: admittedVariant, ast: activeAst, environment: activeEnvironment }, { baseUrl, fetch: options.fetch, ...(adminToken ? { adminToken } : {}) }); if (!remoteOk) { recordActivity(adminToken ? "remote-admit-failed" : "remote-admit-local-only", arm.id, adminToken ? "Shared server rejected remote admission." : "Previewed locally; an Admin Token is required to publish."); subscribers.forEach(listener => listener()); return !adminToken; } return true; }, resetPolicy: async (adminToken?: string) => { const reset = await resetRemotePolicy(siteId, { baseUrl, fetch: options.fetch, ...(adminToken ? { adminToken } : {}) }); const resetAst = activeAst; if (reset && resetAst) { const state = reset as unknown as { policy?: BanditPolicyState; arms?: MutationVariantArm[] }; if (state.policy) activePolicy = state.policy; if (state.arms) activeArms = state.arms.filter(arm => activeEnvironment && verifyCandidateArm(resetAst, arm, activeEnvironment).accepted); } recordActivity("policy-reset"); subscribers.forEach(listener => listener()); }, clearStickiness: () => { clearStickySelection(stickyId); result.session = undefined; recordActivity("stickiness-cleared"); subscribers.forEach(listener => listener()); } } as unknown as DynoControlRuntimeBridge;
  let adminAuthorized = false;
  Object.assign(bridge, { subscribe: (listener: () => void) => { subscribers.add(listener); return () => subscribers.delete(listener); } });
  Object.defineProperties(bridge, { adminAuthorized: { get: () => adminAuthorized }, authorizeAdmin: { value: async (adminToken: string) => { if (!adminToken.trim()) return { ok: false, error: "Admin token is required." }; const separator = adminPolicyEndpoint.includes("?") ? "&" : "?"; const remote = await fetchRemotePolicy(siteId, { baseUrl, fetch: options.fetch, endpoint: `${adminPolicyEndpoint}${separator}admin=1`, adminToken }); if (!remote) return { ok: false, error: "Admin authorization failed." }; activePolicy = remote.policy; activeArms = remote.arms; adminAuthorized = true; subscribers.forEach(listener => listener()); return { ok: true }; } } });
  result.mountControl = async container => { if (!controlEnabled) return () => undefined; const module = await loadControl(); if (stopped) return () => undefined; const cleanup = module.mount(bridge, container); let mounted = true; const unmount = () => { if (!mounted) return; mounted = false; controlCleanups.delete(unmount); cleanup(); }; controlCleanups.add(unmount); return unmount; };
  const unmountDrawer = () => { drawerCleanup?.(); drawerCleanup = undefined; };
  result.openControl = async mountTarget => { if (!controlEnabled) return; const module = await loadControl(); if (stopped) return; unmountDrawer(); const cleanup = module.mount(bridge, mountTarget); let mounted = true; const unmount = () => { if (!mounted) return; mounted = false; controlCleanups.delete(unmount); cleanup(); if (drawerCleanup === unmount) drawerCleanup = undefined; }; drawerCleanup = unmount; controlCleanups.add(unmount); try { sessionStorage.setItem(controlOpenKey, "1"); } catch { /* session storage may be unavailable */ } };
  result.closeControl = () => { unmountDrawer(); try { sessionStorage.removeItem(controlOpenKey); } catch { /* session storage may be unavailable */ } };
  const start = async () => {
    if (!root || !isSafeHref(policyUrl) || policyUrl.trim() === "#") return;
    const ast = options.ast ?? inferAstFromDOM(root, siteId); activeAst = ast;
    const environment: VerificationEnvironment = { ...(options.environment ?? { prefersReducedMotion: context.reducedMotionPref, performanceTier: context.network === "slow" ? "constrained" as const : "standard" as const, surgeMode: false }), ...(simulation.overrides.reducedMotion !== undefined ? { prefersReducedMotion: context.reducedMotionPref } : {}), context, localTimeZone: timeZone, ...(simulatedNow !== undefined ? { simulatedNow } : {}) }; activeEnvironment = environment;
    const catalog = BUILTIN_ARM_CATALOG[siteId] ?? Object.values(BUILTIN_ARM_CATALOG)[0].map((arm, index) => ({ ...arm, id: `local-${index + 1}`, sectionOrder: ast.sections.map(section => section.id), collapsedIds: [], copyOverrides: {} }));
    activeArms = catalog.filter(arm => verifyCandidateArm(ast, arm, environment).accepted); activePolicy = createInitialPolicyState(activeArms.map(arm => arm.id), Date.now());
    const endpointUrl = new URL(policyUrl, location.href); endpointUrl.searchParams.set("siteId", siteId); endpointUrl.searchParams.set("contextKey", encodeContextKey(context));
    endpointUrl.searchParams.set("holdoutRate", String(options.holdoutRate ?? 0.1));
    if (result.simulated || simulation.active) endpointUrl.searchParams.set("simulated", "1");
    const policyEndpoint = `${endpointUrl.pathname}${endpointUrl.search}`; adminPolicyEndpoint = policyEndpoint;
    rewardEndpoint = policyEndpoint.replace(/\/api\/policy(?:\?.*)?$/, "/api/reward");
    const configuredReward = options.rewardUrl ?? script?.dataset.dynoReward;
    if (configuredReward && isSafeHref(configuredReward) && configuredReward.trim() !== "#") { const reward = new URL(configuredReward, location.href); rewardEndpoint = `${reward.pathname}${reward.search}`; }
    const cachedSticky = readStickySelection(stickyId);
    if (!urlSim.simulated && cachedSticky?.arm && isValidMutationArmShape(cachedSticky.arm) && verifyCandidateArm(ast, cachedSticky.arm, environment).accepted) {
      const cachedArm = { ...cachedSticky.arm, motionTier: resolveEffectiveMotionTier(cachedSticky.arm.motionTier, environment) };
      const cachedApply = applyVariantToDOM(root, cachedArm, ast, environment);
      if (cachedApply.applied) { current = cachedArm; result.applied = true; result.armId = current.id; result.session = cachedSticky; attachTracker(ast); subscribers.forEach(listener => listener()); }
    }
    const remote = await fetchRemotePolicy(siteId, { baseUrl, fetch: options.fetch, endpoint: policyEndpoint });
    if (stopped) return;
    if (!remote) { syncMode = "local-fallback"; }
    if (remote) { syncMode = "remote-policy"; activePolicy = remote.policy; activeArms = remote.arms.filter(arm => verifyCandidateArm(ast, arm, environment).accepted); }
    const eligible = activeArms;
    const sticky = urlSim.simulated ? undefined : readStickySelection(stickyId);
    const stickyArm = sticky && (syncMode === "local-fallback" || sticky.policyVersion === activePolicy?.version) ? eligible.find(arm => arm.id === sticky.armId) ?? (sticky.arm && verifyCandidateArm(ast, sticky.arm, environment).accepted ? sticky.arm : undefined) : undefined;
    let clientHoldoutId: string | undefined;
    if (!stickyArm && remote?.selectedArmId && !remote.assignmentMode && eligible.length > 1) {
      const rate = Math.min(0.5, Math.max(0, options.holdoutRate ?? 0.1));
      if (rate > 0 && Math.random() < rate) clientHoldoutId = eligible[0].id;
    }
    const selectedId = stickyArm?.id ?? (remote?.assignmentMode ? eligible.find(arm => arm.id === remote.selectedArmId)?.id : undefined) ?? clientHoldoutId ?? (remote ? eligible.find(arm => arm.id === remote.selectedArmId)?.id : undefined) ?? selectVariantForContext(context, eligible, activePolicy!, { random: Math.random, now: Date.now, holdoutRate: options.holdoutRate ?? 0.1 }).armId;
    const chosen = eligible.find(arm => arm.id === selectedId) ?? (stickyArm?.id === selectedId ? stickyArm : undefined);
    if (!chosen) return;
    const sameArm = current?.id === chosen.id;
    current = { ...chosen, motionTier: resolveEffectiveMotionTier(chosen.motionTier, environment) };
    if (!sameArm) { if (result.applied) restoreDOMState(root); const applied = applyVariantToDOM(root, current, ast, environment); if (!applied.applied) return; }
    result.applied = true; result.armId = current.id; subscribers.forEach(listener => listener());
    const matchingSticky = Boolean(stickyArm && sticky?.armId === current.id);
    const reusableSticky = matchingSticky && Boolean(sticky?.sessionId) && hasFreshSessionToken(sticky?.sessionToken);
    writeStickySelection({ ...(reusableSticky && sticky ? sticky : {}), armId: current.id, arm: safeArm(current), policyVersion: activePolicy!.version, contextKey: encodeContextKey(context), ...(reusableSticky ? { rewardState: sticky?.rewardState, rewarded: sticky?.rewarded, ...(sticky?.goalName ? { goalName: sticky.goalName } : {}), ...(sticky?.goalValue !== undefined ? { goalValue: sticky.goalValue } : {}) } : {}), ...(reusableSticky ? { sessionId: sticky?.sessionId, sessionToken: sticky?.sessionToken } : remote ? { sessionId: remote.sessionId, sessionToken: remote.sessionToken } : {}) }, stickyId);
    result.session = readStickySelection(stickyId);
    attachTracker(ast);
  };
  result.stop = () => { if (stopped) return; stopped = true; tracker?.stop(); for (const cleanup of [...controlCleanups]) cleanup(); drawerCleanup = undefined; loaderCleanup?.(); loaderElement?.remove(); subscribers.clear(); if (root) restoreDOMState(root); };
  void start();
  const globalName = script?.dataset.dynoGlobal || "DynoDan"; (globalThis as typeof globalThis & Record<string, unknown>)[globalName] = result;
  let controlWasOpen = false; try { controlWasOpen = sessionStorage.getItem(controlOpenKey) === "1"; } catch { /* session storage may be unavailable */ }
  if (controlEnabled && typeof globalThis.location !== "undefined" && (new URLSearchParams(globalThis.location.search).get("dyno_control") === "1" || controlWasOpen)) void result.openControl().catch(() => undefined);
  return result;
}

if (typeof document !== "undefined" && document.currentScript?.hasAttribute("data-dyno-policy")) bootDynoFromScript();
