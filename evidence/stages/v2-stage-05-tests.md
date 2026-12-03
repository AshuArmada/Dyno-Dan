# v2 Stage 5 — Comprehensive Deterministic Test Matrix

- **Initial Test Matrix Run:**
  - **Model:** `gpt-5.6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write`
  - **Codex Thread ID:** `01a23c6c-f554-7e81-ae3c-61bfebbd97bf`
  - **Token Usage:** `input_tokens: 2421586`, `cached_input_tokens: 2278272`, `output_tokens: 15374`, `reasoning_output_tokens: 4257`
- **Targeted Selector/Assertion Alignment:**
  - **Model:** `gpt-5.6-luna` | **Reasoning Effort:** `low` | **Sandbox:** `workspace-write`
  - **Codex Thread ID:** `01a23c74-d83b-76f0-bb0e-8cffbed7adca`
  - **Token Usage:** `input_tokens: 71027`, `cached_input_tokens: 39936`, `output_tokens: 852`, `reasoning_output_tokens: 69`

## Why This Model & Reasoning Effort
Authoring 7 deterministic unit, SDK, adapter, and React integration suites against frozen contracts fits `gpt-5.6-luna` at `medium` effort, while adjusting 2 test selectors after running Vitest required only `low` effort.

## Deliverables & Verification
- Removed obsolete v1 tests (`openMeteo.test.ts`, `compiler.test.ts`, `snapshots.test.ts`, `app.test.tsx`).
- Added/updated v2 test suites (`tests/`):
  - `tests/engine/siteAst.test.ts` (3 tests)
  - `tests/engine/bandit.test.ts` (4 tests)
  - `tests/engine/contrast.test.ts` (2 tests)
  - `tests/engine/verification.test.ts` (4 tests)
  - `tests/adapters/llmStrategist.test.ts` (3 tests)
  - `tests/sdk/domMutator.test.ts` (3 tests)
  - `tests/integration/workbench.test.tsx` (1 end-to-end integration test)
- **Verified Checks:**
  - `node ./node_modules/typescript/bin/tsc --noEmit` — passed (`TSC=0`)
  - `node ./node_modules/vitest/vitest.mjs run` — **7 test files passed, 20/20 tests passed** (`VITEST=0`)
