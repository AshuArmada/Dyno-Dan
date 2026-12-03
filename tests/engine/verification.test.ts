import { describe, expect, it } from "vitest";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, compileMutatedAST, createSnapshotStore, diffAST, resolveEffectiveMotionTier, verifyCandidateArm } from "../../src/engine";
import type { BanditContext, VerificationEnvironment } from "../../src/engine";

const context: BanditContext = { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false };
const env: VerificationEnvironment = { context, prefersReducedMotion: false, performanceTier: "standard", surgeMode: false };
const ast = BUILTIN_TARGETS["motion-studio"];
const arm = BUILTIN_ARM_CATALOG["motion-studio"][1];

describe("verification gate, diffs, and snapshots", () => {
  it("rejects malformed AST, missing CTA, unsafe links, and low contrast", () => {
    expect(verifyCandidateArm({ ...ast, sections: [{ ...ast.sections[0], id: "" }] }, arm, env).issues.map(issue => issue.code)).toContain("invalid-ast");
    expect(verifyCandidateArm({ ...ast, primaryCtaId: "missing" }, arm, env).issues.map(issue => issue.code)).toContain("missing-primary-cta");
    const unsafe = { ...ast, sections: ast.sections.map(section => section.id === ast.primaryCtaId ? { ...section, links: [{ href: "javascript:bad", label: "x" }] } : section) };
    expect(verifyCandidateArm(unsafe, arm, env).issues.map(issue => issue.code)).toContain("unsafe-link");
    const contrastArm = { ...arm, themePalette: { ...arm.themePalette, foreground: "#fff", background: "#fff" } };
    expect(verifyCandidateArm(ast, contrastArm, env).issues.map(issue => issue.code)).toContain("insufficient-contrast");
  });
  it("enforces reduced-motion and performance budgets", () => {
    expect(resolveEffectiveMotionTier("full-parallax", { prefersReducedMotion: true })).toBe("static-lite");
    expect(resolveEffectiveMotionTier("full-parallax", { network: "slow" })).toBe("reduced-motion");
    expect(verifyCandidateArm(ast, arm, { ...env, prefersReducedMotion: true }).issues.map(issue => issue.code)).toContain("reduced-motion-violation");
    expect(verifyCandidateArm(ast, arm, { ...env, context: { ...context, network: "slow" }, performanceTier: "constrained", surgeMode: true }).issues.map(issue => issue.code)).toContain("performance-budget-exceeded");
  });
  it("reports structural changes and preserves locked sections during compilation", () => {
    const next = compileMutatedAST(ast, { ...arm, sectionOrder: ["studio-cta", "studio-hero", "studio-proof", "studio-gallery", "studio-scene"] });
    expect(diffAST(ast, next).changes.some(change => change.kind === "moved")).toBe(true);
    expect(next.sections.find(section => section.id === "studio-scene")?.locked).toBe(true);
    const collapsed = compileMutatedAST(ast, { ...arm, collapsedIds: ["studio-proof"] });
    expect(diffAST(ast, collapsed).changes).toContainEqual({ kind: "collapsed", sectionId: "studio-proof", field: "collapsed" });
  });
  it("saves, gets, finds latest, and immutably rolls back snapshots", () => {
    let time = 1;
    const store = createSnapshotStore<{ nested: { value: number } }>({ now: () => time, createId: () => `s${time}` });
    const first = store.save({ nested: { value: 1 } }); time = 2; const second = store.save({ nested: { value: 2 } });
    expect(store.get(first.id)).toBe(first); expect(store.latest()).toBe(second);
    const rolled = store.rollback(first.id)!; rolled.nested.value = 99;
    expect(store.rollback(first.id)?.nested.value).toBe(1);
    expect(Object.isFrozen(first.value)).toBe(true);
  });
});
