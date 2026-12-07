import { afterEach, describe, expect, it, vi } from "vitest";
import { unlinkSync } from "node:fs";
import { join } from "node:path";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, SIMULATED_REWARD_WEIGHT, createInitialPolicyState, encodeContextKey, recordReward, type BanditContext } from "../../src/engine";
import { applySimulation, buildSimulationUrl, parseSimulationParams, simulatedEpoch, simulationStickyId, stripSimulationParams } from "../../src/sdk/simulation";
import { bootDynoFromScript, parseSimulationOverrides } from "../../src/sdk/exporter";
import { applyVariantToDOM, restoreDOMState } from "../../src/sdk/domMutator";
import { readStickySelection, writeStickySelection } from "../../src/sdk/session";
import { PolicyStore } from "../../server/policyStore";

const context: BanditContext = { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false };
const ast = BUILTIN_TARGETS["cloud-saas"];
const arm = BUILTIN_ARM_CATALOG["cloud-saas"][0];
const files: string[] = [];
const cleanTestFile = (file: string) => { for (const target of [file, `${file}.secret`, `${file}.sync.tmp`, `${file}.1.tmp`, `${file}.2.tmp`]) { try { unlinkSync(target); } catch { /* cleanup */ } } };
afterEach(() => { window.history.replaceState(null, "", "/"); sessionStorage.clear(); document.body.innerHTML = ""; for (const file of files.splice(0)) cleanTestFile(file); });

describe("visitor simulation params", () => {
  it("accepts only allow-listed, well-formed overrides", () => {
    const parsed = parseSimulationParams("?dyno_region=in&dyno_date=2026-10-18&dyno_time=21:00&dyno_device=mobile&dyno_network=slow&dyno_motion=reduced&dyno_admin=1");
    expect(parsed.active).toBe(true);
    expect(parsed.overrides).toEqual({ region: "IN", date: "2026-10-18", time: "21:00", device: "mobile", network: "slow", reducedMotion: true });
    expect(parsed.simulatedNow).toBe(Date.UTC(2026, 9, 18, 21, 0));
    expect(parseSimulationParams("?dyno_region=FR&dyno_date=2026-02-30&dyno_time=25:00&dyno_device=<script>").active).toBe(false);
    expect(parseSimulationParams("?utm_source=x").active).toBe(false);
    expect(parseSimulationParams("?dyno_motion=unknown").active).toBe(false);
    expect(parseSimulationOverrides("?dyno_motion=reduced", "UTC").reducedMotionPref).toBe(true);
  });

  it("derives the time bucket from the simulated clock and keeps the real date when only time is given", () => {
    const night = applySimulation(context, parseSimulationParams("?dyno_time=21:00"));
    expect(night.timeBucket).toBe("night");
    expect(applySimulation(context, parseSimulationParams("?dyno_motion=reduced")).reducedMotionPref).toBe(true);
    expect(applySimulation({ ...context, reducedMotionPref: true }, parseSimulationParams("?dyno_motion=motion")).reducedMotionPref).toBe(false);
    const real = Date.UTC(2026, 0, 5, 9, 30);
    expect(simulatedEpoch({ time: "21:00" }, real)).toBe(Date.UTC(2026, 0, 5, 21, 0));
  });

  it("builds and strips simulation URLs without touching other params or unsafe schemes", () => {
    const url = buildSimulationUrl("http://localhost:4173/?tab=repos&dyno_region=US&dyno_motion=motion", { region: "IN", date: "2026-10-18", time: "21:00", reducedMotion: true });
    expect(url).toBe("http://localhost:4173/?tab=repos&dyno_region=IN&dyno_date=2026-10-18&dyno_time=21%3A00&dyno_motion=reduced");
    expect(stripSimulationParams(url!)).toBe("http://localhost:4173/?tab=repos");
    expect(buildSimulationUrl("javascript:alert(1)", { region: "IN" })).toBeUndefined();
  });
});

