import { describe, expect, it } from "vitest";
import { admitVerifiedArms, assessContextPower, buildTelemetryDigest, BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, computeBaselineLiftReport, computeWarmStartPrior, createInitialPolicyState, evolveVariantGeneration, verifyCandidateArm } from "../../src/engine";
import type { BanditContext, MutationVariantArm } from "../../src/engine";

const context: BanditContext = { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false };
const environment = { context, prefersReducedMotion: false, performanceTier: "standard" as const, surgeMode: false };
const random = (n: number) => () => n;
const ast = BUILTIN_TARGETS["cloud-saas"];
const arms = BUILTIN_ARM_CATALOG["cloud-saas"];
const make = (seed: number, pool: readonly MutationVariantArm[] = arms) => evolveVariantGeneration({ ast, arms: pool, policy: createInitialPolicyState(pool.map(arm => arm.id)), environment, random: random(seed), now: () => 123 });

describe("genetic arm evolution", () => {
  it("assesses context power deterministically", () => {
    const posteriors = (a: number, b: number) => ({ a: { armId: "a", alpha: a + 1, beta: 9 - a, updatedAt: 0 }, b: { armId: "b", alpha: b + 1, beta: 9 - b, updatedAt: 0 } });
    expect(assessContextPower(posteriors(4, 3), { minPulls: 10, now: 0 }).status).toBe("insufficient-data");
    expect(assessContextPower(posteriors(7, 3), { minPulls: 8, now: 0 }).status).toBe("exploring");
    expect(assessContextPower({ a: { armId: "a", alpha: 901, beta: 101, updatedAt: 0 }, b: { armId: "b", alpha: 101, beta: 901, updatedAt: 0 } }, { minPulls: 1000, now: 0 }).status).toBe("significant-winner");
  });
  it("reports two-proportion baseline lift and requires minimum samples", () => {
    const policy = createInitialPolicyState(arms.map(arm => arm.id), 0, 1);
    const priors = policy.globalPriors as Record<string, { armId: string; alpha: number; beta: number; updatedAt: number }>;
    priors[arms[0].id] = { armId: arms[0].id, alpha: 81, beta: 21, updatedAt: 0 };
    priors[arms[1].id] = { armId: arms[1].id, alpha: 21, beta: 81, updatedAt: 0 };
    const report = computeBaselineLiftReport(arms.slice(0, 2), policy, { now: 0 });
    expect(report).toMatchObject({ baselineArmId: arms[0].id, bestArmId: arms[1].id, confident95: true });
    expect(report.absoluteLiftPp).toBeLessThan(0);
    priors[arms[0].id] = { armId: arms[0].id, alpha: 2, beta: 1, updatedAt: 0 };
    priors[arms[1].id] = { armId: arms[1].id, alpha: 3, beta: 1, updatedAt: 0 };
    expect(computeBaselineLiftReport(arms.slice(0, 2), policy, { now: 0 }).confident95).toBe(false);
  });
  it("warm starts candidates from matching structural traits and falls back cold", () => {
    const policy = createInitialPolicyState(arms.map(arm => arm.id), 0);
    const priors = policy.globalPriors as Record<string, { armId: string; alpha: number; beta: number; updatedAt: number }>;
    priors[arms[0].id] = { armId: arms[0].id, alpha: 21, beta: 1, updatedAt: 0 };
    priors[arms[2].id] = { armId: arms[2].id, alpha: 1, beta: 21, updatedAt: 0 };
    const winner = computeWarmStartPrior({ ...arms[0], id: "candidate-winner" }, arms, policy, 0);
    const loser = computeWarmStartPrior({ ...arms[2], id: "candidate-loser" }, arms, policy, 0);
    expect(winner.alpha).toBeGreaterThan(loser.alpha);
    expect(winner.alpha + winner.beta - 2).toBeLessThanOrEqual(2);
    expect(computeWarmStartPrior({ ...arms[0], id: "cold" }, [], policy, 0)).toEqual({ armId: "cold", alpha: 1, beta: 1, updatedAt: 0 });
  });
  it("builds a decayed telemetry digest and admission prunes dominated arms while protecting baseline", () => {
    const policy = createInitialPolicyState(arms.map(arm => arm.id), 0);
    const priors = policy.globalPriors as Record<string, { armId: string; alpha: number; beta: number; updatedAt: number }>;
    priors[arms[0].id] = { armId: arms[0].id, alpha: 25, beta: 1, updatedAt: 0 };
    priors[arms[2].id] = { armId: arms[2].id, alpha: 1, beta: 31, updatedAt: 0 };
    const contextKey = "US|mobile|day|new|slow|motion";
    (policy.contextPosteriors as Record<string, Record<string, { armId: string; alpha: number; beta: number; updatedAt: number }>>)[contextKey] = { [arms[2].id]: { armId: arms[2].id, alpha: 1, beta: 31, updatedAt: 0 } };
    const digest = buildTelemetryDigest(policy, arms, { now: 0, avoidArmIds: [arms[3].id] });
    expect(digest.topArms[0]?.armId).toBe(arms[0].id);
    expect(digest.laggingContexts[0]?.contextKey).toBe(contextKey);
    expect(digest.winningTraits.layoutMode).toBe(arms[0].layoutMode);
    expect(digest.avoidPatterns.map(item => item.armId)).toContain(arms[3].id);
    const admission = admitVerifiedArms({ arms, policy, candidates: [{ ...arms[0], id: "new-candidate" }], maxPoolSize: arms.length, now: 0 });
    expect(admission.admittedArmIds).toContain("new-candidate");
    expect(admission.prunedArmIds).toContain(arms[2].id);
    expect(admission.arms[0].id).toBe(arms[0].id);
    expect(admission.policy.globalPriors).not.toHaveProperty(arms[2].id);
    expect(admission.policy.contextPosteriors[contextKey]).not.toHaveProperty(arms[2].id);
  });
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
