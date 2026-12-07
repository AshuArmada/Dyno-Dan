import { afterEach, describe, expect, it } from "vitest";
import { unlinkSync } from "node:fs";
import { join } from "node:path";
import { PolicyStore } from "../../server/policyStore";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, encodeContextKey, type BanditContext } from "../../src/engine";

const baseContext: BanditContext = { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false };
const otherContext: BanditContext = { ...baseContext, region: "IN" };
const ast = BUILTIN_TARGETS["cloud-saas"];
const files: string[] = [];
const dataFile = () => { const path = join("server", "data", `test-admit-${Date.now()}-${Math.random().toString(36).slice(2)}.json`); files.push(path); return path; };
afterEach(() => { for (const file of files.splice(0)) { for (const target of [file, `${file}.secret`, `${file}.sync.tmp`, `${file}.1.tmp`, `${file}.2.tmp`]) { try { unlinkSync(target); } catch { /* test cleanup */ } } } });

describe("PolicyStore arm admission", () => {
  it("uses the environment context when pruning a full pool", async () => {
    const store = new PolicyStore(dataFile(), { now: () => 100_000 });
    const arms = [...BUILTIN_ARM_CATALOG[ast.siteId]];
    for (let index = arms.length; index < 8; index++) {
      const source = arms[index % arms.length];
      const arm = { ...source, id: `capacity-${index}` };
      expect(store.admitArm({ siteId: ast.siteId, arm, environment: { context: baseContext, prefersReducedMotion: false, performanceTier: "standard", surgeMode: false } }).accepted).toBe(true);
      arms.push(arm);
    }
    const targetWeak = arms[1]; const targetStrong = arms[2];
    for (let index = 0; index < 30; index++) {
      store.recordSessionReward({ siteId: ast.siteId, context: baseContext, armId: targetWeak.id, reward: 0, sessionId: `target-weak-${index}` });
      store.recordSessionReward({ siteId: ast.siteId, context: baseContext, armId: targetStrong.id, reward: 1, sessionId: `target-strong-${index}` });
      store.recordSessionReward({ siteId: ast.siteId, context: otherContext, armId: targetWeak.id, reward: 1, sessionId: `other-weak-${index}` });
      store.recordSessionReward({ siteId: ast.siteId, context: otherContext, armId: targetStrong.id, reward: 0, sessionId: `other-strong-${index}` });
    }
    const before = store.getPolicy(ast.siteId)!;
    expect(before.policy.contextPosteriors[encodeContextKey(baseContext)][targetWeak.id].beta).toBe(31);
    const candidate = { ...arms[0], id: "capacity-candidate" };
    const accepted = store.admitArm({ siteId: ast.siteId, arm: candidate, environment: { context: baseContext, prefersReducedMotion: false, performanceTier: "standard", surgeMode: false } });
    expect(accepted.accepted).toBe(true);
    expect(accepted.state?.arms.map(arm => arm.id)).not.toContain(targetWeak.id);
    expect(accepted.state?.arms.map(arm => arm.id)).toContain(targetStrong.id);
    expect(accepted.state?.policy.contextPosteriors[encodeContextKey(baseContext)]).not.toHaveProperty(targetWeak.id);
    await store.flush();
  });
});
