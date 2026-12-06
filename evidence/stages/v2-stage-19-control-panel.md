# v2 Stage 19 — Lazy On-Site Shadow DOM Control

**Stage:** `v2-19`  
**Commit:** `ac5f320`

- **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` → `medium` | **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a24a83-fb59-7c43-a0d1-f0df40e3d4b2`
- **Token Usage:** `input: 2494741` (`cached: 2332800`), `output: 29355` (`reasoning: 7145`)

## Deliverables & Verification

- Split SDK and control bundles in `package.json` (`dist/dyno-sdk.global.js` + lazy `dist/dyno-control.global.js`); added `src/sdk/controlEntry.ts` and the zero-`innerHTML` Shadow DOM drawer in `src/sdk/controlPanel.ts`.
- Added runtime bridge and lazy loader in `src/sdk/exporter.ts` (`?dyno_control=1`, `DynoDan.openControl()`, `DynoDan.mountControl(el)`, `data-dyno-control="off"`); added `data-dyno-lock` sibling protection in `src/sdk/domMutator.ts`, documentation in `README.md`, and tests in `tests/sdk/controlPanel.test.ts` and `tests/sdk/domMutator.test.ts`.
- **Verified Checks at commit `ac5f320`:**
  - `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
  - `node ./node_modules/vitest/vitest.mjs run` — **12 test files, 88/88 passed**
  - `node ./node_modules/vite/bin/vite.js build` — **51 modules in `1.17s`**
  - `npm run build:sdk` — `dist/dyno-sdk.global.js` (`59.6kb`) + `dist/dyno-control.global.js` (`46.8kb`); `SDK_BUNDLE_ISOLATED=True`
  - `npm run build:server` — `dist/server.mjs` (`43.2kb`)
