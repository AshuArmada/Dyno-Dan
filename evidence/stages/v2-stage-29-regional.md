# v2 Stage 29 — Regional Seasonal Palettes, Event DOM Hooks & Copy-Aware Strategist Fallback

**Stage:** `v2-29` / `v2-29a`  
**Commit:** `810e42f`

## v2-29 Implementation

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `medium`
- **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a24c33-f783-7800-b932-4d51216b0ecd`
- **Token Usage:** input: `1096349` (`cached: 992896`), output: `10077` (`reasoning: 1547`)

## v2-29a Independent Review

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `high`
- **Sandbox:** `read-only` (`review`)
- **Codex Thread ID:** `01a24c38-88c3-7ff1-a79d-559d09564517`
- **Review Report:** [v2-stage-29-review-report.md](../logs/v2-stage-29-review-report.md)

## Deliverables & Verification

- Replaced the single shared palette in `src/engine/regionalEvents.ts` with 6 distinct WCAG-verified regional & seasonal themes (India warm amber/gold, Russia/Japan crisp ice/cyan, US/Germany deep slate/indigo & holiday indigo-emerald), all 60 presets meeting `>= 4.5` text/CTA contrast and `>= 3` accent contrast.
- Updated `src/sdk/domMutator.ts` (`applyVariantToDOM` & `restoreDOMState`) to attach and reversibly clean up `data-dyno-region-event-name` and `--dyno-event-bg`/`--dyno-event-fg`/`--dyno-event-accent`/`--dyno-event-cta-bg`/`--dyno-event-cta-fg`.
- Updated `makeFallback` in `src/adapters/llmStrategist.ts` to emit a seasonal themed candidate alongside `strategist-fast-path`/`strategist-proof-first` and attach contextual `copyOverrides` only for sections approved in `ast.metadata.allowedCopy` / `allowCopyOverrides`.
- Added test coverage in `tests/engine/regionalEvents.test.ts` (3 tests), `tests/adapters/llmStrategist.test.ts` (12 tests), and `tests/sdk/domMutator.test.ts` (18 tests).

**Verified Checks at commit `810e42f`:**

- `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
- `node ./node_modules/vitest/vitest.mjs run` — **13 test files passed (13), 107/107 tests passed**
- `node ./node_modules/vite/bin/vite.js build` — **51 modules transformed, built in `1.09s`**
- `npm run build:sdk` — `dist/dyno-sdk.global.js` (`71.5kb`) + `dist/dyno-control.global.js` (`74.2kb`), `SDK_BUNDLE_ISOLATED=True`
- `npm run build:server` — `dist/server.mjs` (`54.9kb`)
