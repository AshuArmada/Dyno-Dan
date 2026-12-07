import { afterEach, describe, expect, it } from "vitest";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PolicyStore } from "../../server/policyStore";
import { createPolicyServer } from "../../server";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, SIMULATED_REWARD_WEIGHT, encodeContextKey } from "../../src/engine";
import type { BanditContext } from "../../src/engine";

const context: BanditContext = { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false };
const ast = BUILTIN_TARGETS["cloud-saas"];
const arm = BUILTIN_ARM_CATALOG["cloud-saas"][0];
const environment = { context, prefersReducedMotion: false, performanceTier: "standard" as const, surgeMode: false };
const files: string[] = [];
const pendingFlushes: Array<() => Promise<void>> = [];
const dataFile = () => { const path = join("server", "data", `test-policy-${Date.now()}-${Math.random().toString(36).slice(2)}.json`); files.push(path); return path; };
const trackServer = (server: ReturnType<typeof createPolicyServer>) => { pendingFlushes.push(() => (server as typeof server & { flush: () => Promise<void> }).flush()); return server; };
const trackStore = (store: PolicyStore) => { pendingFlushes.push(() => store.flush()); return store; };
afterEach(async () => {
  for (const flush of pendingFlushes.splice(0)) { try { await flush(); } catch { /* test cleanup */ } }
  for (const file of files.splice(0)) { for (const target of [file, `${file}.secret`, `${file}.sync.tmp`, ...Array.from({ length: 10 }, (_, index) => `${file}.${index + 1}.tmp`)]) { try { unlinkSync(target); } catch { /* test cleanup */ } } }
});