describe("simulated clock", () => {
  it("resolves the regional event from env.simulatedNow instead of Date.now()", () => {
    const host = document.createElement("main"); document.body.append(host);
    const environment = { context: { ...context, region: "IN" as const }, prefersReducedMotion: false, performanceTier: "standard" as const, surgeMode: false, localTimeZone: "UTC", simulatedNow: Date.UTC(2026, 9, 18, 21) };
    expect(applyVariantToDOM(host, arm, ast, environment).applied).toBe(true);
    expect(host.getAttribute("data-dyno-region-event")).toBe("in-10");
    restoreDOMState(host);
  });
});

describe("simulated boot", () => {
  it("applies URL overrides, isolates the sticky slot, and tags rewards as simulated", async () => {
    window.history.replaceState(null, "", "/?dyno_region=IN&dyno_date=2026-12-20&dyno_time=10:00");
    writeStickySelection({ armId: "real-visitor-arm", policyVersion: 1, contextKey: encodeContextKey(context), sessionId: "real" }, ast.siteId);
    const host = document.createElement("main"); document.body.append(host);
    const fetchMock = vi.fn(async () => new Response("unavailable", { status: 503 })) as unknown as typeof fetch;
    const boot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, context, fetch: fetchMock });
    expect(boot.simulation?.overrides.region).toBe("IN");
    expect(boot.context.region).toBe("IN");
    expect(boot.regionalEvent?.id).toBe("in-12");
    await vi.waitFor(() => expect(boot.applied).toBe(true));
    expect(readStickySelection(ast.siteId)?.sessionId).toBe("real");
    expect(readStickySelection(simulationStickyId(ast.siteId, boot.simulation!))).toBeDefined();
    boot.stop();
  });

  it("ignores URL overrides when the host opts out", () => {
    window.history.replaceState(null, "", "/?dyno_region=JP");
    const host = document.createElement("main"); document.body.append(host);
    const boot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, context, allowSimulationParams: false, fetch: vi.fn(async () => new Response("", { status: 503 })) as unknown as typeof fetch });
    expect(boot.simulation).toBeUndefined(); expect(boot.context.region).toBe("US");
    boot.stop();
  });

  it("marks the policy request simulated when motion preference is overridden", async () => {
    window.history.replaceState(null, "", "/?dyno_motion=reduced");
    const host = document.createElement("main"); document.body.append(host);
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => new Response("unavailable", { status: 503 }));
    const boot = bootDynoFromScript({ root: host, siteId: ast.siteId, ast, context, environment: { context, prefersReducedMotion: false, performanceTier: "standard", surgeMode: false }, fetch: fetchMock as unknown as typeof fetch });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(new URL(String(fetchMock.mock.calls[0][0]), window.location.href).searchParams.get("simulated")).toBe("1");
    boot.stop();
  });
});

describe("simulated reward weight", () => {
  it("counts simulated evidence at a fraction of a real reward", () => {
    const policy = createInitialPolicyState([arm.id], 0);
    const real = recordReward({ context, armId: arm.id, reward: 1, timestamp: 0 }, policy, { random: () => 0.5, now: () => 0 });
    const simulated = recordReward({ context, armId: arm.id, reward: 1, timestamp: 0, weight: SIMULATED_REWARD_WEIGHT }, policy, { random: () => 0.5, now: () => 0 });
    expect(real.contextPosteriors[encodeContextKey(context)][arm.id].alpha).toBe(2);
    expect(simulated.contextPosteriors[encodeContextKey(context)][arm.id].alpha).toBe(1.25);
    expect(() => recordReward({ context, armId: arm.id, reward: 1, weight: 0 }, policy, { random: () => 0.5, now: () => 0 })).toThrow(RangeError);
  });

  it("applies the weight server-side only when the reward is flagged simulated", async () => {
    const path = join("server", "data", `test-sim-${Date.now()}-${Math.random().toString(36).slice(2)}.json`); files.push(path);
    const store = new PolicyStore(path); store.getPolicy(ast.siteId);
    const state = store.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 1, sessionId: "sim-1", simulated: true }).state!;
    expect(state.policy.contextPosteriors[encodeContextKey(context)][arm.id].alpha).toBeCloseTo(1 + SIMULATED_REWARD_WEIGHT, 6);
    await store.flush();
  });
});
