import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assertSafeVariant, contrastRatio, parseCustomHtmlToAST, verifyCandidateArm } from "../../src/guardrails";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS } from "../../src/engine";

describe("standalone guardrails exports", () => {
  it("exports pure verification, contrast, and safe parser helpers", () => {
    const ast = BUILTIN_TARGETS["cloud-saas"]; const arm = BUILTIN_ARM_CATALOG[ast.siteId][0];
    expect(contrastRatio("#000000", "#ffffff")).toBeGreaterThan(20);
    expect(verifyCandidateArm(ast, arm, { context: { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false }, prefersReducedMotion: false, performanceTier: "standard", surgeMode: false }).accepted).toBe(true);
    expect(assertSafeVariant(ast, arm, { context: { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false }, prefersReducedMotion: false, performanceTier: "standard", surgeMode: false }).ok).toBe(true);
    expect(parseCustomHtmlToAST("<main><h1>Hi</h1><a href='/go'>Go</a></main>").ast.sections.length).toBeGreaterThan(0);
  });
  it("does not import browser, React, bandit, or SDK internals", () => {
    const source = readFileSync("src/guardrails/index.ts", "utf8");
    expect(source).not.toMatch(/from ["'][^"']*(react|sdk|bandit|dom)[^"']*["']/i);
    expect(source).not.toMatch(/\b(document|window|HTMLElement|innerHTML|eval)\b/);
  });
});
