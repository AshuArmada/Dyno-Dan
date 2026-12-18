import { useState } from "react";
import type { BanditContext, BanditPolicyState, MutationVariantArm } from "../engine";
import { encodeContextKey } from "../engine";
import { LLM_PROVIDER_PRESETS } from "../adapters";
import type { LLMConfig, LLMProviderId, StrategistResult } from "../adapters";

export interface EvolutionResult { childArm: MutationVariantArm; parentArmId: string; mutatedGenes: string[]; verification: { accepted: boolean; issues: { code: string }[] }; admitted: boolean }
interface Props { context: BanditContext; arm: MutationVariantArm; arms: readonly MutationVariantArm[]; policy: BanditPolicyState; sticky: boolean; inferenceMs: number; strategist?: StrategistResult; onEvolve: (config?: LLMConfig) => void; onGeneticEvolve: () => void; latestEvolution?: EvolutionResult; geneticNote?: string }

/** Brain 2 (bandit) and Brain 1 (strategist + genetic breeding). The active variant id is not repeated here: its bar is marked "showing". */
export default function IntelligenceInspector({ context, arm, arms, policy, sticky, inferenceMs, strategist, onEvolve, onGeneticEvolve, latestEvolution, geneticNote }: Props) {
  const [showConfig, setShowConfig] = useState(false);
  const openai = LLM_PROVIDER_PRESETS.find(item => item.id === "openai");
  const [config, setConfig] = useState<LLMConfig>({ provider: "openai", endpointUrl: openai?.defaultEndpointUrl, model: openai?.defaultModel, apiKey: "" });
  const key = encodeContextKey(context);
  const posterior = policy.contextPosteriors[key] ?? policy.globalPriors;
  const selectedProvider = LLM_PROVIDER_PRESETS.find(item => item.id === (config.provider ?? "custom")) ?? LLM_PROVIDER_PRESETS[LLM_PROVIDER_PRESETS.length - 1];
  const changeProvider = (provider: LLMProviderId) => { const preset = LLM_PROVIDER_PRESETS.find(item => item.id === provider)!; setConfig(current => ({ ...current, provider, endpointUrl: preset.defaultEndpointUrl, model: preset.defaultModel, apiKey: "" })); };
  const evolutionPassed = latestEvolution ? latestEvolution.verification.accepted && latestEvolution.admitted : false;

  return <section className="rail-block" aria-labelledby="brains-title">
    <h2 id="brains-title">Two brains</h2>

    <div className="brain" aria-labelledby="brain2-title">
      <h3 id="brain2-title">Brain 2 · bandit</h3>
      <p className="fine">Picked in <strong>{inferenceMs.toFixed(2)} ms</strong> for <code>{key}</code>. {sticky ? "Same visitor, so they keep their variant." : "New visitor, so the bandit drew a fresh sample."}</p>
      <ul className="posteriors">
        {arms.map(item => { const p = posterior[item.id] ?? policy.globalPriors[item.id] ?? { alpha: 1, beta: 1 }; const rate = p.alpha / (p.alpha + p.beta); const showing = item.id === arm.id; return <li key={item.id} className={showing ? "is-showing" : undefined} aria-current={showing ? "true" : undefined}>
          <span className="arm-name">{item.id}{showing && <b> · showing</b>}</span>
          <small>α {p.alpha.toFixed(1)} · β {p.beta.toFixed(1)} · {(rate * 100).toFixed(1)}%</small>
          <span className="meter" aria-hidden="true"><i style={{ width: `${Math.max(2, rate * 100)}%` }} /></span>
        </li>; })}
      </ul>
    </div>

    <div className="brain" aria-labelledby="brain1-title">
      <div className="brain-head"><h3 id="brain1-title">Brain 1 · AI strategist</h3><button type="button" className="text-button" aria-expanded={showConfig} onClick={() => setShowConfig(value => !value)}>{showConfig ? "Hide endpoint" : "BYO endpoint"}</button></div>
      <p className="fine">Proposes new variants in the background. Each one must pass the safety gate before it joins the pool.</p>
      {showConfig && <div className="field-grid single">
        <label>Provider<select aria-label="LLM provider" value={selectedProvider.id} onChange={event => changeProvider(event.target.value as LLMProviderId)}>{LLM_PROVIDER_PRESETS.map(provider => <option key={provider.id} value={provider.id}>{provider.label}</option>)}</select></label>
        <label>Endpoint<input aria-label="Endpoint URL" placeholder={selectedProvider.id === "webllm" ? "Runs locally via WebGPU (no endpoint)" : "Endpoint URL"} disabled={selectedProvider.id === "webllm"} value={selectedProvider.id === "webllm" ? "browser://webllm" : (config.endpointUrl ?? "")} onChange={event => setConfig({ ...config, endpointUrl: event.target.value })} /></label>
        <label>Model<input aria-label="Model" placeholder="Model" value={config.model ?? ""} onChange={event => setConfig({ ...config, model: event.target.value })} /></label>
        <label>Key<input aria-label="API key" placeholder={selectedProvider.requiresApiKey ? "Kept in memory only" : selectedProvider.id === "webllm" ? "Not needed for in-browser SLM" : "Not needed for local Ollama"} type="password" disabled={!selectedProvider.requiresApiKey} value={config.apiKey ?? ""} onChange={event => setConfig({ ...config, apiKey: event.target.value })} /></label>
        {selectedProvider.id === "webllm" && <p className="fine">Runs in this Workbench app via WebGPU (lazy 6.1 MB engine chunk; first run caches ~880 MB weights for <code>Llama-3.2-1B-Instruct-q4f16_1-MLC</code>). Not bundled inside the standalone on-site control script.</p>}
      </div>}
      <button type="button" className="follow-spot" onClick={() => onEvolve(showConfig ? config : undefined)}>Evolve variants with AI</button>
      {strategist && <div className="result" aria-live="polite">
        <p><strong>{strategist.mode === "endpoint" ? `Provider: ${LLM_PROVIDER_PRESETS.find(item => item.id === strategist.provider)?.label ?? strategist.provider}` : "Deterministic zero-key fallback"}</strong></p>
        {strategist.fallbackReason && <p className="fine">Fallback reason: {strategist.fallbackReason}</p>}
        <p>{strategist.insight}</p>
        <p className="state-pass">Accepted new arms: {strategist.acceptedArms.length}</p>
        <p className={strategist.rejectedCandidates.length ? "state-fail" : undefined}>Rejected unsafe candidates: {strategist.rejectedCandidates.length}</p>
      </div>}
    </div>

    <div className="brain" aria-labelledby="genetic-title">
      <h3 id="genetic-title">Genetic breeding</h3>
      <p className="fine">Crosses the two best variants and mutates a few genes. Offspring face the same gate.</p>
      <button type="button" className="house-light" onClick={onGeneticEvolve}>Breed a variant</button>
      {latestEvolution && <div className="result" aria-live="polite">
        <p>Child <code>{latestEvolution.childArm.id}</code> from <code>{latestEvolution.parentArmId}</code>; genes {latestEvolution.mutatedGenes.join(", ")}.</p>
        <p className={evolutionPassed ? "state-pass" : "state-fail"}>Verification Gate: {latestEvolution.verification.accepted ? "passed" : "rejected"}{latestEvolution.verification.accepted && !latestEvolution.admitted ? " · duplicate of an existing variant" : ""}</p>
        {geneticNote && <p>{geneticNote}</p>}
      </div>}
    </div>
  </section>;
}