describe("shared policy backend", () => {
  it("validates Vercel JSON and enforces simulated weighting from the signed session claim", async () => {
    expect(() => JSON.parse(readFileSync("vercel.json", "utf8"))).not.toThrow();
    const server = createPolicyServer({ dataPath: dataFile(), tokenSecret: "simulated-claim-secret" }); await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
    const address = server.address(); if (!address || typeof address === "string") throw new Error("server did not bind"); const base = `http://127.0.0.1:${address.port}`;
    const store = (server as typeof server & { policyStore: PolicyStore }).policyStore;
    try {
      const post = (payload: unknown) => fetch(`${base}/api/reward`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      for (const bodySimulated of [undefined, false]) {
        const policyResponse = await fetch(`${base}/api/policy?siteId=${ast.siteId}&simulated=1`);
        const policy = await policyResponse.json() as { sessionId: string; sessionToken: string };
        const payload = { siteId: ast.siteId, context, armId: arm.id, reward: 1, sessionId: policy.sessionId, sessionToken: policy.sessionToken, ...(bodySimulated !== undefined ? { simulated: bodySimulated } : {}) };
        expect((await post(payload)).status).toBe(200);
      }
      const posterior = store.getPolicy(ast.siteId)!.policy.contextPosteriors[encodeContextKey(context)][arm.id];
      expect(posterior.alpha).toBeCloseTo(1 + 2 * SIMULATED_REWARD_WEIGHT, 6);
      expect(posterior.beta).toBe(1);
    } finally { await (server as typeof server & { flush: () => Promise<void> }).flush(); server.close(); }
  });
  it("shares persisted Visitor A learning with Visitor C and upgrades bounce to click once", async () => {
    const path = dataFile(); const visitorA = new PolicyStore(path); visitorA.getPolicy(ast.siteId);
    visitorA.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: "visitor-a" });
    await visitorA.flush();
    const visitorC = new PolicyStore(path); const bounced = visitorC.getPolicy(ast.siteId)!;
    expect(bounced.policy.contextPosteriors[encodeContextKey(context)][arm.id].beta).toBe(2);
    const converted = visitorC.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 1, sessionId: "visitor-a" }).state!;
    expect(converted.policy.contextPosteriors[encodeContextKey(context)][arm.id]).toMatchObject({ alpha: 2, beta: 1 });
    const duplicate = visitorC.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 1, sessionId: "visitor-a" }).state!;
    expect(duplicate.policy.contextPosteriors[encodeContextKey(context)][arm.id]).toMatchObject({ alpha: 2, beta: 1 });
    await visitorC.flush();
  });
  it("serves HTTP policy, verifies session/admin tokens, rejects unsafe arms, and increments reset version", async () => {
    const path = dataFile(); const server = createPolicyServer({ dataPath: path, adminSecret: "test-admin-secret" }); await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
    const address = server.address(); if (!address || typeof address === "string") throw new Error("server did not bind");
    const base = `http://127.0.0.1:${address.port}`;
    try {
      const health = await fetch(`${base}/api/health`); expect((await health.json()).ok).toBe(true);
      const policyResponse = await fetch(`${base}/api/policy?siteId=${ast.siteId}`); expect(policyResponse.ok).toBe(true); const policy = await policyResponse.json() as { sessionId: string; sessionToken: string; policy: { version: number } };
      const post = (url: string, payload: unknown, headers: Record<string, string> = {}) => fetch(`${base}${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(payload) });
      expect((await post("/api/reset", { siteId: ast.siteId })).status).toBe(401);
      await post("/api/arms/admit", { siteId: ast.siteId, arm, ast, environment }, { "x-dyno-admin-token": "test-admin-secret" });
      const reward = { siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: policy.sessionId, sessionToken: policy.sessionToken };
      expect((await post("/api/reward", { ...reward, sessionToken: "bad" })).status).toBe(401);
      expect((await post("/api/reward", reward)).ok).toBe(true);
      const upgrade = await post("/api/reward", { ...reward, reward: 1, upgradeFromBounce: true }); expect(upgrade.ok).toBe(true); expect(await upgrade.json()).toEqual({ accepted: true });
      const publicState = await (await fetch(`${base}/api/policy?siteId=${ast.siteId}`)).json() as { policy: { contextPosteriors: Record<string, unknown> }; evolvedCount: number };
      expect(publicState.policy.contextPosteriors).toEqual({}); expect(publicState.evolvedCount).toBe(0);
      const bucketResponse = await fetch(`${base}/api/policy?siteId=${ast.siteId}&contextKey=${encodeURIComponent(encodeContextKey(context))}`); expect(bucketResponse.status).toBe(200);
      const bucketState = await bucketResponse.json() as { selectedArmId: string; assignmentMode: "holdout-control" | "bandit"; policy: { globalPriors: Record<string, { alpha: number; beta: number }>; contextPosteriors: Record<string, unknown> } };
      expect(bucketState.selectedArmId).toBeTruthy(); expect(["holdout-control", "bandit"]).toContain(bucketState.assignmentMode); expect(bucketState.policy.contextPosteriors).toEqual({});
      const configuredHoldout = await fetch(`${base}/api/policy?siteId=${ast.siteId}&contextKey=${encodeURIComponent(encodeContextKey(context))}&holdoutRate=0.5`);
      const configuredState = await configuredHoldout.json() as { selectedArmId: string; assignmentMode: string };
      expect(configuredHoldout.ok).toBe(true); expect(configuredState.selectedArmId).toBeTruthy(); expect(["holdout-control", "bandit"]).toContain(configuredState.assignmentMode);
      expect(Object.values(bucketState.policy.globalPriors).every(prior => prior.alpha === 1 && prior.beta === 1)).toBe(true);
      expect((await fetch(`${base}/api/policy?siteId=${ast.siteId}&admin=1`)).status).toBe(401);
      const state = await (await fetch(`${base}/api/policy?siteId=${ast.siteId}&admin=1`, { headers: { "x-dyno-admin-token": "test-admin-secret" } })).json();
      expect(state.policy.contextPosteriors[encodeContextKey(context)][arm.id]).toMatchObject({ alpha: 2, beta: 1 });
      const unsafe = { ...arm, sectionOrder: arm.sectionOrder.filter(id => id !== ast.primaryCtaId) };
      const rejected = await post("/api/arms/admit", { siteId: ast.siteId, arm: unsafe, ast, environment }, { authorization: "Bearer test-admin-secret" }); expect(rejected.status).toBe(422);
      const oldVersion = state.policy.version; const reset = await post("/api/reset", { siteId: ast.siteId }, { "x-dyno-admin-token": "test-admin-secret" }); expect(reset.ok).toBe(true); expect((await reset.json()).policy.version).toBe(oldVersion + 1);
      expect((await post("/api/reward", reward)).status).toBe(401);
      await (server as typeof server & { flush: () => Promise<void> }).flush();
    } finally { server.close(); }
  });
  it("keeps session signing stable across restarts with env and option secrets", async () => {
    const path = dataFile(); const previous = process.env.DYNO_TOKEN_SECRET; process.env.DYNO_TOKEN_SECRET = "env-token-secret";
    const start = async (options: Parameters<typeof createPolicyServer>[0] = {}) => { const server = trackServer(createPolicyServer({ dataPath: path, ...options })); await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); }); const address = server.address(); if (!address || typeof address === "string") throw new Error("server did not bind"); return { server, base: `http://127.0.0.1:${address.port}` }; };
    try {
      const first = await start(); const policy = await (await fetch(`${first.base}/api/policy?siteId=${ast.siteId}`)).json() as { sessionId: string; sessionToken: string }; first.server.close();
      const second = await start(); const reward = await fetch(`${second.base}/api/reward`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: policy.sessionId, sessionToken: policy.sessionToken }) }); expect(reward.status).toBe(200); second.server.close();
      const third = await start({ tokenSecret: "option-token-secret" }); const optionPolicy = await (await fetch(`${third.base}/api/policy?siteId=${ast.siteId}`)).json() as { sessionId: string; sessionToken: string }; third.server.close();
      const fourth = await start({ tokenSecret: "option-token-secret" }); const optionReward = await fetch(`${fourth.base}/api/reward`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: optionPolicy.sessionId, sessionToken: optionPolicy.sessionToken }) }); expect(optionReward.status).toBe(200); fourth.server.close();
    } finally { if (previous === undefined) delete process.env.DYNO_TOKEN_SECRET; else process.env.DYNO_TOKEN_SECRET = previous; }
  });
  it("issues and accepts tokens using the injected clock", async () => {
    const server = trackServer(createPolicyServer({ dataPath: dataFile(), now: () => 10_000, tokenSecret: "clock-token-secret" })); await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
    const address = server.address(); if (!address || typeof address === "string") throw new Error("server did not bind"); const base = `http://127.0.0.1:${address.port}`;
    try {
      const policy = await (await fetch(`${base}/api/policy?siteId=${ast.siteId}`)).json() as { sessionId: string; sessionToken: string };
      const reward = await fetch(`${base}/api/reward`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: policy.sessionId, sessionToken: policy.sessionToken }) });
      expect(reward.status).toBe(200);
    } finally { server.close(); }
  });
  it("pins trusted-hop rate limiting to the rightmost valid proxy hop", async () => {
    const path = dataFile(); const server = trackServer(createPolicyServer({ dataPath: path, trustProxy: true, trustedHops: 1, rateLimit: 1, rateWindowMs: 60_000 })); await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
    const address = server.address(); if (!address || typeof address === "string") throw new Error("server did not bind"); const base = `http://127.0.0.1:${address.port}`;
    try {
      const first = await fetch(`${base}/api/policy?siteId=${ast.siteId}`, { headers: { "x-forwarded-for": "10.0.1.1, 198.51.100.10" } }); expect(first.status).toBe(200);
      const second = await fetch(`${base}/api/policy?siteId=${ast.siteId}`, { headers: { "x-forwarded-for": "10.0.2.1, 198.51.100.10" } }); expect(second.status).toBe(429);
    } finally { server.close(); }
  });
  it("expires old sessions and bounds retained sessions per site", async () => {
    const path = dataFile(); let now = 10_000;
    const store = new PolicyStore(path, { now: () => now, sessionTtlMs: 100, maxSessionsPerSite: 2 });
    for (const sessionId of ["first", "second"]) store.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId });
    now += 1;
    store.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: "third" });
    await store.flush();
    let persisted = JSON.parse(readFileSync(path, "utf8")) as { sessionRewards: Record<string, Record<string, unknown>> };
    expect(Object.keys(persisted.sessionRewards[ast.siteId])).toEqual(["second", "third"]);
    now += 100;
    store.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: "fresh" });
    await store.flush();
    persisted = JSON.parse(readFileSync(path, "utf8")) as { sessionRewards: Record<string, Record<string, unknown>> };
    expect(Object.keys(persisted.sessionRewards[ast.siteId])).toEqual(["fresh"]);
  });
  it("does not initialize unknown sites and ignores caller ASTs for canonical admission", async () => {
    const path = dataFile(); const store = new PolicyStore(path);
    expect(store.getPolicy("__proto__")).toBeUndefined(); expect(store.getPolicy("unknown-site")).toBeUndefined();
    expect(store.admitArm({ siteId: ast.siteId, arm: { ...arm, id: "canonical-check" }, ast: { ...ast, primaryCtaId: "missing" }, environment }).accepted).toBe(true);
    expect(store.recordSessionReward({ siteId: ast.siteId, context, armId: "never-admitted", reward: 1, sessionId: "some-session" }).accepted).toBe(false);
    await store.flush(); expect(existsSync(path)).toBe(true);
    const unknownPath = dataFile(); const unknownStore = new PolicyStore(unknownPath); expect(unknownStore.getPolicy("unknown-site")).toBeUndefined(); await unknownStore.flush(); expect(existsSync(unknownPath)).toBe(false);
  });
  it("accepts bounce and click upgrades for retired arms but rejects never-admitted arms", async () => {
    const path = dataFile(); const store = new PolicyStore(path); const state = store.getPolicy(ast.siteId)!; await store.flush();
    writeFileSync(path, JSON.stringify({ sites: { [ast.siteId]: { ...state, retiredArmIds: ["retired-arm"] } }, sessionRewards: {} }), "utf8");
    const reloaded = trackStore(new PolicyStore(path));
    expect(reloaded.recordSessionReward({ siteId: ast.siteId, context, armId: "retired-arm", reward: 0, sessionId: "retired-session" }).accepted).toBe(true);
    const upgraded = reloaded.recordSessionReward({ siteId: ast.siteId, context, armId: "retired-arm", reward: 1, sessionId: "retired-session" });
    expect(upgraded.accepted).toBe(true); expect(upgraded.state?.arms.some(item => item.id === "retired-arm")).toBe(false);
    expect(reloaded.recordSessionReward({ siteId: ast.siteId, context, armId: "never-admitted", reward: 1, sessionId: "unknown-session" }).accepted).toBe(false);
  });
  it("enforces origin allowlists and policy request rate limits", async () => {
    const path = dataFile(); const server = createPolicyServer({ dataPath: path, allowedOrigins: ["https://allowed.example"], rateLimit: 1, rateWindowMs: 60_000 }); await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
    const address = server.address(); if (!address || typeof address === "string") throw new Error("server did not bind"); const base = `http://127.0.0.1:${address.port}`;
    try {
      expect((await fetch(`${base}/api/health`, { headers: { origin: "https://blocked.example" } })).status).toBe(403);
      const headers = { origin: "https://allowed.example" };
      expect((await fetch(`${base}/api/policy?siteId=${ast.siteId}`, { headers })).status).toBe(200);
      expect((await fetch(`${base}/api/policy?siteId=${ast.siteId}`, { headers })).status).toBe(429);
    } finally { await (server as typeof server & { flush: () => Promise<void> }).flush(); server.close(); }
  });
  it("allows same-origin reward POSTs with an empty allowlist and rejects cross-origin POSTs", async () => {
    const server = trackServer(createPolicyServer({ dataPath: dataFile(), allowedOrigins: [], tokenSecret: "cors-test-secret" })); await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
    const address = server.address(); if (!address || typeof address === "string") throw new Error("server did not bind"); const base = `http://127.0.0.1:${address.port}`;
    try {
      const policy = await (await fetch(`${base}/api/policy?siteId=${ast.siteId}`)).json() as { sessionId: string; sessionToken: string };
      const payload = { siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: policy.sessionId, sessionToken: policy.sessionToken };
      const sameOrigin = await fetch(`${base}/api/reward`, { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify(payload) });
      expect(sameOrigin.status).toBe(200);
      const crossOrigin = await fetch(`${base}/api/reward`, { method: "POST", headers: { origin: "https://attacker.example", "content-type": "application/json" }, body: JSON.stringify(payload) });
      expect(crossOrigin.status).toBe(403);
    } finally { server.close(); }
  });
  it("does not register process signal listeners when servers are constructed", () => {
    const signals = ["SIGTERM", "SIGINT", "beforeExit"] as const;
    const listenerCount = (signal: typeof signals[number]) => (process as unknown as { listenerCount(event: string): number }).listenerCount(signal);
    const before = new Map(signals.map(signal => [signal, listenerCount(signal)]));
    const instances = [createPolicyServer({ dataPath: dataFile() }), createPolicyServer({ dataPath: dataFile() }), createPolicyServer({ dataPath: dataFile() })];
    expect(signals.map(signal => listenerCount(signal))).toEqual(signals.map(signal => before.get(signal)));
    for (const server of instances) server.close();
  });
  it("resets a configured site before its first policy fetch and still rejects unknown sites", async () => {
    const server = trackServer(createPolicyServer({ dataPath: dataFile(), adminSecret: "reset-admin" })); await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
    const address = server.address(); if (!address || typeof address === "string") throw new Error("server did not bind"); const base = `http://127.0.0.1:${address.port}`;
    try {
      const post = (siteId: string) => fetch(`${base}/api/reset`, { method: "POST", headers: { "content-type": "application/json", "x-dyno-admin-token": "reset-admin" }, body: JSON.stringify({ siteId }) });
      const reset = await post(ast.siteId); expect(reset.status).toBe(200); expect((await reset.json()).siteId).toBe(ast.siteId);
      expect((await post("unknown-site")).status).toBe(404);
    } finally { server.close(); }
  });
  it("prunes stale rate-limit buckets on a later request without a timer", async () => {
    const path = dataFile(); let now = 10_000;
    const server = trackServer(createPolicyServer({ dataPath: path, trustProxy: true, trustedHops: 1, rateLimit: 1, rateWindowMs: 1_000, now: () => now })); await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
    const address = server.address(); if (!address || typeof address === "string") throw new Error("server did not bind"); const base = `http://127.0.0.1:${address.port}`;
    try {
      const request = (ip: string) => fetch(`${base}/api/policy?siteId=${ast.siteId}`, { headers: { "x-forwarded-for": ip } });
      expect((await request("198.51.100.1")).status).toBe(200);
      expect((server as typeof server & { rateLimitBucketCount: () => number }).rateLimitBucketCount()).toBe(1);
      now += 1_000;
      expect((await request("198.51.100.2")).status).toBe(200);
      expect((server as typeof server & { rateLimitBucketCount: () => number }).rateLimitBucketCount()).toBe(1);
    } finally { server.close(); }
  });
  it("rejects invalid canonical site configuration at startup", () => {
    const sitesPath = dataFile(); writeFileSync(sitesPath, JSON.stringify({ sites: [{ ast: { ...ast, primaryCtaId: "missing" } }] }), "utf8");
    expect(() => new PolicyStore(dataFile(), { sitesFile: sitesPath })).toThrow(/Invalid canonical AST/);
  });
  it("loads and serves the external gitify site configuration via DYNO_SITES_FILE", () => {
    const store = trackStore(new PolicyStore(dataFile(), { sitesFile: "sites/gitify.site.json" }));
    const policy = store.getPolicy("gitify");
    expect(policy?.siteId).toBe("gitify");
    expect(policy?.arms.length).toBeGreaterThanOrEqual(4);
  });
});
