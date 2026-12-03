# v2 Stage 9 — Genetic Variant Evolution & `localStorage` Persistence

- **Primary Build Run:**
  - **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `workspace-write`
  - **Codex Thread ID:** `01a23d0b-9cd2-7c02-9378-a92cf4404091`
  - **Token Usage:** `input_tokens: 1537409`, `cached_input_tokens: 1463424`, `output_tokens: 22312`, `reasoning_output_tokens: 4871`
- **Targeted Integration Test Selector Fix:**
  - **Model:** `gpt-5.6-luna` | **Reasoning Effort:** `low` | **Sandbox:** `workspace-write`
  - **Codex Thread ID:** `01a23d14-b3dc-7f40-859a-c759b455d881`
  - **Token Usage:** `input_tokens: 87257`, `cached_input_tokens: 79104`, `output_tokens: 669`, `reasoning_output_tokens: 94`

## Why This Model & Reasoning Effort
Designing an algorithmic genetic mutator (`evolveVariantGeneration`) that breeds safe child layouts from winning parent arms while preserving locked scenes, primary CTAs, WCAG contrast, and pool-pruning invariants fits `gpt-6-luna` at `high` reasoning, while updating 2 test matchers afterward used `gpt-5.6-luna` at `low` effort.

## Deliverables & Verification
- **Genetic Evolution Engine (`src/engine/evolution.ts`, `src/engine/index.ts`):** Pure TypeScript deterministic breeding (`evolveVariantGeneration`) mutating section order, layout mode, collapsed sections, CTA placement, density, and safe palettes—gated by `verifyCandidateArm` and pruning weakest non-baseline arms past `maxPoolSize`.
- **Per-Site `localStorage` Persistence (`src/sdk/persistence.ts`, `src/sdk/index.ts`):** Schema-validated `loadPersistedSiteState`, `savePersistedSiteState`, and `clearPersistedSiteState` preserving evolved arms and learned posteriors across page reloads (with zero secrets/PII).
- **UI & Tests (`App.tsx`, `IntelligenceInspector.tsx`, `ControlPage.tsx`, `styles.css`, `tests/engine/evolution.test.ts`, `tests/sdk/domMutator.test.ts`, `tests/integration/workbench.test.tsx`):** Added **"Breed New Variant (Genetic)"**, lineage display, Control Page persistence status, and 6 new unit/integration tests.
- **Verified Checks:**
  - `node ./node_modules/typescript/bin/tsc --noEmit` — `TSC=0`
  - `node ./node_modules/vitest/vitest.mjs run` — **9 test files passed, 32/32 tests passed** (`VITEST=0`)
  - `node ./node_modules/vite/bin/vite.js build --clearScreen false` — **49 modules transformed, built in `952ms`** (`VITE=0`)
