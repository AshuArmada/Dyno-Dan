# v2 Stage 33 — Standalone Guardrails Package, Baseline Holdout Lift, Anti-Flicker & Goal API

**Stage:** `v2-33` / `v2-33a` / `v2-33b`  
**Commits:** `6fb12a4` (`v2-33`), `fbd8941` (`v2-33b`)

## v2-33 & v2-33b Implementation

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `high` → `medium`
- **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a24c51-79a9-7703-a1cd-18b7efa8e181`
- **Token Usage:** input: `9614161` (`cached: 8700288`), output: `83858` (`reasoning: 34590`)

## v2-33a Independent Review

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `high`
- **Sandbox:** `read-only` (`review`)
- **Codex Thread ID:** `01a24c5d-c0c1-7930-ad41-1a7de82cf3c8`
- **Review Report:** [v2-stage-33-review-report.md](../logs/v2-stage-33-review-report.md)

## Deliverables & Verification

- Extracted zero-dependency guardrail API into `src/guardrails/index.ts`, root `src/index.ts` / `package.json` exports (`dyno-dan/guardrails`), and publishable `packages/guardrails/package.json` (`@dyno-dan/guardrails`, verified zero React/DOM/bandit internals).
- Added baseline holdout sampling (`holdoutRate`, `assignmentMode`) across `src/engine/bandit.ts`, `server/index.ts`, and `src/sdk/exporter.ts`, plus two-proportion z-test lift statistics (`computeBaselineLiftReport` in `src/engine/evolution.ts`) surfaced in `src/ui/ControlPage.tsx` and `src/sdk/controlPanel.ts`.
- Added synchronous cached sticky-arm anti-flicker pre-apply + `buildAntiFlickerSnippet` and `trackGoal(goalName, value?)` / `onGoal` in `src/sdk/session.ts` and `src/sdk/exporter.ts`, keeping bounce-to-click upgrade semantics intact and attaching engagement tracking before async policy fetch resolves.
- Added tests in `tests/guardrails/guardrails.test.ts` (2), `tests/engine/bandit.test.ts` (11), `tests/engine/evolution.test.ts` (11), `tests/server/policyStore.test.ts` (15), `tests/sdk/controlPanel.test.ts` (14), `tests/sdk/domMutator.test.ts` (19).
- **Verified Checks at commit `fbd8941`:**
  - `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
  - `node ./node_modules/vitest/vitest.mjs run` — **14 test files passed (14), 114/114 tests passed**
  - `node ./node_modules/vite/bin/vite.js build` — **51 modules transformed, built in `1.25s`**
  - `npm run build:sdk` — `dist/dyno-sdk.global.js` (`76.2kb`) + `dist/dyno-control.global.js` (`77.9kb`), `SDK_BUNDLE_ISOLATED=True`
  - `npm run build:server` — `dist/server.mjs` (`55.7kb`)
  - `npm run build:guardrails` — `dist/dyno-guardrails.mjs` (`22.7kb`) + `dist/dyno-guardrails.global.js` (`24.6kb`) + `packages/guardrails/dist/`, `GUARDRAILS_ISOLATED=True`
