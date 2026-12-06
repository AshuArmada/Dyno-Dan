import { describe, expect, it } from "vitest";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, createInitialPolicyState, decayPosterior, encodeContextKey, recordReward, sampleBeta, selectVariantForContext, simulateVisitorCohort } from "../../src/engine";
import type { BanditContext } from "../../src/engine";

const context: BanditContext = { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false };
const other: BanditContext = { ...context, device: "mobile", network: "slow" };
const random = (values: number[]) => { let i = 0; return () => values[i++ % values.length]; };

describe("contextual Thompson bandit", () => {
  it("uses slow hourly decay by default", () => expect(createInitialPolicyState(["a"]).decayFactor).toBe(0.999));
  it("encodes every context dimension canonically", () => expect(encodeContextKey(context)).toBe("US|desktop|day|new|fast|motion"));
  it("assigns a deterministic baseline holdout or Thompson bandit visitor", () => {
    const arms = BUILTIN_ARM_CATALOG["cloud-saas"].slice(0, 2); const state = createInitialPolicyState(arms.map(arm => arm.id));
    const holdout = selectVariantForContext(context, arms, state, { random: random([0.05]), now: () => 0, holdoutRate: 0.1 });
    const bandit = selectVariantForContext(context, arms, state, { random: random([0.5, 0.2, 0.8, 0.3, 0.7]), now: () => 0, holdoutRate: 0.1 });
    expect(holdout).toMatchObject({ armId: arms[0].id, assignmentMode: "holdout-control" });
    expect(bandit.assignmentMode).toBe("bandit");
  });
  it("samples deterministically with injectable randomness and falls back to global priors", () => {
    const arms = BUILTIN_ARM_CATALOG["cloud-saas"];
    const state = createInitialPolicyState(arms.map(arm => arm.id), 10);
    const first = selectVariantForContext(context, arms, state, { random: random([0.2, 0.8, 0.3, 0.7]), now: () => 10 });
    const second = selectVariantForContext(context, arms, state, { random: random([0.2, 0.8, 0.3, 0.7]), now: () => 10 });
    expect(second).toEqual(first);
    expect(first.usedGlobalPrior).toBe(true);
  });
  it("bounds rewards and applies time-scaled exponential decay", () => {
    const state = createInitialPolicyState(["a"], 0, 0.5);
    expect(() => recordReward({ context, armId: "a", reward: -0.1 }, state, { random: () => 0.5, now: () => 0 })).toThrow(RangeError);
    expect(() => recordReward({ context, armId: "a", reward: 1.1 }, state, { random: () => 0.5, now: () => 0 })).toThrow(RangeError);
    const next = recordReward({ context, armId: "a", reward: 1, timestamp: 0 }, state, { random: () => 0.5, now: () => 0 });
    const shortInterval = recordReward({ context, armId: "a", reward: 0, timestamp: 10_000 }, next, { random: () => 0.5, now: () => 10_000 });
    expect(shortInterval.contextPosteriors[encodeContextKey(context)].a.alpha).toBeGreaterThan(1.99);
    const longInterval = recordReward({ context, armId: "a", reward: 0, timestamp: 30 * 24 * 60 * 60 * 1000 }, next, { random: () => 0.5, now: () => 30 * 24 * 60 * 60 * 1000 });
    expect(longInterval.contextPosteriors[encodeContextKey(context)].a.alpha).toBeLessThan(1.1);
    expect(longInterval.contextPosteriors[encodeContextKey(context)].a.beta).toBeGreaterThan(1.9);
  });
  it("updates global priors so unseen contexts inherit cross-context learning", () => {
    const arm = BUILTIN_ARM_CATALOG["cloud-saas"][0];
    const state = createInitialPolicyState([arm.id], 0);
    const learned = recordReward({ context, armId: arm.id, reward: 1, timestamp: 3_600_000 }, state, { random: () => 0.5, now: () => 3_600_000 });
    expect(learned.globalPriors[arm.id].alpha).toBe(2);
    expect(learned.globalPriors[arm.id].beta).toBe(1);
    expect(learned.contextPosteriors[encodeContextKey(context)][arm.id].alpha).toBe(2);
    expect(selectVariantForContext(other, [arm], learned, { random: () => 0.5, now: () => 3_600_000 }).usedGlobalPrior).toBe(true);
  });
  it("keeps a context posterior independent when first recorded and exposes shared decay", () => {
    const key = encodeContextKey(context); const arm = BUILTIN_ARM_CATALOG["cloud-saas"][0];
    const state = { ...createInitialPolicyState([arm.id]), globalPriors: { [arm.id]: { armId: arm.id, alpha: 12, beta: 2, updatedAt: 0 } } };
    const learned = recordReward({ context, armId: arm.id, reward: 1, timestamp: 0 }, state, { random: () => 0.5, now: () => 0 });
    expect(learned.contextPosteriors[key][arm.id]).toMatchObject({ alpha: 2, beta: 1 });
    expect(decayPosterior({ armId: arm.id, alpha: 10, beta: 2, updatedAt: 0 }, 3_600_000, 0.5)).toMatchObject({ alpha: 5.5, beta: 1.5, updatedAt: 3_600_000 });
  });
  it("reverses a tentative bounce miss when the same session converts", () => {
    const bounced = recordReward({ context, armId: "a", reward: 0, timestamp: 1 }, createInitialPolicyState(["a"], 0), { random: () => 0.5, now: () => 1 });
    const converted = recordReward({ context, armId: "a", reward: 1, upgradeFromBounce: true, timestamp: 2 }, bounced, { random: () => 0.5, now: () => 2 });
    expect(converted.contextPosteriors[encodeContextKey(context)].a).toMatchObject({ alpha: 2, beta: 1 });
    expect(converted.globalPriors.a).toMatchObject({ alpha: 2, beta: 1 });
  });
  it("blends learned global priors into sparse exact-context buckets", () => {
    const arm = BUILTIN_ARM_CATALOG["cloud-saas"][0];
    const key = encodeContextKey(context);
    const state = { ...createInitialPolicyState([arm.id], 0), globalPriors: { [arm.id]: { armId: arm.id, alpha: 8, beta: 2, updatedAt: 0 } }, contextPosteriors: { [key]: { [arm.id]: { armId: arm.id, alpha: 2, beta: 1, updatedAt: 0 } } } };
    const selected = selectVariantForContext(context, [arm], state, { random: () => 0.5, now: () => 1 });
    expect(selected.usedGlobalPrior).toBe(true);
  });
  it("learns distinct context affinities in a seeded cohort", () => {
    const ast = BUILTIN_TARGETS["cloud-saas"];
    const arms = BUILTIN_ARM_CATALOG["cloud-saas"];
    const result = simulateVisitorCohort(ast, arms, createInitialPolicyState(arms.map(arm => arm.id)), 200, { seed: 7, contexts: [context, other] });
    expect(result.events).toHaveLength(200);
    expect(result.conversionRate).toBeGreaterThan(0);
    const keys = new Set(result.events.map(event => encodeContextKey(event.context)));
    expect(keys.size).toBe(2);
    expect(Object.values(result.selections).reduce((a, b) => a + b, 0)).toBe(200);
    expect(sampleBeta(1, 1, { random: () => 0.5, now: () => 0 })).toBeCloseTo(0.5, 4);
  });
  it("filters invalid arms before cohort selection", () => {
    const ast = BUILTIN_TARGETS["cloud-saas"]; const valid = BUILTIN_ARM_CATALOG["cloud-saas"][0]; const invalid = { ...valid, id: "invalid-hidden-cta", collapsedIds: [ast.primaryCtaId] };
    const result = simulateVisitorCohort(ast, [invalid, valid], createInitialPolicyState([invalid.id, valid.id]), 50, { seed: 1 });
    expect(result.events).toHaveLength(50); expect(Object.keys(result.selections)).toEqual([valid.id]);
  });
});
