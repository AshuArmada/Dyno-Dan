# v2 Stage 23 — Privacy, Retired Rewards & Power Guidance

**Stage:** `v2-23` / `v2-23a` / `v2-23b`  
**Commit:** `55b0c11` / `bb4fdbf`

## v2-23 Implementation

- **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` → `medium` | **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a24aba-d7de-7232-97e7-f0939af68a46`
- **Token Usage:** `input: 3400351` (`cached: 3222656`), `output: 23223` (`reasoning: 6274`)

## v2-23a Independent Review

- **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `read-only` (`review`)
- **Codex Thread ID:** `01a24ac6-c33c-7f01-90a1-8fecfe724047`
- **Review Report:** [v2-stage-23-review-report.md](../logs/v2-stage-23-review-report.md)

## v2-23b Review Fix

- **Model:** `gpt-6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a24ac8-b3be-7783-a3b1-ae92882346c5`
- **Token Usage:** `input: 167733` (`cached: 147840`), `output: 1767` (`reasoning: 84`)

## Deliverables & Verification

- Committed `sites/gitify.site.json` together with its `PolicyStore` test in `tests/server/policyStore.test.ts`.
- Protected optimization analytics behind admin auth (`GET /api/policy?admin=1` requiring `x-dyno-admin-token` / `Bearer`). Unauthenticated responses return empty `contextPosteriors`, uniform `{ alpha: 1, beta: 1 }` priors, `evolvedCount: 0`, and server-computed `selectedArmId` for valid `contextKey`; reward POST returns `{ accepted }` only. `src/sdk/controlPanel.ts` locks shared-server posteriors/snapshot until admin unlock succeeds.
- Retained bounded `retiredArmIds` (32 ID cap, validated on load, cleared on reset) on `PersistedSiteState` / `PolicyStore.recordSessionReward`, accepting late rewards and bounce-to-click upgrades for recently pruned arms without resurrecting pruned arms.
- Added statistical-power significance and remaining-traffic guidance (`assessContextPower` in `src/engine/evolution.ts`, displayed in `src/ui/ControlPage.tsx` and `src/sdk/controlPanel.ts`).
- Documented point-in-time `LLM_PROVIDER_PRESETS` model defaults and added `resolveProviderPresets` / `globalThis.__DYNO_LLM_PRESETS__` runtime override support in `src/adapters/llmStrategist.ts` and `README.md`.
- **Verified Checks at commit `bb4fdbf`:**
  - `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
  - `node ./node_modules/vitest/vitest.mjs run` — **13 test files passed (13), 98/98 tests passed**
  - `node ./node_modules/vite/bin/vite.js build` — **51 modules transformed, built in `1.10s`**
  - `npm run build:sdk` — `dist/dyno-sdk.global.js` (`67.8kb`) + `dist/dyno-control.global.js` (`53.8kb`); `SDK_BUNDLE_ISOLATED=True`
  - `npm run build:server` — `dist/server.mjs` (`50.9kb` in `55b0c11`, `53.9kb` in `bb4fdbf`)
