import { describe, expect, it, vi } from "vitest";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, createInitialPolicyState } from "../../src/engine";
import { LLM_PROVIDER_PRESETS, proposeMutationVariants } from "../../src/adapters";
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
  it("builds Gemini requests safely and parses fenced JSON through the verification gate", async () => {
    const arm = { ...arms[0], id: "gemini-arm" }; const key = "gemini-secret";
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: `\`\`\`json\n${JSON.stringify({ insight: "Gemini plan", candidates: [arm] })}\n\`\`\`` }] } }] }), { status: 200 }));
    const result = await proposeMutationVariants({ ...input, llmConfig: { provider: "gemini", apiKey: key } });
    const [url, options] = fetcher.mock.calls[0]!;
    expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent");
    expect(new URL(String(url)).search).toBe(""); expect(options?.headers).toMatchObject({ "x-goog-api-key": key });
    expect(result.mode).toBe("endpoint"); expect(result.provider).toBe("gemini"); expect(result.insight).toBe("Gemini plan");
    expect(result.acceptedArms.map(item => item.id)).toContain("gemini-arm"); expect(JSON.stringify(result)).not.toContain(key);
    fetcher.mockRestore();
  });
  it("uses Anthropic headers and extracts text content blocks", async () => {
    const arm = { ...arms[0], id: "anthropic-arm" }; const key = "anthropic-secret";
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ insight: "Claude plan", candidates: [arm] }) }] }), { status: 200 }));
    const result = await proposeMutationVariants({ ...input, llmConfig: { provider: "anthropic", apiKey: key } });
    expect(fetcher.mock.calls[0]?.[0]).toBe("https://api.anthropic.com/v1/messages");
    expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({ "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" });
    expect(result.mode).toBe("endpoint"); expect(result.insight).toBe("Claude plan"); expect(result.acceptedArms.map(item => item.id)).toContain("anthropic-arm");
    fetcher.mockRestore();
  });
  it("uses keyless Ollama defaults against localhost", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ insight: "Local plan", candidates: [arms[0]] }) } }] }), { status: 200 }));
    const result = await proposeMutationVariants({ ...input, llmConfig: { provider: "ollama" } });
    expect(fetcher.mock.calls[0]?.[0]).toBe("http://localhost:11434/v1/chat/completions");
    expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).model).toBe("llama3.2");
    expect(fetcher.mock.calls[0]?.[1]?.headers).not.toHaveProperty("Authorization"); expect(result.mode).toBe("endpoint");
    fetcher.mockRestore();
  });
  it.each(["openai", "openrouter"] as const)("resolves %s preset endpoint and model defaults", async provider => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ insight: "Preset plan", candidates: [arms[0]] }) } }] }), { status: 200 }));
    const preset = LLM_PROVIDER_PRESETS.find(item => item.id === provider)!;
    await proposeMutationVariants({ ...input, llmConfig: { provider, apiKey: "hosted-key" } });
    expect(fetcher.mock.calls[0]?.[0]).toBe(preset.defaultEndpointUrl); expect(JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).model).toBe(preset.defaultModel);
    fetcher.mockRestore();
  });
});
