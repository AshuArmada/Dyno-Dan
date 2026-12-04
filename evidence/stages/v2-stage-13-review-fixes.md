# v2 Stage 13 — Independent Review & Fixes

## v2-13a Review

- **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `read-only` (`review`)
- **Codex Thread ID:** `01a24333-e882-7802-9220-8d89b4649d69`
- **Review Report:** [v2-stage-13-review-report.md](../logs/v2-stage-13-review-report.md)
- **Findings:** Two `[P2]` defects were recorded: configurable absolute deployment URLs were needed in `src/sdk/exporter.ts`, and `server/index.ts` ignored the documented `DYNO_TOKEN_SECRET` environment variable.

## v2-13b Fixes

- **Commit:** `98314c5`
- **Model:** `gpt-5.6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a24336-00bf-7630-94f7-0e748267494d`
- **Initial Token Usage:** `input_tokens: 453468`, `cached_input_tokens: 406912`, `output_tokens: 6208`, `reasoning_output_tokens: 1546`
- **Resume Testfix Token Usage:** `input_tokens: 635200`, `cached_input_tokens: 586112`, `output_tokens: 6746`, `reasoning_output_tokens: 1642`

## Deliverables & Verification
1. **Server fixes (`server/index.ts`):** Added the `tokenSecret` option with `DYNO_TOKEN_SECRET` / `DYNO_SESSION_SECRET` precedence, policyVersion-bound session tokens, `404` for unknown reward sites, and rightmost untrusted XFF hop selection.
2. **SDK fix (`src/sdk/exporter.ts`):** Added `baseUrl` / origin resolution in `generateEmbedSnippet`.
3. **Regression tests:** Updated `tests/sdk/domMutator.test.ts` and `tests/server/policyStore.test.ts`.
4. **Verified Checks at commit `98314c5`:**
   - `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
   - `node ./node_modules/vitest/vitest.mjs run` — **11 test files passed, 69/69 tests passed**
   - `node ./node_modules/vite/bin/vite.js build` — **51 modules transformed, built in `997ms`**
   - `npm run build:sdk` — `dist/dyno-sdk.global.js` (`52.4kb`)
   - `npm run build:server` — `dist/server.mjs` (`41.9kb`)
