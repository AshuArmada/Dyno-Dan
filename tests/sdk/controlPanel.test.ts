import { afterEach, describe, expect, it, vi } from "vitest";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, createInitialPolicyState } from "../../src/engine";
import { bootDynoFromScript, parseSimulationOverrides, type DynoControlRuntimeBridge } from "../../src/sdk/exporter";
import { mountOnSiteControlPanel } from "../../src/sdk/controlPanel";
import { writeStickySelection } from "../../src/sdk/session";

const ast = BUILTIN_TARGETS["motion-studio"];
const arm = BUILTIN_ARM_CATALOG[ast.siteId][0];
const context = { region: "US" as const, device: "desktop" as const, timeBucket: "day" as const, visitorType: "new" as const, network: "fast" as const, reducedMotionPref: false };
const environment = { context, prefersReducedMotion: false, performanceTier: "standard" as const, surgeMode: false };
const snapshot = { siteId: ast.siteId, syncMode: "remote-policy", activeArm: arm, motionTier: arm.motionTier, context: { ...context, timeZone: "UTC" }, ast, environment, policy: createInitialPolicyState([arm.id], 1), arms: [arm], recentEvents: [] };
const bridge = (overrides: Partial<DynoControlRuntimeBridge> = {}) => {
  const runtime = { getSnapshot: () => snapshot, adminAuthorized: false, authorizeAdmin: vi.fn(async () => ({ ok: false, error: "Admin authorization failed." })), previewArm: vi.fn(() => true), admitArm: vi.fn(async () => true), resetPolicy: vi.fn(async () => undefined), clearStickiness: vi.fn(), closeControl: vi.fn(), subscribe: vi.fn(() => () => undefined), evolve: vi.fn(async () => [arm]), breed: vi.fn(async () => arm) };
  Object.defineProperties(runtime, Object.getOwnPropertyDescriptors(overrides));
  return runtime as unknown as DynoControlRuntimeBridge;
};
afterEach(() => { document.body.replaceChildren(); document.querySelectorAll("[data-dyno-control-host]").forEach(element => element.remove()); sessionStorage.clear(); localStorage.clear(); history.replaceState({}, "", "/"); vi.restoreAllMocks(); });

