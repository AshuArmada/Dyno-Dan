import { describe, expect, it, vi } from "vitest";
import { BUILTIN_ARM_CATALOG, BUILTIN_TARGETS, createInitialPolicyState, verifyCandidateArm } from "../../src/engine";
import { LLM_PROVIDER_PRESETS, proposeMutationVariants, resolveProviderPresets } from "../../src/adapters";
import type { BanditContext, VerificationEnvironment } from "../../src/engine";

const context: BanditContext = { region: "US", device: "desktop", timeBucket: "day", visitorType: "new", network: "fast", reducedMotionPref: false };
const environment: VerificationEnvironment = { context, prefersReducedMotion: false, performanceTier: "standard", surgeMode: false };
const ast = BUILTIN_TARGETS["cloud-saas"];
const arms = [...BUILTIN_ARM_CATALOG["cloud-saas"]];
const input = { ast, policy: createInitialPolicyState(arms.map(arm => arm.id), 0), existingArms: arms, environment };

describe("LLM mutation strategist", () => {
  it("resolves explicit and validated runtime provider model overrides", () => {
    expect(resolveProviderPresets({ openai: "custom-openai-model" }).find(item => item.id === "openai")?.defaultModel).toBe("custom-openai-model");
    const scope = globalThis as typeof globalThis & { __DYNO_LLM_PRESETS__?: unknown }; scope.__DYNO_LLM_PRESETS__ = { gemini: "runtime-gemini-model", unknown: "ignored" };
    try { expect(resolveProviderPresets().find(item => item.id === "gemini")?.defaultModel).toBe("runtime-gemini-model"); expect(resolveProviderPresets().find(item => item.id === "openai")?.defaultModel).toBe(LLM_PROVIDER_PRESETS.find(item => item.id === "openai")?.defaultModel); }
    finally { delete scope.__DYNO_LLM_PRESETS__; }
  });
  it("returns deterministic zero-key structured fallback output", async () => {
    const one = await proposeMutationVariants(input); const two = await proposeMutationVariants(input);
    expect(one).toEqual(two); expect(one.mode).toBe("fallback"); expect(one.insight).toMatch(/[A-Za-z]/); expect(one.acceptedArms[0]).toHaveProperty("sectionOrder");
  });
  it("proposes a regional palette and only approved contextual copy", async () => {
    const section = ast.sections.find(item => !item.required && item.id !== ast.primaryCtaId && !item.locked)!;
    const copyAst = { ...ast, metadata: { ...ast.metadata, allowedCopy: [`${section.id}.heading`] } };
    const result = await proposeMutationVariants({ ...input, ast: copyAst, now: Date.parse("2026-12-10T12:00:00Z") });
    const seasonal = result.acceptedArms.find(candidate => candidate.id === "strategist-proof-first");
    expect(seasonal).toBeDefined(); expect(seasonal?.themePalette).not.toEqual(arms[0].themePalette);
    expect(result.acceptedArms.some(candidate => candidate.copyOverrides?.[`${section.id}.heading`])).toBe(true);
    for (const candidate of result.acceptedArms) expect(verifyCandidateArm(copyAst, candidate, environment).accepted).toBe(true);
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
  it("reflects lagging contexts, winning traits, and avoided arms in endpoint and fallback output", async () => {
    const baseNow = Date.parse("2026-06-01T00:00:00Z");
    const policy = createInitialPolicyState(arms.map(arm => arm.id), baseNow);
    const priors = policy.globalPriors as Record<string, { armId: string; alpha: number; beta: number; updatedAt: number }>;
    priors[arms[0].id] = { armId: arms[0].id, alpha: 21, beta: 1, updatedAt: baseNow };
    const laggingKey = "US|mobile|day|new|slow|motion";
    (policy.contextPosteriors as Record<string, Record<string, { armId: string; alpha: number; beta: number; updatedAt: number }>>)[laggingKey] = { [arms[0].id]: { armId: arms[0].id, alpha: 1, beta: 5, updatedAt: baseNow } };
    priors[arms[2].id] = { armId: arms[2].id, alpha: 1, beta: 9, updatedAt: baseNow };
    const fetcher = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ insight: "Reflective endpoint", candidates: [{ ...arms[0], id: "reflective" }] }) } }] }), { status: 200 }));
    const requestInput = { ...input, policy, now: baseNow, avoidArmIds: [arms[2].id], llmConfig: { endpointUrl: "https://localhost.test/v1/chat", model: "local" } };
    const endpoint = await proposeMutationVariants(requestInput);
    const prompt = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body)).messages[1].content;
    const promptDigest = JSON.parse(prompt).telemetryDigest;
    expect(promptDigest.laggingContexts[0].contextKey).toBe(laggingKey);
    expect(promptDigest.winningTraits.layoutMode).toBe(arms[0].layoutMode);
    expect(promptDigest.avoidPatterns.map((item: { armId: string }) => item.armId)).toContain(arms[2].id);
    expect(endpoint.telemetryDigest).toEqual(promptDigest);
    vi.mocked(globalThis.fetch).mockRestore();
    const fallback = await proposeMutationVariants({ ...requestInput, llmConfig: undefined });
    expect(fallback.mode).toBe("fallback");
    expect(fallback.insight).toContain(laggingKey);
    expect(fallback.telemetryDigest?.winningTraits.layoutMode).toBe(arms[0].layoutMode);
    expect(fallback.telemetryDigest?.avoidPatterns.map(item => item.armId)).toContain(arms[2].id);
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
  it("runs Browser SLM (webllm) through the Verification Gate and falls back cleanly on error", async () => {
    const preset = LLM_PROVIDER_PRESETS.find(item => item.id === "webllm")!;
    expect(preset.requiresApiKey).toBe(false);
    expect(preset.defaultEndpointUrl).toBe("browser://webllm");
    expect(preset.defaultModel).toBe("Llama-3.2-1B-Instruct-q4f16_1-MLC");

    const goodArm = { ...arms[0], id: "webllm-safe-arm" };
    const badArm = { ...arms[0], id: "webllm-unsafe-arm", collapsedIds: [ast.primaryCtaId] };
    let sentPrompt = "";
    const result = await proposeMutationVariants({
      ...input,
      llmConfig: {
        provider: "webllm",
        browserSlmLoader: async () => ({
          chat: {
            completions: {
              create: async req => {
                sentPrompt = req.messages[1]?.content ?? "";
                return {
                  choices: [{ message: { content: JSON.stringify({ insight: "In-browser SLM plan", candidates: [goodArm, badArm] }) } }],
                };
              },
            },
          },
        }),
      },
    });
    const parsedPrompt = JSON.parse(sentPrompt) as Record<string, unknown>;
    expect(parsedPrompt).not.toHaveProperty("ast");
    expect(parsedPrompt).not.toHaveProperty("policy");
    expect(parsedPrompt).toHaveProperty("sections");
    expect(result.mode).toBe("endpoint");
    expect(result.provider).toBe("webllm");
    expect(result.insight).toBe("In-browser SLM plan");
    expect(result.acceptedArms.map(item => item.id)).toEqual(["webllm-safe-arm"]);
    expect(result.rejectedCandidates).toHaveLength(1);
    expect(result.rejectedCandidates[0].issues.map(issue => issue.code)).toContain("missing-primary-cta");

    const fallback = await proposeMutationVariants({
      ...input,
      llmConfig: {
        provider: "webllm",
        browserSlmLoader: async () => { throw new Error("No WebGPU"); },
      },
    });
    expect(fallback.mode).toBe("fallback");
    expect(fallback.fallbackReason).toBe("No WebGPU");
    expect(fallback.acceptedArms.length).toBeGreaterThan(0);
  });
});
