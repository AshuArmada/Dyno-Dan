import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS } from "../../src/engine";
import { applyVariantToDOM, createDynoSDK, createEngagementTracker, exportPolicyJSON, generateEmbedSnippet, restoreDOMState, savePersistedSiteState, bootDynoFromScript, loadPersistedSiteState, clearPersistedSiteState } from "../../src/sdk";
import { createInitialPolicyState } from "../../src/engine";

const ast = BUILTIN_TARGETS["motion-studio"];
const arm = BUILTIN_ARM_CATALOG["motion-studio"][2];
const env = { context: { region: "US" as const, device: "desktop" as const, timeBucket: "day" as const, visitorType: "new" as const, network: "fast" as const, reducedMotionPref: false }, prefersReducedMotion: false, performanceTier: "standard" as const, surgeMode: false };
const tokenWithExpiry = (exp: number) => `${btoa(JSON.stringify({ exp })).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_")}.signature`;
afterEach(() => { vi.restoreAllMocks(); sessionStorage.clear(); });

function root() {
  const node = document.createElement("div");
  for (const section of ast.sections) {
    const article = document.createElement("article"); article.dataset.dynoSection = section.id;
    if (section.locked) article.dataset.dynoLock = "true";
    if (section.id === "studio-scene") article.append(document.createElement("canvas"));
    if (section === ast.sections[0]) {
      const button = document.createElement("button"); button.dataset.dynoCta = "true"; button.textContent = "Action"; article.append(button);
    }
    article.append(document.createElement("form")); node.append(article);
  }
  document.body.append(node); return node;
}

