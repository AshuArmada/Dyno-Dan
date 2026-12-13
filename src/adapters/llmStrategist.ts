import type { BanditPolicyState, MutationVariantArm, TargetSiteAST, VerificationEnvironment, VerificationIssue, TelemetryDigest } from "../engine";
import { verifyCandidateArm, isValidMutationArmShape, resolveRegionalEvent, buildTelemetryDigest } from "../engine";
import { DEFAULT_BROWSER_SLM_MODEL, requestBrowserSlmCompletion, type BrowserSlmEngineLoader } from "./browserSlm";

export type LLMProviderId = "gemini" | "openai" | "anthropic" | "ollama" | "webllm" | "openrouter" | "groq" | "custom";
export interface LLMProviderPreset { id: LLMProviderId; label: string; defaultEndpointUrl: string; defaultModel: string; requiresApiKey: boolean }
// Preset model names are point-in-time defaults; applications should keep them current or override them.
export const LLM_PROVIDER_PRESETS: readonly LLMProviderPreset[] = [
  { id: "openai", label: "OpenAI", defaultEndpointUrl: "https://api.openai.com/v1/chat/completions", defaultModel: "gpt-4o-mini", requiresApiKey: true },
  { id: "gemini", label: "Google Gemini", defaultEndpointUrl: "https://generativelanguage.googleapis.com/v1beta", defaultModel: "gemini-2.5-flash", requiresApiKey: true },
  { id: "anthropic", label: "Anthropic Claude", defaultEndpointUrl: "https://api.anthropic.com/v1/messages", defaultModel: "claude-sonnet-4-20250514", requiresApiKey: true },
  { id: "openrouter", label: "OpenRouter", defaultEndpointUrl: "https://openrouter.ai/api/v1/chat/completions", defaultModel: "openai/gpt-4o-mini", requiresApiKey: true },
  { id: "groq", label: "Groq", defaultEndpointUrl: "https://api.groq.com/openai/v1/chat/completions", defaultModel: "llama-3.3-70b-versatile", requiresApiKey: true },
  { id: "ollama", label: "Ollama (Local)", defaultEndpointUrl: "http://localhost:11434/v1/chat/completions", defaultModel: "llama3.2", requiresApiKey: false },
  { id: "webllm", label: "Browser SLM (WebGPU)", defaultEndpointUrl: "browser://webllm", defaultModel: DEFAULT_BROWSER_SLM_MODEL, requiresApiKey: false },
  { id: "custom", label: "Custom OpenAI-Compatible", defaultEndpointUrl: "", defaultModel: "", requiresApiKey: true },
];
export type LLMProviderOverrideMap = Partial<Record<LLMProviderId, string | Partial<Pick<LLMProviderPreset, "defaultModel" | "defaultEndpointUrl">>>>;
export function resolveProviderPresets(overrides?: LLMProviderOverrideMap): readonly LLMProviderPreset[] {
  const runtime = (globalThis as typeof globalThis & { __DYNO_LLM_PRESETS__?: unknown }).__DYNO_LLM_PRESETS__;
  const validRuntime: LLMProviderOverrideMap = {};
  if (runtime && typeof runtime === "object" && !Array.isArray(runtime)) for (const [id, value] of Object.entries(runtime)) {
    if (!["gemini", "openai", "anthropic", "ollama", "webllm", "openrouter", "groq", "custom"].includes(id)) continue;
    if (typeof value === "string" && value.trim()) validRuntime[id as LLMProviderId] = value.trim();
    else if (value && typeof value === "object" && !Array.isArray(value)) { const item = value as Record<string, unknown>; const normalized: Partial<Pick<LLMProviderPreset, "defaultModel" | "defaultEndpointUrl">> = {}; if (typeof item.defaultModel === "string" && item.defaultModel.trim()) normalized.defaultModel = item.defaultModel.trim(); if (typeof item.defaultEndpointUrl === "string") normalized.defaultEndpointUrl = item.defaultEndpointUrl.trim(); if (Object.keys(normalized).length) validRuntime[id as LLMProviderId] = normalized; }
  }
  return LLM_PROVIDER_PRESETS.map(preset => { const override = overrides?.[preset.id] ?? validRuntime[preset.id]; if (typeof override === "string") return { ...preset, defaultModel: override }; if (override) return { ...preset, ...override }; return preset; });
}
export interface LLMConfig { provider?: LLMProviderId; endpointUrl?: string; model?: string; apiKey?: string; browserSlmLoader?: BrowserSlmEngineLoader; browserSlmProgress?: (text: string) => void }
export interface StrategistInput { ast: TargetSiteAST; policy: BanditPolicyState; existingArms: MutationVariantArm[]; environment: VerificationEnvironment; llmConfig?: LLMConfig; avoidArmIds?: readonly string[] }
export interface RejectedCandidate { candidate: unknown; issues: VerificationIssue[] }
export interface StrategistResult { insight: string; acceptedArms: MutationVariantArm[]; rejectedCandidates: RejectedCandidate[]; mode: "endpoint" | "fallback"; provider?: LLMProviderId; telemetryDigest?: TelemetryDigest; fallbackReason?: string }

