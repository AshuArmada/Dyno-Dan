# v2 Stage 17 — Multi-Provider Brain 1 & Review Fixes

**Stage:** `v2-17`  
**Commit:** `21f2e48`

The three Codex threads below were combined in `21f2e48`.

## v2-17a Multi-Provider Implementation

- **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a243c9-8a7d-7030-8a03-4b13639673b8`
- **Token Usage:** Initial `input: 618425` (`cached: 581632`), `output: 10136` (`reasoning: 2266`); resume (`localhost.test` fix) `input: 756424` (`cached: 717696`), `output: 10808` (`reasoning: 2440`)

## v2-17 Independent Review

- **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `read-only` (`review`)
- **Codex Thread ID:** `01a243cf-f5fb-7540-9efe-5ab275a733ce`
- **Review Report:** [v2-stage-17-review-report.md](../logs/v2-stage-17-review-report.md)

## v2-17b Review P2 Fix

- **Model:** `gpt-5.6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a243d1-2606-7c42-adb5-8eea48ef6ead`
- **Token Usage:** `input: 73206` (`cached: 53120`), `output: 1289` (`reasoning: 256`)

## Deliverables & Verification

- Added `LLM_PROVIDER_PRESETS` and multi-provider adapters (`openai`, `gemini`, `anthropic`, `openrouter`, `groq`, `ollama`, `custom`) in `src/adapters/llmStrategist.ts`, including Gemini `:generateContent` with the `x-goog-api-key` header and fenced JSON cleanup; added the provider `<select>` UI in `src/ui/IntelligenceInspector.tsx` that clears `apiKey` cleanly on provider switches, `src/ui/styles.css`, README Brain 1 provider documentation, and unit/integration tests in `tests/adapters/llmStrategist.test.ts` and `tests/integration/workbench.test.tsx`.
- **Verified Checks at commit `21f2e48`:**
  - `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
  - `node ./node_modules/vitest/vitest.mjs run` — **11 test files passed (11), 82/82 tests passed**
  - `node ./node_modules/vite/bin/vite.js build` — **51 modules transformed, built in `1.12s`**
  - `npm run build:sdk` — `dist/dyno-sdk.global.js` (`53.1kb`)
  - `npm run build:server` — `dist/server.mjs` (`43.2kb`)
