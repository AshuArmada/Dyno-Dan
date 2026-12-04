import { describe, expect, it } from "vitest";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, createInitialPolicyState, evolveVariantGeneration, verifyCandidateArm } from "../../src/engine";
import type { BanditContext, MutationVariantArm } from "../../src/engine";

const context: BanditContext = { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false };
const environment = { context, prefersReducedMotion: false, performanceTier: "standard" as const, surgeMode: false };
const random = (n: number) => () => n;
const ast = BUILTIN_TARGETS["cloud-saas"];
const arms = BUILTIN_ARM_CATALOG["cloud-saas"];
const make = (seed: number, pool: readonly MutationVariantArm[] = arms) => evolveVariantGeneration({ ast, arms: pool, policy: createInitialPolicyState(pool.map(arm => arm.id)), environment, random: random(seed), now: () => 123 });

describe("genetic arm evolution", () => {
  it("breeds deterministically and sends admitted offspring through verification", () => {
    const first = make(0.37); const second = make(0.37);
    expect(first).toEqual(second);
    expect(first.mutatedGenes.length).toBeGreaterThanOrEqual(2);
    expect(first.mutatedGenes.length).toBeLessThanOrEqual(3);
    expect(first.verification).toEqual(verifyCandidateArm(ast, first.childArm, environment));
    if (first.admitted) expect(first.verification.accepted).toBe(true);
  });
  it("never moves a locked section or collapses the primary CTA", () => {
    const result = evolveVariantGeneration({ ast: BUILTIN_TARGETS["motion-studio"], arms: BUILTIN_ARM_CATALOG["motion-studio"], policy: createInitialPolicyState(BUILTIN_ARM_CATALOG["motion-studio"].map(a => a.id)), environment, random: random(0.42), now: () => 2 });
    const source = BUILTIN_TARGETS["motion-studio"];
    for (const section of source.sections.filter(item => item.locked)) expect(result.childArm.sectionOrder.indexOf(section.id)).toBe(BUILTIN_ARM_CATALOG["motion-studio"][0].sectionOrder.indexOf(section.id));
    expect(result.childArm.collapsedIds).not.toContain(source.primaryCtaId);
  });
  it("rejects structural duplicates and prunes only a weak non-baseline arm at capacity", () => {
    const first = make(0.37);
    const withDuplicate = [...arms, first.childArm];
    const duplicate = evolveVariantGeneration({ ast, arms: withDuplicate, policy: createInitialPolicyState(withDuplicate.map(a => a.id)), environment, random: random(0.37), now: () => 124 });
    expect(duplicate.admitted).toBe(false);
    const policy = createInitialPolicyState(arms.map(a => a.id));
    (policy.globalPriors as Record<string, { armId: string; alpha: number; beta: number; updatedAt: number }>)[arms[1].id] = { armId: arms[1].id, alpha: 1, beta: 31, updatedAt: 0 };
    const pruned = evolveVariantGeneration({ ast, arms, policy, environment, maxPoolSize: arms.length, random: random(0.25), now: () => 125 });
    expect(pruned.prunedArmIds).toContain(arms[1].id);
    expect(pruned.prunedArmIds).not.toContain(arms[0].id);
  });
  it.each([4, 29])("does not prune an arm with %i pulls", pulls => {
    const pool = [...arms]; const policy = createInitialPolicyState(pool.map(arm => arm.id));
    (policy.globalPriors as Record<string, { armId: string; alpha: number; beta: number; updatedAt: number }>)[pool[1].id] = { armId: pool[1].id, alpha: 1, beta: pulls + 1, updatedAt: 0 };
    const result = evolveVariantGeneration({ ast, arms: pool, policy, environment, maxPoolSize: pool.length, random: random(0.27), now: () => 130 });
    expect(result.prunedArmIds).toEqual([]);
  });
  it("can prune the weakest arm once it reaches 30 pulls", () => {
    const policy = createInitialPolicyState(arms.map(arm => arm.id));
    (policy.globalPriors as Record<string, { armId: string; alpha: number; beta: number; updatedAt: number }>)[arms[1].id] = { armId: arms[1].id, alpha: 1, beta: 31, updatedAt: 0 };
    const result = evolveVariantGeneration({ ast, arms, policy, environment, maxPoolSize: arms.length, random: random(0.27), now: () => 131 });
    expect(result.prunedArmIds).toContain(arms[1].id);
  });
  it("keeps a mature weak arm when its 95% credible interval overlaps the mature leader", () => {
    const policy = createInitialPolicyState(arms.map(a => a.id));
    const priors = policy.globalPriors as Record<string, { armId: string; alpha: number; beta: number; updatedAt: number }>;
    priors[arms[1].id] = { armId: arms[1].id, alpha: 5, beta: 27, updatedAt: 0 };
    priors[arms[2].id] = { armId: arms[2].id, alpha: 10, beta: 22, updatedAt: 0 };
    const result = evolveVariantGeneration({ ast, arms, policy, environment, maxPoolSize: arms.length, random: random(0.27), now: () => 132 });
    expect(result.prunedArmIds).toEqual([]);
  });
});