const SYSTEM_PROMPT = "You are a guarded UX mutation strategist. Return strict JSON only. Prioritize laggingContexts, reuse winningTraits where appropriate, and avoid patterns listed in avoidPatterns.";
const presetFor = (id: LLMProviderId) => resolveProviderPresets().find(preset => preset.id === id)!;
function gateCandidates(ast: TargetSiteAST, candidates: unknown[], environment: VerificationEnvironment): Pick<StrategistResult, "acceptedArms" | "rejectedCandidates"> {
  const acceptedArms: MutationVariantArm[] = []; const rejectedCandidates: RejectedCandidate[] = [];
  for (const candidate of candidates) {
    if (!isValidMutationArmShape(candidate)) { rejectedCandidates.push({ candidate, issues: [{ code: "invalid-mutation-reference", message: "Strategist output is not a valid mutation arm." }] }); continue; }
    const result = verifyCandidateArm(ast, candidate, environment);
    if (result.accepted) acceptedArms.push(candidate); else rejectedCandidates.push({ candidate, issues: result.issues });
  }
  return { acceptedArms, rejectedCandidates };
}
function makeFallback(input: StrategistInput, digest: TelemetryDigest, now = Date.now()): { insight: string; candidates: MutationVariantArm[] } {
  const { ast, policy, existingArms, environment } = input; const used = new Set(existingArms.map(arm => arm.id)); const base = existingArms[0]; const sectionOrder = ast.sections.map(section => section.id);
  const locked = (id: string) => { const section = ast.sections.find(item => item.id === id); return section?.locked || section?.kind === "locked-scene"; };
  const lowSignal = Object.values(policy.contextPosteriors).flatMap(posteriors => Object.values(posteriors)).some(posterior => posterior.beta > posterior.alpha * 1.5);
  const constrained = environment.context.device === "mobile" || environment.context.network === "slow" || environment.performanceTier === "constrained"; const returning = environment.context.visitorType === "returning";
  const event = resolveRegionalEvent(environment.context.region, now, environment.localTimeZone);
  const palette = base?.themePalette ?? { background: "#ffffff", foreground: "#172033", accent: "#2563eb", ctaBackground: "#173b82", ctaForeground: "#ffffff" };
  const allowed = ast.metadata?.allowedCopy;
  const approved = (key: string) => Array.isArray(allowed) ? allowed.includes(key) || allowed.includes(key.split(".")[0]) : Boolean(allowed && typeof allowed === "object" && Object.hasOwn(allowed, key) && (allowed as Record<string, unknown>)[key] === true);
  const copyOverrides: Record<string, string> = {};
  for (const section of ast.sections) {
    if (section.locked || section.kind === "locked-scene" || section.required || section.id === ast.primaryCtaId) continue;
    for (const field of ["heading", "text"] as const) {
      const key = `${section.id}.${field}`;
      if (approved(key) && environment.allowCopyOverrides !== false) copyOverrides[key] = field === "heading" ? (event ? `${event.name} highlights` : "Explore what matters") : (event ? `Discover ideas for ${event.name}.` : "See how this approach can help.");
    }
  }
  const first: MutationVariantArm = { id: used.has("strategist-fast-path") ? "strategist-fast-path-2" : "strategist-fast-path", layoutMode: (constrained ? "compact-stack" : digest.winningTraits.layoutMode ?? "two-col-fast") as MutationVariantArm["layoutMode"], sectionOrder, collapsedIds: [], ctaPlacement: (constrained ? "sticky-bottom" : digest.winningTraits.ctaPlacement ?? (returning ? "full-width-fast" : "hero")) as MutationVariantArm["ctaPlacement"], themePalette: palette, density: (constrained ? "compact" : digest.winningTraits.density ?? "comfortable") as MutationVariantArm["density"], motionTier: digest.winningTraits.motionTier as MutationVariantArm["motionTier"] ?? "static-lite", ...(Object.keys(copyOverrides).length ? { copyOverrides } : {}) };
  const candidates = [first];
  if (!constrained && !environment.prefersReducedMotion && !environment.context.reducedMotionPref) {
    const movable = sectionOrder.filter(id => !locked(id)); const proofFirst = [...sectionOrder]; const proofId = proofFirst.find(id => ast.sections.find(section => section.id === id)?.kind === "proof");
    if (proofId) { const slots = proofFirst.map((id, index) => ({ id, index })).filter(item => !locked(item.id)).map(item => item.index); const ordered = [...movable].filter(id => id === proofId).concat(movable.filter(id => id !== proofId)); slots.forEach((slot, index) => { proofFirst[slot] = ordered[index]; }); }
    candidates.push({ ...first, id: used.has("strategist-proof-first") ? "strategist-proof-first-2" : "strategist-proof-first", layoutMode: "split-hero", ctaPlacement: "hero", density: "spacious", sectionOrder: proofFirst, themePalette: event?.theme ?? (base?.themePalette.background === "#fffaf0" ? { background: "#f0f9ff", foreground: "#0c1b2a", accent: "#0369a1", ctaBackground: "#0c4a6e", ctaForeground: "#ffffff" } : { background: "#fffaf0", foreground: "#2b1808", accent: "#b45309", ctaBackground: "#92400e", ctaForeground: "#ffffff" }) });
  }
  const lagging = digest.laggingContexts[0];
  const reflection = lagging ? ` Prioritize lagging context ${lagging.contextKey} (${lagging.pulls.toFixed(1)} pulls, best rate ${(lagging.bestRate * 100).toFixed(0)}%).` : "";
  const insight = `${constrained ? "Mobile or slow-network contexts favor a compact, static path with a persistent primary CTA." : lowSignal ? "A deterministic test will explore a clearer proof order and faster CTA path." : "A deterministic baseline test will compare a faster CTA path with a proof-led presentation."}${reflection}${event ? ` Illustrative ${event.name} visual preset is available for ${event.region}.` : ""}`;
  return { insight, candidates };
}