describe("portable DOM SDK", () => {
  it("applies variables and attributes while preserving locked/heavy node identity and rolls back", () => {
    const host = root(); const locked = host.querySelector("[data-dyno-section=studio-scene]")!; const canvas = locked.querySelector("canvas")!; const form = locked.querySelector("form")!;
    expect(applyVariantToDOM(host, arm, ast, env).applied).toBe(true);
    expect(host.style.getPropertyValue("--dyno-bg")).toBe(arm.themePalette.background); expect(host.dataset.dynoMotion).toBe("static-lite");
    expect((host.querySelector("[data-dyno-section=studio-hero]") as HTMLElement | null)?.style.order).toBe("0");
    expect(host.querySelector("[data-dyno-section=studio-scene]")).toBe(locked); expect(locked.querySelector("canvas")).toBe(canvas); expect(locked.querySelector("form")).toBe(form);
    restoreDOMState(host); expect(host.hasAttribute("data-dyno-layout")).toBe(false); expect(host.style.getPropertyValue("--dyno-bg")).toBe("");
    expect(host.style.display).toBe(""); expect(host.style.flexDirection).toBe("");
    host.remove();
  });
  it("renders the simulated month festival as safe SVG and removes it on restore", () => {
    const host = root(); const slot = document.createElement("div"); slot.dataset.dynoFestivalSlot = ""; host.prepend(slot);
    const simulated = { ...env, context: { ...env.context, region: "IN" as const }, localTimeZone: "UTC", simulatedNow: Date.UTC(2026, 9, 18) };
    expect(applyVariantToDOM(host, arm, ast, simulated).applied).toBe(true);
    const card = slot.querySelector<HTMLElement>("[data-dyno-festival-card]")!;
    expect(card).toBeTruthy(); expect(card.dataset.dynoMotif).toBe("diya"); expect(card.textContent).toContain("Diwali Season");
    expect(card.querySelector("svg path")).toHaveAttribute("d"); expect(card.querySelector("script, img, iframe")).toBeNull();
    restoreDOMState(host); expect(slot.querySelector("[data-dyno-festival-card]")).toBeNull(); host.remove();
  });
  it("makes a block-layout section host orderable and restores its layout", () => {
    const host = root();
    expect(host.style.display).toBe("");
    expect(applyVariantToDOM(host, arm, ast, env).applied).toBe(true);
    expect(host.style.display).toBe("flex");
    expect(host.style.flexDirection).toBe("column");
    restoreDOMState(host);
    expect(host.style.display).toBe("");
    expect(host.style.flexDirection).toBe("");
    host.remove();
  });
  it("hides collapsed movable sections and restores prior display and text when switching arms", () => {
    const host = root(); const section = ast.sections.find(item => !item.locked && item.kind !== "locked-scene" && !item.required && item.id !== ast.primaryCtaId)!; const target = host.querySelector<HTMLElement>(`[data-dyno-section="${section.id}"]`)!; target.style.display = "grid";
    const collapsed = { ...arm, id: "collapsed-test", collapsedIds: [section.id], copyOverrides: { [`${section.id}.heading`]: "Temporary heading" } };
    expect(applyVariantToDOM(host, collapsed, ast, { ...env, allowCopyOverrides: true }).applied).toBe(true); expect(target.style.display).toBe("none"); expect(target.dataset.dynoCollapsed).toBe("true");
    restoreDOMState(host); expect(target.style.display).toBe("grid"); expect(target.hasAttribute("data-dyno-collapsed")).toBe(false);
    const heading = target.querySelector("h1,h2,h3,h4,h5,h6"); if (heading) expect(heading.textContent).not.toBe("Temporary heading");
    host.remove();
  });
  it("supports session stickiness, secret-free policy export, and safe embed snippets", async () => {
    const { readStickySelection, writeStickySelection } = await import("../../src/sdk");
    writeStickySelection({ armId: "a", policyVersion: 1, contextKey: "US|desktop|day|new|fast|motion", rewardState: "bounced" }); expect(readStickySelection()?.armId).toBe("a"); expect(readStickySelection()?.rewardState).toBe("bounced"); expect(readStickySelection()?.sessionId).toBeTruthy();
    const json = exportPolicyJSON(createInitialPolicyState(["a"], 0), [arm], ast.siteId); expect(json).not.toContain("apiKey"); expect(JSON.parse(json).linksAreSafe).toBe(true);
    expect(generateEmbedSnippet({ sdkUrl: 'https://cdn/x"><bad', policyUrl: "https://cdn/p", targetSiteId: ast.siteId })).not.toContain("<bad");
    expect(generateEmbedSnippet({ targetSiteId: ast.siteId, baseUrl: "https://workbench.example/" })).toContain('src="https://workbench.example/dyno-sdk.global.js"');
    expect(generateEmbedSnippet({ targetSiteId: ast.siteId, baseUrl: "https://workbench.example/" })).toContain(`data-dyno-policy="https://workbench.example/api/policy?siteId=${encodeURIComponent(ast.siteId)}"`);
  });
  it("persists validated per-site state and never stores credentials", () => {
    localStorage.clear();
    const state = { version: 1, siteId: ast.siteId, arms: [arm], policy: createInitialPolicyState([arm.id], 10), evolvedCount: 2, updatedAt: 20 };
    expect(savePersistedSiteState(state)).toBe(true);
    expect(loadPersistedSiteState(ast.siteId)).toEqual(state);
    expect(localStorage.getItem(`dyno-dan-site:${ast.siteId}`)).not.toContain("apiKey");
    expect(localStorage.getItem(`dyno-dan-site:${ast.siteId}`)).not.toContain("secret");
    expect(savePersistedSiteState({ ...state, apiKey: "should-not-persist" } as typeof state)).toBe(false);
    clearPersistedSiteState(ast.siteId); expect(loadPersistedSiteState(ast.siteId)).toBeUndefined();
  });
  it("ignores corrupt or invalid persisted JSON safely", () => {
    const key = `dyno-dan-site:${ast.siteId}`;
    localStorage.setItem(key, "{"); expect(loadPersistedSiteState(ast.siteId)).toBeUndefined();
    localStorage.setItem(key, JSON.stringify({ version: 1, siteId: ast.siteId, arms: [{ id: "bad" }], policy: {}, evolvedCount: 0, updatedAt: 1 }));
    expect(loadPersistedSiteState(ast.siteId)).toBeUndefined();
  });
  it("accepts incremented policy versions after reset", () => {
    const state = { version: 1, siteId: ast.siteId, arms: [arm], policy: { ...createInitialPolicyState([arm.id], 10), version: 2 }, evolvedCount: 0, updatedAt: 20 };
    expect(savePersistedSiteState(state)).toBe(true); expect(loadPersistedSiteState(ast.siteId)?.policy.version).toBe(2);
  });
  it("disconnects observers and click listeners on tracker stop", () => {
    const host = root(); const disconnect = vi.fn(); const observe = vi.fn();
    class FakeObserver { constructor(_callback: IntersectionObserverCallback) {} observe = observe; disconnect = disconnect; unobserve() {} takeRecords() { return []; } }
    const tracker = createEngagementTracker(host, { intersectionObserver: FakeObserver as unknown as typeof IntersectionObserver, now: () => 123 }); const listener = vi.fn(); tracker.subscribe(listener); tracker.start();
    expect(observe).toHaveBeenCalled(); const button = host.querySelector("button[data-dyno-cta]")!; button.dispatchEvent(new MouseEvent("click", { bubbles: true })); expect(listener).toHaveBeenCalled(); tracker.stop(); expect(disconnect).toHaveBeenCalled(); const count = listener.mock.calls.length; button.dispatchEvent(new MouseEvent("click", { bubbles: true })); expect(listener).toHaveBeenCalledTimes(count); tracker.stop();
    host.remove();
  });
  it("emits one pagehide bounce without a CTA click and suppresses it after a click", () => {
    const host = root(); const tracker = createEngagementTracker(host); const events: string[] = []; tracker.subscribe(event => events.push(event.type)); tracker.start();
    window.dispatchEvent(new Event("pagehide"));
    expect(events.filter(type => type === "bounce")).toHaveLength(1);
    window.dispatchEvent(new Event("pagehide")); expect(events.filter(type => type === "bounce")).toHaveLength(1);
    tracker.stop(); host.remove();

    const clickedHost = root(); const clickedTracker = createEngagementTracker(clickedHost); const clickedEvents: string[] = []; clickedTracker.subscribe(event => clickedEvents.push(event.type)); clickedTracker.start();
    clickedHost.querySelector("button[data-dyno-cta]")?.dispatchEvent(new MouseEvent("click", { bubbles: true })); window.dispatchEvent(new Event("pagehide"));
    expect(clickedEvents).toContain("cta-click"); expect(clickedEvents).not.toContain("bounce"); clickedTracker.stop(); clickedHost.remove();
  });
  it("waits 5000ms before a hidden bounce and cancels when the visitor returns", () => {
    vi.useFakeTimers();
    const host = root(); const tracker = createEngagementTracker(host); const events: string[] = []; tracker.subscribe(event => events.push(event.type)); tracker.start();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" }); document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(4999); expect(events).not.toContain("bounce");
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" }); document.dispatchEvent(new Event("visibilitychange")); vi.advanceTimersByTime(10); expect(events).not.toContain("bounce");
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" }); document.dispatchEvent(new Event("visibilitychange")); vi.advanceTimersByTime(5000); expect(events.filter(event => event === "bounce")).toHaveLength(1);
    tracker.stop(); host.remove(); vi.useRealTimers();
  });
  it("exposes diagnostics and lifecycle events", () => {
    const host = root(); const events: string[] = []; const sdk = createDynoSDK({ root: host, ast, environment: env, onEvent: event => events.push(event.type) }); const unsubscribe = sdk.subscribe(event => events.push(`sub:${event.type}`));
    expect(sdk.applyVariant(arm).applied).toBe(true); sdk.startTracking(); host.querySelector("button[data-dyno-cta]")?.dispatchEvent(new MouseEvent("click", { bubbles: true })); sdk.stop(); unsubscribe();
    expect(events).toContain("variant-applied"); expect(events).toContain("sub:variant-applied"); expect(events).toContain("engagement"); expect(events).toContain("sdk-restored"); expect(sdk.getDiagnostics().eventCount).toBeGreaterThanOrEqual(3); host.remove();
  });
  it("applies density, collapse, regional event, and copy overrides then fully restores DOM state", () => {
    const host = root();
    const target = host.querySelector<HTMLElement>('[data-dyno-section="studio-hero"]')!;
    const heading = target.querySelector("h3") ?? target.appendChild(document.createElement("h3"));
    heading.textContent = "Original heading";
    const paragraph = target.appendChild(document.createElement("p")); paragraph.textContent = "Original text";
    const candidate = { ...arm, collapsedIds: ["studio-hero"], copyOverrides: { "studio-hero.heading": "Revised heading", "studio-hero.text": "Revised text" } };
    const envCopy = { ...env, allowCopyOverrides: true };
    expect(applyVariantToDOM(host, candidate, ast, envCopy).applied).toBe(true);
    expect(host.dataset.dynoDensity).toBe(candidate.density);
    expect(target.dataset.dynoCollapsed).toBe("true");
    expect(host.dataset.dynoRegionEvent).toMatch(/^us-/);
    expect(host.dataset.dynoRegionEventName).toBeTruthy(); expect(host.style.getPropertyValue("--dyno-event-accent")).toBeTruthy();
    expect(heading.textContent).toBe("Revised heading"); expect(paragraph.textContent).toBe("Revised text");
    restoreDOMState(host);
    expect(host.hasAttribute("data-dyno-density")).toBe(false); expect(host.hasAttribute("data-dyno-region-event")).toBe(false); expect(host.hasAttribute("data-dyno-region-event-name")).toBe(false); expect(host.style.getPropertyValue("--dyno-event-accent")).toBe("");
    expect(target.hasAttribute("data-dyno-collapsed")).toBe(false);
    expect(heading.textContent).toBe("Original heading"); expect(paragraph.textContent).toBe("Original text");
    host.remove();
  });
  it("scopes heading copy overrides to their section and restores the original text", () => {
    const host = document.createElement("div");
    const sections = ast.sections.filter(section => !section.locked && section.kind !== "locked-scene").slice(0, 2);
    const [section1, section2] = sections;
    expect(section1).toBeDefined(); expect(section2).toBeDefined();
    if (!section1 || !section2) throw new Error("Expected two mutable sections in the motion studio AST");
    const first = document.createElement("article"); first.dataset.dynoSection = section1.id;
    const firstHeading = document.createElement("h2"); firstHeading.textContent = "Section One"; first.append(firstHeading);
    const second = document.createElement("article"); second.dataset.dynoSection = section2.id;
    const secondHeading = document.createElement("h2"); secondHeading.textContent = "Section Two"; second.append(secondHeading);
    host.append(first, second); document.body.append(host);
    const candidate = { ...arm, copyOverrides: { [`${section2.id}.heading`]: "Updated Section Two" } };
    expect(applyVariantToDOM(host, candidate, ast, { ...env, allowCopyOverrides: true }).applied).toBe(true);
    expect(firstHeading.textContent).toBe("Section One");
    expect(secondHeading.textContent).toBe("Updated Section Two");
    restoreDOMState(host);
    expect(firstHeading.textContent).toBe("Section One");
    expect(secondHeading.textContent).toBe("Section Two");
    host.remove();
  });
  it("orders preceding non-section siblings and ignores unrelated navigation and link clicks", () => {
    const host = root(); const nav = document.createElement("nav"); const link = document.createElement("a"); link.href = "#elsewhere"; link.textContent = "Unrelated"; nav.append(link); host.prepend(nav);
    expect(applyVariantToDOM(host, arm, ast, env).applied).toBe(true);
    expect(nav.style.order).toBe("-1");
    const tracker = createEngagementTracker(host); const events: string[] = []; tracker.subscribe(event => events.push(event.type)); tracker.start();
    nav.click(); link.click(); expect(events).not.toContain("cta-click"); tracker.stop(); host.remove();
  });
  it("leaves locked non-section sibling hosts untouched while ordering siblings", () => {
    const host = root(); const locked = document.createElement("div"); locked.dataset.dynoLock = "true"; locked.style.order = "7"; host.prepend(locked);
    const ordinary = document.createElement("nav"); host.insertBefore(ordinary, host.children[1]);
    expect(applyVariantToDOM(host, arm, ast, env).applied).toBe(true);
    expect(locked.style.order).toBe("7"); expect(ordinary.style.order).toBe("-1");
    restoreDOMState(host); expect(locked.style.order).toBe("7"); host.remove();
  });
  it("keeps session stickiness isolated by target site", async () => {
    const { readStickySelection, writeStickySelection } = await import("../../src/sdk");
    writeStickySelection({ armId: "saas", policyVersion: 1, contextKey: "US|desktop|day|new|fast|motion" }, "cloud-saas");
    expect(readStickySelection("cloud-saas")?.armId).toBe("saas"); expect(readStickySelection("online-store")).toBeUndefined();
  });
  it("boots from inferred DOM and sends a remote bounce upgraded by a CTA click", async () => {
    const host = document.createElement("main"); const section = document.createElement("article"); section.dataset.dynoSection = "studio-hero";
    const heading = document.createElement("h1"); heading.textContent = "Hero"; const cta = document.createElement("button"); cta.dataset.dynoCta = "true"; cta.textContent = "Go"; section.append(heading, cta); host.append(section); document.body.append(host);
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === "POST") return new Response(JSON.stringify({ accepted: true }), { status: 200 });
      const state = createInitialPolicyState(["inferred-arm"], 1);
      const inferredArm = { ...BUILTIN_ARM_CATALOG["motion-studio"][0], id: "inferred-arm" };
      return new Response(JSON.stringify({ version: 1, siteId: "motion-studio", arms: [inferredArm], policy: state, evolvedCount: 0, updatedAt: 1, sessionId: "session-test", sessionToken: "token" }), { status: 200 });
    });
    const boot = bootDynoFromScript({ root: host, siteId: "motion-studio", fetch: fetchMock as typeof fetch, context: env.context });
    await vi.waitFor(() => expect(boot.applied).toBe(true));
    expect(boot.armId).toBe("inferred-arm");
    window.dispatchEvent(new Event("pagehide")); cta.click();
    await vi.waitFor(() => expect(fetchMock.mock.calls.filter(call => call[1]?.method === "POST")).toHaveLength(2));
    const payloads = fetchMock.mock.calls.filter(call => call[1]?.method === "POST").map(call => JSON.parse(String(call[1]?.body)));
    expect(payloads[0]).toMatchObject({ reward: 0 }); expect(payloads[1]).toMatchObject({ reward: 1, upgradeFromBounce: true });
    boot.stop(); host.remove();
  });

  it("preserves the bounced session and token across reload before upgrading on CTA click", async () => {
    const host = root();
    const policy = (sessionId: string, sessionToken: string) => {
      const selected = { ...BUILTIN_ARM_CATALOG[ast.siteId][0], id: "sticky-arm" };
      const state = createInitialPolicyState([selected.id], 1);
      return { version: 1, siteId: ast.siteId, arms: [selected], policy: state, evolvedCount: 0, updatedAt: 1, sessionId, sessionToken };
    };
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    let policyFetch = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input); requests.push({ url, init });
      if (init?.method === "POST") return new Response(JSON.stringify({ accepted: true }), { status: 200 });
      policyFetch += 1;
      return new Response(JSON.stringify(policy(policyFetch === 1 ? "session-A" : "session-B", tokenWithExpiry(Date.now() + 60_000))), { status: 200 });
    });
    const firstBoot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, fetch: fetchMock as typeof fetch, context: env.context });
    await vi.waitFor(() => expect(firstBoot.applied).toBe(true));
    window.dispatchEvent(new Event("pagehide"));
    await vi.waitFor(() => expect(requests.filter(item => item.init?.method === "POST")).toHaveLength(1));
    expect(JSON.parse(String(requests.find(item => item.init?.method === "POST")?.init?.body))).toMatchObject({ reward: 0, sessionId: "session-A" });
    firstBoot.stop();

    const secondBoot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, fetch: fetchMock as typeof fetch, context: env.context });
    await vi.waitFor(() => expect(secondBoot.applied).toBe(true));
    expect(secondBoot.session).toMatchObject({ sessionId: "session-A", sessionToken: expect.any(String), rewardState: "bounced" });
    const stickyToken = secondBoot.session?.sessionToken;
    host.querySelector("[data-dyno-cta]")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await vi.waitFor(() => expect(requests.filter(item => item.init?.method === "POST")).toHaveLength(2));
    const clickRequest = requests.filter(item => item.init?.method === "POST")[1];
    expect(JSON.parse(String(clickRequest.init?.body))).toMatchObject({ reward: 1, sessionId: "session-A", sessionToken: stickyToken, upgradeFromBounce: true });
    expect(new Headers(clickRequest.init?.headers).get("x-dyno-session-token")).toBe(stickyToken);
    secondBoot.stop(); host.remove();
  });

  it("renews expired sticky credentials while preserving fresh sticky bounce state", async () => {
    vi.useFakeTimers(); vi.setSystemTime(100_000);
    const host = root(); const { writeStickySelection } = await import("../../src/sdk");
    const selected = { ...BUILTIN_ARM_CATALOG[ast.siteId][0], id: "sticky-arm" }; const state = createInitialPolicyState([selected.id], 1);
    const remote = (sessionId: string, sessionToken: string) => ({ version: 1, siteId: ast.siteId, arms: [selected], policy: state, evolvedCount: 0, updatedAt: 1, sessionId, sessionToken });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(remote("remote-session", tokenWithExpiry(200_000))), { status: 200 }));
    writeStickySelection({ armId: selected.id, policyVersion: 1, contextKey: "US|desktop|day|new|fast|motion", sessionId: "expired-session", sessionToken: tokenWithExpiry(99_999), rewardState: "bounced" }, ast.siteId);
    const expiredBoot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, fetch: fetchMock as typeof fetch, context: env.context });
    await vi.waitFor(() => expect(expiredBoot.applied).toBe(true));
    expect(expiredBoot.session).toMatchObject({ sessionId: "remote-session", sessionToken: tokenWithExpiry(200_000), rewardState: "none" });
    expiredBoot.stop();

    writeStickySelection({ armId: selected.id, policyVersion: 1, contextKey: "US|desktop|day|new|fast|motion", sessionId: "fresh-session", sessionToken: tokenWithExpiry(200_000), rewardState: "bounced" }, ast.siteId);
    const freshBoot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, fetch: fetchMock as typeof fetch, context: env.context });
    await vi.waitFor(() => expect(freshBoot.applied).toBe(true));
    expect(freshBoot.session).toMatchObject({ sessionId: "fresh-session", sessionToken: tokenWithExpiry(200_000), rewardState: "bounced" });
    freshBoot.stop(); host.remove(); vi.useRealTimers();
  });

});
