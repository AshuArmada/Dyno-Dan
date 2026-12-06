# v2 Stage 25 — Control Page Configurable Runner & Light Theme

**Stage:** `v2-25` / `v2-25a`  
**Commit:** `74cf070`

## v2-25 Implementation

- **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` → `low` | **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a24ad1-6c83-7c90-be90-3276d8748c17`
- **Token Usage:** `input: 1478786` (`cached: 1315712`), `output: 13933` (`reasoning: 2114`)

## v2-25a Independent Review

- **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `read-only` (`review`)
- **Codex Thread ID:** `01a24ad9-573b-7e60-8441-89e2df9a3ebc`
- **Review Report:** [v2-stage-25-review-report.md](../logs/v2-stage-25-review-report.md)

## Deliverables & Verification

- Widened `simulateVisitorCohort` count sizing in `src/engine/mutator.ts` to `1..500`.
- Added the synthetic **Configurable Location & Event Test Runner** to `src/ui/ControlPage.tsx`, wired via `ast`/`arms` from `src/ui/App.tsx`. Inputs cover region/location, timezone, calendar month/event selector resolving `resolveRegionalEvent`, device/time/visitor/network/motion/sample-size/seed; outputs include statistical power summary (`assessContextPower`), per-arm breakdown, and deterministic `Preview Brain 1 for Config` without mutating persisted live visitor state.
- Applied a WCAG-AA light theme across `.control-page` / `.workbench.light-control` in `src/ui/styles.css` and in the Shadow DOM control drawer `src/sdk/controlPanel.ts`.
- Added integration test coverage in `tests/integration/workbench.test.tsx`.
- **Verified Checks at commit `74cf070`:**
  - `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
  - `node ./node_modules/vitest/vitest.mjs run` — **13 test files passed (13), 99/99 tests passed** (`workbench.test.tsx`: 9)
  - `node ./node_modules/vite/bin/vite.js build` — **51 modules transformed, built in `1.20s`**
  - `npm run build:sdk` — `dist/dyno-sdk.global.js` (`67.8kb`) + `dist/dyno-control.global.js` (`53.9kb`), `SDK_BUNDLE_ISOLATED=True`
  - `npm run build:server` — `dist/server.mjs` (`53.9kb`)