interface ProviderRequest { url: string; init: RequestInit; extract: (body: unknown) => unknown }
function objectValue(value: unknown): Record<string, unknown> { return value && typeof value === "object" ? value as Record<string, unknown> : {}; }
function parseProposal(content: unknown): { insight: string; candidates: unknown[] } | undefined {
  if (typeof content !== "string") return undefined;
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const parsed: unknown = JSON.parse(cleaned); const record = objectValue(parsed);
    if (typeof record.insight !== "string" || !Array.isArray(record.candidates)) return undefined;
    return { insight: record.insight, candidates: record.candidates };
  } catch { return undefined; }
}
function buildProviderRequest(provider: LLMProviderId, url: string, model: string, apiKey: string | undefined, systemPrompt: string, userPrompt: string): ProviderRequest {
  const jsonHeaders = { "Content-Type": "application/json" };
  if (provider === "gemini") {
    const endpoint = /:(?:generateContent|streamGenerateContent)$/.test(url) ? url : `${url.replace(/\/+$/, "")}/models/${encodeURIComponent(model)}:generateContent`;
    return { url: endpoint, init: { method: "POST", headers: { ...jsonHeaders, ...(apiKey ? { "x-goog-api-key": apiKey } : {}) }, body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt }] }, contents: [{ role: "user", parts: [{ text: userPrompt }] }], generationConfig: { temperature: 0, responseMimeType: "application/json" } }) }, extract: body => { const candidate = objectValue(objectValue(body).candidates instanceof Array ? (objectValue(body).candidates as unknown[])[0] : undefined); const content = objectValue(candidate.content); return Array.isArray(content.parts) ? content.parts.map(part => objectValue(part).text ?? "").join("") : undefined; } };
  }
  if (provider === "anthropic") {
    return { url, init: { method: "POST", headers: { ...jsonHeaders, ...(apiKey ? { "x-api-key": apiKey } : {}), "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, body: JSON.stringify({ model, max_tokens: 1500, temperature: 0, system: systemPrompt, messages: [{ role: "user", content: userPrompt }] }) }, extract: body => Array.isArray(objectValue(body).content) ? (objectValue(body).content as unknown[]).filter(block => objectValue(block).type === "text").map(block => objectValue(block).text ?? "").join("") : undefined };
  }
  return { url, init: { method: "POST", headers: { ...jsonHeaders, ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) }, body: JSON.stringify({ model, messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }], temperature: 0 }) }, extract: body => { const choices = objectValue(body).choices; return Array.isArray(choices) ? objectValue(objectValue(choices[0]).message).content : undefined; } };
}
function resolveConfig(config?: LLMConfig): { provider: LLMProviderId; endpointUrl: string; model: string; apiKey?: string } | undefined {
  if (!config) return undefined;
  const provider = config.provider ?? "custom"; const preset = presetFor(provider);
  const endpointUrl = config.endpointUrl === undefined ? preset.defaultEndpointUrl : config.endpointUrl.trim();
  const model = config.model === undefined ? preset.defaultModel : config.model.trim();
  if (!endpointUrl || !model) return undefined;
  try { const parsed = new URL(endpointUrl); if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined; }
  catch { return undefined; }
  return { provider, endpointUrl, model, ...(config.apiKey ? { apiKey: config.apiKey } : {}) };
}
function isLocalEndpoint(endpointUrl: string): boolean {
  const hostname = new URL(endpointUrl).hostname.toLowerCase();
  return hostname === "localhost" || hostname === "localhost.test" || hostname.endsWith(".localhost") || hostname === "127.0.0.1" || hostname === "[::1]";
}
async function requestEndpoint(input: StrategistInput, telemetryDigest: TelemetryDigest): Promise<{ proposal?: { insight: string; candidates: unknown[] }; provider?: LLMProviderId; fallbackReason?: string }> {
  if (input.llmConfig?.provider === "webllm") {
    const model = input.llmConfig.model?.trim() || presetFor("webllm").defaultModel;
    // Compact prompt sized for 1B-class in-browser models instead of dumping full AST/policy JSON.
    const userPrompt = JSON.stringify({
      siteId: input.ast.siteId,
      primaryCtaId: input.ast.primaryCtaId,
      sections: input.ast.sections.map(s => ({ id: s.id, kind: s.kind, locked: Boolean(s.locked), required: Boolean(s.required) })),
      existingArmIds: input.existingArms.map(a => a.id),
      baselineArm: input.existingArms[0],
      context: input.environment.context,
      telemetryDigest,
      output: "Return only JSON: { insight: string, candidates: MutationVariantArm[] }.",
    });
    const slm = await requestBrowserSlmCompletion({
      model,
      systemPrompt: SYSTEM_PROMPT,
      userPrompt,
      ...(input.llmConfig.browserSlmLoader ? { loader: input.llmConfig.browserSlmLoader } : {}),
      ...(input.llmConfig.browserSlmProgress ? { onProgress: input.llmConfig.browserSlmProgress } : {}),
    });
    if (slm.error) return { fallbackReason: slm.error };
    const proposal = parseProposal(slm.content);
    return proposal ? { proposal, provider: "webllm" } : { fallbackReason: "Browser SLM returned invalid JSON." };
  }
  const config = resolveConfig(input.llmConfig); if (!config) return {};
  const preset = presetFor(config.provider); const local = isLocalEndpoint(config.endpointUrl);
  if (preset.requiresApiKey && !config.apiKey && !local) return {};
  const systemPrompt = SYSTEM_PROMPT;
  const userPrompt = JSON.stringify({ ast: input.ast, policy: input.policy, existingArms: input.existingArms, environment: input.environment, telemetryDigest, output: "Return only JSON: { insight: string, candidates: MutationVariantArm[] }." });
  const request = buildProviderRequest(config.provider, config.endpointUrl, config.model, config.apiKey, systemPrompt, userPrompt);
  const controller = new AbortController(); const timeout = globalThis.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(request.url, { ...request.init, signal: controller.signal }); if (!response.ok) return {};
    const body: unknown = await response.json(); const proposal = parseProposal(request.extract(body));
    return proposal ? { proposal, provider: config.provider } : {};
  } catch { return {}; } finally { globalThis.clearTimeout(timeout); }
}
export async function proposeMutationVariants(input: StrategistInput & { now?: number }): Promise<StrategistResult> {
  const telemetryDigest = buildTelemetryDigest(input.policy, input.existingArms, { now: input.now, avoidArmIds: input.avoidArmIds });
  const endpoint = await requestEndpoint(input, telemetryDigest); const proposal = endpoint.proposal ?? makeFallback(input, telemetryDigest, input.now);
  return { insight: proposal.insight, ...gateCandidates(input.ast, proposal.candidates, input.environment), mode: endpoint.proposal ? "endpoint" : "fallback", telemetryDigest, ...(endpoint.provider ? { provider: endpoint.provider } : {}), ...(!endpoint.proposal && endpoint.fallbackReason ? { fallbackReason: endpoint.fallbackReason } : {}) };
}
