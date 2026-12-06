# v2 Stage 27 — SDK Drawer Persistence, Variant Effects & 3-Tab Studio UX

**Stage:** `v2-27` / `v2-27a` / `v2-27b`  
**Commits:** `1e1d9b0` (`v2-27`), `3551764` (`v2-27b`)

## v2-27 Implementation

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `high` → `medium` → `low`
- **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a24bce-9386-7253-900c-3347aff11493`
- **Token Usage:** input: `6483629` (`cached: 6162560`), output: `38433` (`reasoning: 10023`)

## v2-27a Independent Review

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `high`
- **Sandbox:** `read-only` (`review`)
- **Codex Thread ID:** `01a24be1-272a-7b11-9017-c4726b698538`
- **Review Report:** [v2-stage-27-review-report.md](../logs/v2-stage-27-review-report.md)

## v2-27b Review Fixes

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `medium`
- **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a24be3-2f80-7c51-b568-44b6cf5d8230`
- **Token Usage:** input: `2014345` (`cached: 1924096`), output: `14819` (`reasoning: 2053`)

## Deliverables & Verification

- Fixed DOM variant switching & collapse fidelity in `src/sdk/domMutator.ts` (`display: none` restoration/clearing on `collapsedIds` + `restoreDOMState` before switching arms).
- Preserved `dyno-control-open:${siteId}` state across SPA navigation/unmount (`stop()` vs explicit `closeControl()`), synced `bridge.previewArm` (`restoreDOMState`), added offline `local-fallback` auto-selection/application/tracking, and added honest remote admission error reporting in `src/sdk/exporter.ts` and `src/sdk/controlEntry.ts`.
- Redesigned on-site Shadow DOM drawer (`src/sdk/controlPanel.ts`) into a clean light-theme 3-tab studio (`"Variants & Live"`, `"Test & Insights"`, `"Advanced"`) with clickable variant cards, immediate `<select>` synchronization, single-section custom AST fallback in genetic breeding, and clear AI/genetic publishing feedback.
- Simplified `src/ui/ControlPage.tsx` and `src/ui/styles.css` with a 3-metric KPI strip, 1-click scenario presets, and collapsible secondary controls.
- Added regression coverage in `tests/sdk/controlPanel.test.ts` (12 tests) and `tests/sdk/domMutator.test.ts` (18 tests).

**Verified Checks at commit `3551764`:**

- `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
- `node ./node_modules/vitest/vitest.mjs run` — **13 test files passed (13), 105/105 tests passed**
- `node ./node_modules/vite/bin/vite.js build` — **51 modules transformed, built in `1.05s`**
- `npm run build:sdk` — `dist/dyno-sdk.global.js` (`70.0kb`) + `dist/dyno-control.global.js` (`72.0kb`), `SDK_BUNDLE_ISOLATED=True`
- `npm run build:server` — `dist/server.mjs` (`53.9kb`)
