import { afterEach, describe, expect, it } from "vitest";
import { readFileSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { PolicyStore } from "../../server/policyStore";
import { createPolicyServer } from "../../server";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, encodeContextKey } from "../../src/engine";
import type { BanditContext } from "../../src/engine";

const context: BanditContext = { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false };
const ast = BUILTIN_TARGETS["cloud-saas"];
const arm = BUILTIN_ARM_CATALOG["cloud-saas"][0];
const environment = { context, prefersReducedMotion: false, performanceTier: "standard" as const, surgeMode: false };
const files: string[] = [];
const dataFile = () => { const path = join("server", "data", `test-policy-${Date.now()}-${Math.random().toString(36).slice(2)}.json`); files.push(path); return path; };
afterEach(() => { for (const file of files.splice(0)) { try { unlinkSync(file); } catch { /* test cleanup */ } } });

describe("shared policy backend", () => {
  it("shares persisted Visitor A learning with Visitor C and upgrades bounce to click once", () => {
    const path = dataFile(); const visitorA = new PolicyStore(path); visitorA.getPolicy(ast.siteId);
    visitorA.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: "visitor-a" });
    const visitorC = new PolicyStore(path); const bounced = visitorC.getPolicy(ast.siteId)!;
    expect(bounced.policy.contextPosteriors[encodeContextKey(context)][arm.id].beta).toBe(2);
    const converted = visitorC.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 1, sessionId: "visitor-a" }).state!;
    expect(converted.policy.contextPosteriors[encodeContextKey(context)][arm.id]).toMatchObject({ alpha: 2, beta: 1 });
    const duplicate = visitorC.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 1, sessionId: "visitor-a" }).state!;
    expect(duplicate.policy.contextPosteriors[encodeContextKey(context)][arm.id]).toMatchObject({ alpha: 2, beta: 1 });
  });
  it("serves HTTP policy, reward upgrades, rejects unsafe arms, and increments reset version", async () => {
    const path = dataFile(); const server = createPolicyServer({ dataPath: path }); await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
    const address = server.address(); if (!address || typeof address === "string") throw new Error("server did not bind");
    const base = `http://127.0.0.1:${address.port}`;
    try {
      const health = await fetch(`${base}/api/health`); expect((await health.json()).ok).toBe(true);
      expect((await fetch(`${base}/api/policy?siteId=${ast.siteId}`)).ok).toBe(true);
      const post = (url: string, payload: unknown) => fetch(`${base}${url}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      await post("/api/arms/admit", { siteId: ast.siteId, arm, ast, environment });
      const reward = { siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: "http-visitor" };
      expect((await post("/api/reward", reward)).ok).toBe(true);
      const upgrade = await post("/api/reward", { ...reward, reward: 1, upgradeFromBounce: true }); expect(upgrade.ok).toBe(true);
      const state = await (await fetch(`${base}/api/policy?siteId=${ast.siteId}`)).json();
      expect(state.policy.contextPosteriors[encodeContextKey(context)][arm.id]).toMatchObject({ alpha: 2, beta: 1 });
      const unsafe = { ...arm, sectionOrder: arm.sectionOrder.filter(id => id !== ast.primaryCtaId) };
      const rejected = await post("/api/arms/admit", { siteId: ast.siteId, arm: unsafe, ast, environment }); expect(rejected.status).toBe(422);
      const oldVersion = state.policy.version; const reset = await post("/api/reset", { siteId: ast.siteId }); expect(reset.ok).toBe(true); expect((await reset.json()).policy.version).toBe(oldVersion + 1);
    } finally { server.close(); }
  });
  it("expires old sessions and bounds retained sessions per site", () => {
    const path = dataFile(); let now = 10_000;
    const store = new PolicyStore(path, { now: () => now, sessionTtlMs: 100, maxSessionsPerSite: 2 });
    for (const sessionId of ["first", "second"]) store.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId });
    now += 1;
    store.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: "third" });
    let persisted = JSON.parse(readFileSync(path, "utf8")) as { sessionRewards: Record<string, Record<string, unknown>> };
    expect(Object.keys(persisted.sessionRewards[ast.siteId])).toEqual(["second", "third"]);
    now += 100;
    store.recordSessionReward({ siteId: ast.siteId, context, armId: arm.id, reward: 0, sessionId: "fresh" });
    persisted = JSON.parse(readFileSync(path, "utf8")) as { sessionRewards: Record<string, Record<string, unknown>> };
    expect(Object.keys(persisted.sessionRewards[ast.siteId])).toEqual(["fresh"]);
  });
});
