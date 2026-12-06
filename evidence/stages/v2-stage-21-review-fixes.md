# v2 Stage 21 — Independent Review & Fixes

**Stage:** `v2-21a` / `v2-21b`  
**Commit:** `53c704d`

## v2-21a Independent Review

- **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `read-only` (`review`)
- **Codex Thread ID:** `01a24a9e-51d3-7af1-a759-e52f6ef972c0`
- **Review Report:** [v2-stage-21-review-report.md](../logs/v2-stage-21-review-report.md)

## v2-21b Review Fixes

- **Model:** `gpt-6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a24aa0-a946-7b51-8f44-8dadb369ef0e`
- **Token Usage:** `input: 429035` (`cached: 355840`), `output: 4817` (`reasoning: 900`)

## Deliverables & Verification

- Separated inline `:host` flow from floating `:host(.floating)` positioning in `src/sdk/controlPanel.ts`; forwarded `encodeContextKey` in `server/policyStore.ts`; added a post-load `stopped` guard in `src/sdk/exporter.ts`.
- Added regression tests in `tests/sdk/controlPanel.test.ts` and `tests/server/policyStoreAdmit.test.ts`.
- **Verified Checks at commit `53c704d`:**
  - `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
  - `node ./node_modules/vitest/vitest.mjs run` — **13 test files passed (13), 94/94 passed locally** — 13 in committed suites + 1 local fixture test in `policyStore.test.ts`
  - `node ./node_modules/vite/bin/vite.js build` — **51 modules in `1.09s`**
  - `npm run build:sdk` — `dist/dyno-sdk.global.js` (`66.9kb`) + `dist/dyno-control.global.js` (`50.0kb`); `SDK_BUNDLE_ISOLATED=True`
  - `npm run build:server` — `dist/server.mjs` (`49.5kb`)
