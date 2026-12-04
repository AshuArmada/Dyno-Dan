import { describe, expect, it, vi } from "vitest";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, createInitialPolicyState } from "../../src/engine";
import { proposeMutationVariants } from "../../src/adapters";
import type { BanditContext, VerificationEnvironment } from "../../src/engine";

const context: BanditContext = { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false };
const environment: VerificationEnvironment = { context, prefersReducedMotion: false, performanceTier: "standard", surgeMode: false };
const ast = BUILTIN_TARGETS["cloud-saas"];
const arms = [...BUILTIN_ARM_CATALOG["cloud-saas"]];
const input = { ast, policy: createInitialPolicyState(arms.map(arm => arm.id), 0), existingArms: arms, environment };

describe("LLM mutation strategist", () => {
  it("returns deterministic zero-key structured fallback output", async () => {
    const one = await proposeMutationVariants(input); const two = await proposeMutationVariants(input);
    expect(one).toEqual(two); expect(one.mode).toBe("fallback"); expect(one.insight).toMatch(/[A-Za-z]/); expect(one.acceptedArms[0]).toHaveProperty("sectionOrder");
  });
  it("keeps a locked scene pinned in fallback proposals and adds illustrative regional context", async () => {
    const studio = BUILTIN_TARGETS["motion-studio"]; const studioArms = [...BUILTIN_ARM_CATALOG["motion-studio"]];
    const result = await proposeMutationVariants({ ast: studio, policy: createInitialPolicyState(studioArms.map(item => item.id)), existingArms: studioArms, environment: { ...environment, context: { ...context, region: "IN" } }, now: Date.parse("2026-03-01T00:00:00Z") });
    for (const candidate of result.acceptedArms) expect(candidate.sectionOrder.indexOf("studio-scene")).toBe(studio.sections.findIndex(section => section.id === "studio-scene"));
    expect(result.insight).toMatch(/Illustrative Holi visual preset/);
  });
  it("uses a BYO endpoint without persisting the API key", async () => {
    const arm = { ...arms[0], id: "remote-arm" };
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ insight: "Remote plan", candidates: [arm] }) } }] }), { status: 200 }));
    const result = await proposeMutationVariants({ ...input, llmConfig: { endpointUrl: "https://localhost.test/v1/chat", model: "local", apiKey: "secret" } });
    expect(result.mode).toBe("endpoint"); expect(result.insight).toBe("Remote plan"); expect(result.acceptedArms.map(item => item.id)).toContain("remote-arm");
    expect(fetcher.mock.calls[0]?.[1]).toMatchObject({ headers: expect.objectContaining({ Authorization: "Bearer secret" }) });
    expect(JSON.stringify(result)).not.toContain("secret"); fetcher.mockRestore();
  });
  it("falls back on invalid endpoint JSON and rejects unsafe proposals", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("not-json", { status: 200 }));
    const fallback = await proposeMutationVariants({ ...input, llmConfig: { endpointUrl: "https://localhost.test", model: "local", apiKey: "secret" } });
    expect(fallback.mode).toBe("fallback");
    vi.mocked(globalThis.fetch).mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ insight: "bad", candidates: [{ ...arms[0], id: "unsafe", collapsedIds: [ast.primaryCtaId] }] }) } }] }), { status: 200 }));
    const rejected = await proposeMutationVariants({ ...input, llmConfig: { endpointUrl: "https://localhost.test", model: "local" } });
    expect(rejected.rejectedCandidates).toHaveLength(1); expect(rejected.rejectedCandidates[0].issues.map(issue => issue.code)).toContain("missing-primary-cta");
    vi.restoreAllMocks();
  });
});