describe("lazy on-site control panel", () => {
  it("applies allow-listed URL persona and festival clock overrides", async () => {
    history.replaceState({}, "", "/?dyno_region=IN&dyno_date=2026-10-18&dyno_time=21:00&dyno_device=mobile");
    expect(parseSimulationOverrides("?dyno_date=2026-02-30&dyno_network=fast", "UTC").simulatedNow).toBeUndefined();
    const host = document.createElement("main"); const slot = document.createElement("div"); slot.dataset.dynoFestivalSlot = ""; host.append(slot);
    const boot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, fetch: vi.fn(async () => new Response("unavailable", { status: 503 })) as typeof fetch });
    expect(boot.context.region).toBe("IN"); expect(boot.context.timeBucket).toBe("night"); expect(boot.context.device).toBe("mobile");
    expect(boot.regionalEvent?.name).toBe("Diwali Season"); expect(boot.simulated).toBe(true);
    await vi.waitFor(() => expect(slot.querySelector('[data-dyno-festival-card="true"]')).toBeTruthy());
    expect(slot.textContent).toContain("Diwali Season"); boot.stop();
  });
  it("applies a verified local variant when the shared policy is unavailable", async () => {
    const host = document.createElement("main");
    const boot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, environment, context, fetch: vi.fn(async () => new Response("unavailable", { status: 503 })) as typeof fetch });
    await vi.waitFor(() => expect(boot.applied).toBe(true));
    expect(boot.applied).toBe(true);
    expect(boot.armId).toBeTruthy();
    boot.stop();
  });

  it("pre-applies cached sticky arm synchronously and tracks goal conversions", async () => {
    const host = document.createElement("main"); const goal = vi.fn(); const requests: Array<{ url: string; init?: RequestInit }> = [];
    let resolvePolicy!: (response: Response) => void;
    const token = `${btoa(JSON.stringify({ exp: Date.now() + 60_000 }))}.signature`;
    writeStickySelection({ armId: arm.id, arm, policyVersion: 1, contextKey: "cached-context", sessionId: "cached-session", sessionToken: token }, ast.siteId);
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input); requests.push({ url, init });
      if (init?.method === "POST") return Promise.resolve(new Response(JSON.stringify({ accepted: true }), { status: 200 }));
      return new Promise<Response>(resolve => { resolvePolicy = resolve; });
    }) as typeof fetch;
    const boot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, environment, context, fetch: fetchMock, onGoal: goal });
    expect(boot.applied).toBe(true); expect(boot.armId).toBe(arm.id); expect(host.getAttribute("data-dyno-layout")).toBe(arm.layoutMode);
    resolvePolicy(new Response(JSON.stringify({ version: 1, siteId: ast.siteId, arms: [arm], policy: createInitialPolicyState([arm.id], 1), evolvedCount: 0, updatedAt: 1, sessionId: "remote-session", sessionToken: token, selectedArmId: arm.id }), { status: 200 }));
    await vi.waitFor(() => expect(boot.session?.sessionId).toBe("cached-session"));
    expect(boot.trackGoal?.("purchase", 49)).toBe(true);
    await vi.waitFor(() => expect(requests.some(item => item.init?.method === "POST")).toBe(true));
    const reward = requests.find(item => item.init?.method === "POST")!;
    expect(JSON.parse(String(reward.init?.body))).toMatchObject({ siteId: ast.siteId, armId: arm.id, reward: 1, goalName: "purchase", goalValue: 49 });
    expect(goal).toHaveBeenCalledWith({ siteId: ast.siteId, armId: arm.id, goalName: "purchase", goalValue: 49 });
    expect(sessionStorage.getItem(`dyno-dan-selection:${encodeURIComponent(ast.siteId)}`)).toContain('"goalName":"purchase"');
    boot.stop();
  });

  it("applies a client holdout for legacy remote responses without assignment mode", async () => {
    const host = document.createElement("main"); const baseline = { ...arm, id: "remote-baseline" }; const treatment = { ...arm, id: "remote-treatment", density: arm.density === "compact" ? "spacious" as const : "compact" as const };
    const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0.01); let boot: ReturnType<typeof bootDynoFromScript> | undefined; let requestedUrl = "";
    try {
      const fetchMock = (async (input: RequestInfo | URL) => { requestedUrl = String(input); return new Response(JSON.stringify({ version: 1, siteId: ast.siteId, arms: [baseline, treatment], policy: createInitialPolicyState([baseline.id, treatment.id], 1), evolvedCount: 0, updatedAt: 1, sessionId: "remote-session", selectedArmId: treatment.id }), { status: 200 }); }) as typeof fetch;
      boot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, environment, context, fetch: fetchMock, holdoutRate: 0.1 });
      await vi.waitFor(() => expect(boot?.applied).toBe(true));
      expect(boot.armId).toBe(baseline.id);
      expect(requestedUrl).toContain("holdoutRate=0.1");
    } finally {
      boot?.stop(); randomSpy.mockRestore();
    }
  });

  it("keeps rejected remote admissions previewed locally and reports the rejection", async () => {
    const host = document.createElement("main"); const section = document.createElement("section"); section.dataset.dynoSection = ast.primaryCtaId; const cta = document.createElement("button"); cta.dataset.dynoCta = "true"; section.append(cta); host.append(section); document.body.append(host);
    const calls: string[] = []; let runtime: DynoControlRuntimeBridge | undefined;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => { const url = String(input); calls.push(url); if (url.endsWith("/api/arms/admit")) return new Response(JSON.stringify({ ok: false, error: "Unauthorized" }), { status: 401 }); return new Response(JSON.stringify({ version: 1, siteId: ast.siteId, arms: [arm], policy: createInitialPolicyState([arm.id], 1), evolvedCount: 0, updatedAt: 1, sessionId: "sid" }), { status: 200 }); });
    const boot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, environment, context, fetch: fetchMock as typeof fetch, loadControl: async () => ({ mount: (value, target) => { runtime = value; return mountOnSiteControlPanel(value, target); } }) });
    await vi.waitFor(() => expect(boot.applied).toBe(true));
    const container = document.createElement("div"); document.body.append(container); await boot.mountControl(container);
    const shadow = container.querySelector("[data-dyno-control-host]")!.shadowRoot!;
    (shadow.querySelector("input[aria-label='Admin token (memory only)']") as HTMLInputElement).value = "bad-token";
    [...shadow.querySelectorAll("button")].find(button => button.textContent === "Breed New Variant (Genetic)")!.click();
    await vi.waitFor(() => expect(calls.some(url => url.endsWith("/api/arms/admit"))).toBe(true));
    await vi.waitFor(() => expect(shadow.textContent).toContain("Previewing locally, but shared server rejected publishing (check Admin Token)."));
    expect(boot.armId).not.toBe(arm.id);
    expect(runtime?.getSnapshot().recentEvents?.at(-1)).toMatchObject({ type: "remote-admit-failed" });
    const direct = { ...arm, id: "direct-rejected-arm" };
    await expect(runtime!.admitArm(direct, "bad-token")).resolves.toBe(false);
    expect(runtime!.getSnapshot().activeArm?.id).toBe(direct.id);
    expect(runtime!.getSnapshot().recentEvents?.at(-1)).toMatchObject({ type: "remote-admit-failed", armId: direct.id });
    boot.stop(); host.remove();
  });

  it("does not load for regular visits, auto-opens only when requested, and respects disable switches", async () => {
    const load = vi.fn(async () => ({ mount: vi.fn(() => () => undefined) }));
    const normal = bootDynoFromScript({ root: document.body, controlUrl: "/dyno-control.global.js", loadControl: load }); await Promise.resolve(); expect(load).not.toHaveBeenCalled(); normal.stop();
    history.replaceState({}, "", "/?dyno_control=1"); const auto = bootDynoFromScript({ root: document.body, controlUrl: "/dyno-control.global.js", loadControl: load }); await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1)); auto.stop();
    history.replaceState({}, "", "/?dyno_control=1"); const off = document.createElement("script"); off.dataset.dynoControl = "off"; const disabled = bootDynoFromScript({ script: off, root: document.body, loadControl: load }); await Promise.resolve(); expect(load).toHaveBeenCalledTimes(1); disabled.stop();
    const optionDisabled = bootDynoFromScript({ root: document.body, controlEnabled: false, loadControl: load }); await Promise.resolve(); expect(load).toHaveBeenCalledTimes(1); optionDisabled.stop();
  });

  it("isolates panel clicks, clears provider secrets on switch, and stores no secret", () => {
    const host = document.createElement("main"); document.body.append(host); const listener = vi.fn(); host.addEventListener("click", listener);
    const cleanup = mountOnSiteControlPanel(bridge(), host); const shadow = host.querySelector("[data-dyno-control-host]")?.shadowRoot; expect(shadow).toBeTruthy();
    const key = shadow!.querySelector("input[placeholder='API key (memory only)']") as HTMLInputElement; key.value = "secret-value";
    const provider = shadow!.querySelector("select[aria-label='LLM provider']") as HTMLSelectElement; provider.value = "ollama"; provider.dispatchEvent(new Event("change", { bubbles: true })); expect(key.value).toBe("");
    [...shadow!.querySelectorAll("button")].find(button => button.textContent === "Refresh Snapshot")!.click(); expect(listener).not.toHaveBeenCalled(); expect(sessionStorage.length + localStorage.length).toBe(0); cleanup();
  });

  it("locks shared policy details until admin authorization succeeds", async () => {
    let authorized = false; const listeners = new Set<() => void>();
    const runtime = bridge({ get adminAuthorized() { return authorized; }, authorizeAdmin: vi.fn(async token => { authorized = token === "correct-admin"; listeners.forEach(listener => listener()); return { ok: authorized }; }), subscribe: vi.fn(listener => { listeners.add(listener); return () => listeners.delete(listener); }) });
    const cleanup = mountOnSiteControlPanel(runtime); const shadow = document.querySelector("[data-dyno-control-host]")!.shadowRoot!;
    expect(shadow.textContent).toContain("Enter admin token and unlock to view full context posteriors and policy snapshot."); expect((shadow.querySelector("textarea[aria-label='Read-only policy snapshot']") as HTMLTextAreaElement).value).toBe("Admin unlock required.");
    (shadow.querySelector("input[aria-label='Admin token (memory only)']") as HTMLInputElement).value = "correct-admin";
    [...shadow.querySelectorAll("button")].find(button => button.textContent === "Unlock Admin View")!.click();
    await vi.waitFor(() => expect((shadow.querySelector("textarea[aria-label='Read-only policy snapshot']") as HTMLTextAreaElement).value).toContain("contextPosteriors")); cleanup();
  });

  it("provides inline mount cleanup and releases it on stop", async () => {
    const container = document.createElement("div"); document.body.append(container);
    const boot = bootDynoFromScript({ root: document.body, controlEnabled: true, loadControl: async () => ({ mount: mountOnSiteControlPanel }) });
    const unmount = await boot.mountControl(container); expect(container.querySelector("[data-dyno-control-host]")).toBeTruthy(); unmount(); expect(container.querySelector("[data-dyno-control-host]")).toBeNull();
    await boot.mountControl(container); boot.stop(); expect(container.querySelector("[data-dyno-control-host]")).toBeNull();
  });

  it("marks only an unanchored Shadow DOM host as floating", async () => {
    const boot = bootDynoFromScript({ root: document.body, controlEnabled: true, loadControl: async () => ({ mount: mountOnSiteControlPanel }) });
    await boot.openControl();
    const floatingHost = document.querySelector("[data-dyno-control-host]")!;
    expect(floatingHost.classList.contains("floating")).toBe(true);
    boot.closeControl();
    const container = document.createElement("div"); document.body.append(container);
    await boot.mountControl(container);
    const inlineHost = container.querySelector("[data-dyno-control-host]")!;
    expect(inlineHost.classList.contains("floating")).toBe(false);
    boot.stop();
  });

  it("keeps the floating drawer open through stop and clears it only on explicit close", async () => {
    const siteId = "spa-site"; const key = `dyno-control-open:${encodeURIComponent(siteId)}`; const mount = vi.fn(mountOnSiteControlPanel); const loadControl = async () => ({ mount });
    const first = bootDynoFromScript({ root: document.body, siteId, loadControl }); await first.openControl(); expect(sessionStorage.getItem(key)).toBe("1"); first.stop(); expect(sessionStorage.getItem(key)).toBe("1");
    const second = bootDynoFromScript({ root: document.body, siteId, loadControl }); await vi.waitFor(() => expect(mount).toHaveBeenCalledTimes(2)); expect(document.querySelector("[data-dyno-control-host]")).toBeTruthy();
    const shadow = document.querySelector("[data-dyno-control-host]")!.shadowRoot!; [...shadow.querySelectorAll("button")].find(button => button.textContent === "Close")!.click(); expect(sessionStorage.getItem(key)).toBeNull(); expect(document.querySelector("[data-dyno-control-host]")).toBeNull(); second.stop();
  });

  it("runs the Test & Insights sandbox without changing live persistence", () => {
    const cleanup = mountOnSiteControlPanel(bridge()); const shadow = document.querySelector("[data-dyno-control-host]")!.shadowRoot!;
    [...shadow.querySelectorAll<HTMLButtonElement>("[role=tab]")].find(button => button.textContent === "Test & Insights")!.click();
    [...shadow.querySelectorAll("button")].find(button => button.textContent === "Run Site Simulation")!.click();
    expect(shadow.textContent).toContain("Simulated 50 visitors"); expect(sessionStorage.length + localStorage.length).toBe(0); cleanup();
  });

  it("previews a selected arm immediately from both the selector and variant cards", () => {
    const second = { ...arm, id: "second-verified-arm" }; const runtime = bridge({ getSnapshot: () => ({ ...snapshot, arms: [arm, second] }) });
    const cleanup = mountOnSiteControlPanel(runtime); const shadow = document.querySelector("[data-dyno-control-host]")!.shadowRoot!;
    const select = shadow.querySelector("select[aria-label='Preview verified arm']") as HTMLSelectElement; select.value = second.id; select.dispatchEvent(new Event("change", { bubbles: true })); expect(runtime.previewArm).toHaveBeenCalledWith(second);
    [...shadow.querySelectorAll<HTMLButtonElement>("button")].find(button => button.getAttribute("aria-label") === `Preview variant ${arm.id}`)!.click(); expect(runtime.previewArm).toHaveBeenCalledWith(arm); cleanup();
  });

  it("does not mount a control panel if stopped while its bundle is loading", async () => {
    let resolveLoad!: (module: { mount: typeof mountOnSiteControlPanel }) => void;
    const mount = vi.fn(mountOnSiteControlPanel);
    const boot = bootDynoFromScript({ root: document.body, controlEnabled: true, loadControl: () => new Promise(resolve => { resolveLoad = resolve; }) });
    const open = boot.openControl();
    const container = document.createElement("div"); document.body.append(container);
    const inline = boot.mountControl(container);
    boot.stop();
    resolveLoad({ mount });
    await Promise.all([open, inline]);
    expect(mount).not.toHaveBeenCalled();
    expect(document.querySelector("[data-dyno-control-host]")).toBeNull();
  });

  it("evolves and previews verified variants, forwards admin tokens, and runs genetic breeding", async () => {
    const host = document.createElement("main"); const section = document.createElement("section"); section.dataset.dynoSection = ast.primaryCtaId; const cta = document.createElement("button"); cta.dataset.dynoCta = "true"; section.append(cta); host.append(section); document.body.append(host);
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => { const url = String(input); calls.push({ url, init }); if (!init?.method || init.method === "GET") return new Response(JSON.stringify({ version: 1, siteId: ast.siteId, arms: [arm], policy: createInitialPolicyState([arm.id], 1), evolvedCount: 0, updatedAt: 1, sessionId: "sid" }), { status: 200 }); return new Response(JSON.stringify({ accepted: true }), { status: 200 }); });
    const boot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, environment, context, fetch: fetchMock as typeof fetch, loadControl: async () => ({ mount: mountOnSiteControlPanel }) });
    await vi.waitFor(() => expect(boot.applied).toBe(true)); const container = document.createElement("div"); document.body.append(container); await boot.mountControl(container); const shadow = container.querySelector("[data-dyno-control-host]")!.shadowRoot!;
    (shadow.querySelector("input[placeholder='API key (memory only)']") as HTMLInputElement).value = "temporary-secret";
    (shadow.querySelector("input[aria-label='Admin token (memory only)']") as HTMLInputElement).value = "admin-secret";
    [...shadow.querySelectorAll("button")].find(button => button.textContent === "Evolve Variants with AI")!.click();
    await vi.waitFor(() => expect(calls.some(call => call.url.endsWith("/api/arms/admit"))).toBe(true));
    const previewSelect = shadow.querySelector("select[aria-label='Preview verified arm']") as HTMLSelectElement; previewSelect.value = arm.id; [...shadow.querySelectorAll("button")].find(button => button.textContent === "Preview Arm")!.click(); expect(boot.armId).toBe(arm.id);
    [...shadow.querySelectorAll("button")].find(button => button.textContent === "Reset Policy")!.click(); [...shadow.querySelectorAll("button")].find(button => button.textContent === "Breed New Variant (Genetic)")!.click();
    await vi.waitFor(() => expect(calls.some(call => call.url.endsWith("/api/reset"))).toBe(true));
    expect(calls.filter(call => call.url.endsWith("/api/arms/admit") || call.url.endsWith("/api/reset")).every(call => new Headers(call.init?.headers).get("x-dyno-admin-token") === "admin-secret")).toBe(true);
    const selectionKey = `dyno-dan-selection:${encodeURIComponent(ast.siteId)}`;
    expect(sessionStorage.getItem(selectionKey)).toBeTruthy();
    expect([...Array.from({ length: sessionStorage.length }, (_, index) => sessionStorage.getItem(sessionStorage.key(index) ?? "") ?? ""), ...Array.from({ length: localStorage.length }, (_, index) => localStorage.getItem(localStorage.key(index) ?? "") ?? "")].join("\n")).not.toMatch(/temporary-secret|admin-secret|apiKey|sessionToken/i);
    [...shadow.querySelectorAll("button")].find(button => button.textContent === "Clear Stickiness")!.click();
    expect(sessionStorage.getItem(selectionKey)).toBeNull(); expect(sessionStorage.length + localStorage.length).toBe(0);
    boot.stop(); host.remove();
  });
});
