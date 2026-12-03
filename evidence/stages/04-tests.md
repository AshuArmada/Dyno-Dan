# Stage 4 — Automated Tests & Verification Matrix

- **Initial Suite Generation:**
  - **Model:** `gpt-5.6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write`
  - **Codex Thread ID:** `01a23b97-8b22-77b1-bd44-f5040b918e34`
  - **Token Usage:** `input_tokens: 1702484`, `cached_input_tokens: 1634176`, `output_tokens: 13520`, `reasoning_output_tokens: 2814`
- **Iterative Test-Alignment Passes (after running Vitest directly):**
  - `01a23b9e-9cd0-7c40-b0e3-ecd9e7102904` (`gpt-5.6-luna`, `medium`): resolved 4 assertion mismatches (`contrast.test.ts`, `openMeteo.test.ts`, `compiler.test.ts`, `app.test.tsx` cleanup/initial region).
  - `01a23ba0-d04c-7692-92a6-8da890382456` (`gpt-5.6-luna`, `low`): aligned `regional-holiday` tie-break order in `compiler.test.ts` and multi-match `rolled-back` assertion.
  - `01a23ba3-4807-7493-9f04-35d907314df0` (`gpt-5.6-luna`, `low`): fixed remaining `rolled-back` and split-element `Tick #1` DOM queries in `app.test.tsx`.

## Why This Model & Reasoning Effort
Writing unit and integration tests against a frozen spec is well-scoped for `gpt-5.6-luna` at `medium` effort, while follow-up selector/assertion adjustments require only `low` effort.

## Deliverables & Verification
- `vitest.config.ts`
- `tests/engine/compiler.test.ts` (9 tests)
- `tests/engine/contrast.test.ts` (3 tests)
- `tests/engine/verification.test.ts` (10 tests)
- `tests/engine/snapshots.test.ts` (2 tests)
- `tests/adapters/openMeteo.test.ts` (6 tests)
- `tests/integration/app.test.tsx` (3 tests)
- **Verified Check:** `node ./node_modules/vitest/vitest.mjs run` → **6 test files passed, 33/33 tests passed** (exit `0`).
