# Dyno-Dan v2 (PulseMorph)

Dyno-Dan is a guardrail-protected, Two-Brain autonomous website optimization engine and drop-in DOM SDK. It adapts layout, visual style, section priority, CTA placement, and motion to visitor context without compromising the base site.

## What it solves

Unsafe experimentation can hide the primary CTA, break accessibility, destroy stateful UI, or overload constrained visitors. Dyno-Dan compiles and verifies candidate mutations, selects only approved variants at runtime, and preserves a safe fallback.

## Two-Brain architecture

- **Brain 2 — real-time selection:** a sub-2 ms contextual Thompson Sampling bandit chooses among verified arms using anonymous, bucketed context. It supports session stickiness, posterior updates, hourly/exponential decay, safe global priors, and deterministic injected clocks/PRNGs.
- **Brain 1 — async strategy:** an LLM Mutation Strategist proposes plans outside the real-time path. It supports configurable OpenAI, Google Gemini, Anthropic Claude, OpenRouter, Groq, Ollama, and custom OpenAI-compatible providers, plus a zero-key deterministic fallback. API keys stay strictly in memory. Every response is validated, compiled, and sent through the Verification Gate before admission.

## Universal targets and motion safety

### On-site control panel

`npm run build:sdk` creates the visitor runtime at `dist/dyno-sdk.global.js` and a separate, lazy control bundle at `dist/dyno-control.global.js`. Regular visitors do not download panel or LLM strategist code. Add `?dyno_control=1` to open the floating Shadow DOM panel for a session, or call `window.DynoDan.openControl()` from the host page. Use `window.DynoDan.mountControl(el)` to mount the panel in a specific element. Set `data-dyno-control="off"` on the SDK script (or pass `controlEnabled: false` through the runtime API) to disable panel loading.

Admin tokens and provider API keys are held only in panel memory. They are never written to localStorage, sessionStorage, cookies, or the policy snapshot. Clear the panel or close it to release the in-memory values.

The workbench includes `cloud-saas`, `online-store`, and `motion-studio`. Custom HTML is ingested into typed AST data through a safe parser; it never uses `innerHTML`, `dangerouslySetInnerHTML`, `eval`, or raw HTML injection. Only safe text and `#`, `/`, and `https:` links are retained.

Provider preset model names such as `gpt-4o-mini`, `gemini-2.5-flash`, and `claude-sonnet-4-20250514` are point-in-time defaults. Keep them current or override them with `LLMConfig.model`, the control panel Model input, `resolveProviderPresets(...)`, or `globalThis.__DYNO_LLM_PRESETS__`.

The 3-tier Motion & Parallax Governor selects `full-parallax`, `reduced-motion`, or `static-lite` according to preference, device, network, performance, and surge budgets. Heavy or stateful scenes marked `data-dyno-lock` remain mounted and intact; forms, canvases, and videos are not remounted or destroyed.

## Verification Gate

Every candidate—local or LLM-generated—must pass AST validity, required primary CTA presence, mathematical WCAG 2.1 contrast, safe-link/XSS validation, `prefers-reduced-motion` compliance, and constrained-performance, slow-network, and surge budgets. The workbench includes four fault-injection demos: insufficient contrast, missing primary CTA, unsafe link XSS, and reduced-motion violation.

## Guardrails package and measurement

`npm run build:guardrails` produces zero-DOM, zero-React bundles in `dist/` and `packages/guardrails/dist/`. Import `dyno-dan/guardrails` from this repository, or package `packages/guardrails/` as `@dyno-dan/guardrails` for the pure AST, contrast, safe-link, and candidate verification API.

The SDK can synchronously pre-apply a verified sticky arm saved in the visitor session before the policy request returns, avoiding a visual switch when the returned arm matches. Add `buildAntiFlickerSnippet()` to the document head when a brief initial hide is preferred. After boot, `boot.trackGoal(goalName, value?)` records one conversion for the active arm; `onGoal` can observe the event in host code.

Policy insights include a fixed baseline holdout and a two-proportion lift report. A baseline holdout rate defaults to 10% in SDK runtime selection (and can be changed with `holdoutRate`); the pure bandit selector defaults to no holdout. Reports show absolute and relative lift, a two-sided p-value, and require at least 10 observations per arm before claiming 95% confidence.

## Architecture

- `src/engine/` — framework-agnostic TypeScript for the AST/parser, mutation compiler, bandit, motion governor, contrast, verification, diffs, and snapshots.
- `src/sdk/` — lightweight browser runtime for verified DOM application, engagement tracking, session stickiness, rollback, and embed/policy export.
- `src/adapters/` — LLM strategist providers, deterministic fallback strategist, and context signals.
- `src/ui/` — React multi-site/custom-HTML workbench, visitor personas, cohort simulator, and intelligence inspector.
- `server/` — shared Node policy/reward API (`policyStore.ts`, `index.ts`) with bounded session deduplication and static `dist/` serving.
- `tests/` — deterministic engine, adapter, SDK, server, and workbench coverage.

## Local development

```bash
npm install
npm run dev
npm run typecheck
npm test
npm run build
npm run server   # builds and runs shared backend + dist/ on http://localhost:8787
```

### Shared deployment and regional presets

The Node policy server accepts `DYNO_ADMIN_SECRET` for administrative reset/admission, `DYNO_TOKEN_SECRET` for signed session tokens, `DYNO_ALLOWED_ORIGINS` for CORS, `DYNO_TRUST_PROXY` and `DYNO_TRUSTED_HOPS` for proxy-aware rate limiting, and `DYNO_SITES_FILE` for validated custom site definitions. Regional presets are illustrative calendar labels only; they are resolved in the visitor's browser timezone and are never a claim about a visitor's identity or culture.

Build and run the container with:

```bash
docker build -t dyno-dan .
docker run --rm -p 8787:8787 -v dyno-data:/app/server/data -e DYNO_TOKEN_SECRET=change-me -e DYNO_ADMIN_SECRET=change-me -e DYNO_ALLOWED_ORIGINS=http://localhost:8787 dyno-dan
```

GitHub Pages can host the workbench and generated drop-in SDK, but cannot provide the shared reward API; configure an external Node server for `/api/policy` and `/api/reward`, or use the SDK's local fallback.

See the [Evidence Pack](EVIDENCE_PACK.md) for implementation and verification evidence, and the [Architecture Diagram](docs/architecture.svg) for the full-stack 3-visitor data flow.

## License

Licensed under the [Apache-2.0 License](LICENSE).
