# v2 Stage 35 — Swiss Technical Specimen Intro Page & Async Origin Sync

**Stage:** `v2-35` / `v2-35a` / `v2-35b`  
**Commits:** `454789d` (`v2-35`), `d4d8877` (`v2-35b`)

## v2-35 & v2-35b Implementation

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `high` → `low`
- **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a24ca1-ee69-7412-b7d6-1b28fbc2e911`
- **Token Usage:** input: `6249494` (`cached: 5793536`), output: `78984` (`reasoning: 24293`)

## v2-35a Independent Review

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `high`
- **Sandbox:** `read-only` (`review`)
- **Codex Thread ID:** `01a24cac-70d3-71d0-83d3-07da80f81436`
- **Review Report:** [v2-stage-35-review-report.md](../logs/v2-stage-35-review-report.md)

## Deliverables & Verification

- Built Swiss Technical Specimen / Editorial Intro Page in `src/ui/IntroPage.tsx` using live `assertSafeVariant`, `contrastRatio`, `resolveRegionalEvent`, and `resolveEffectiveMotionTier` calculations.
- Wired Intro view + `?view=intro` entry in `src/ui/App.tsx` without disrupting default Workbench test initialization, added responsive specimen styles in `src/ui/styles.css` (zero overflow at `1440x900` and `375x812`), and verified high-contrast `.dyno-region-badge` & unified `activeEvent` across status pill and hero badge.
- Fixed async `origin.region` synchronization (`v2-35b`, `d4d8877`) and added Intro interaction + region sync tests in `tests/integration/workbench.test.tsx` (11 tests).
- **Verified Checks at commit `d4d8877`:**
  - `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
  - `node ./node_modules/vitest/vitest.mjs run` — **14 test files passed (14), 116/116 tests passed**
  - `node ./node_modules/vite/bin/vite.js build` — **53 modules transformed, built in `1.15s`**
  - `npm run build:sdk` — `dist/dyno-sdk.global.js` (`76.2kb`) + `dist/dyno-control.global.js` (`77.9kb`), `SDK_BUNDLE_ISOLATED=True`
  - `npm run build:server` — `dist/server.mjs` (`55.7kb`)
  - `npm run build:guardrails` — `dist/dyno-guardrails.mjs` (`22.7kb`) + `dist/dyno-guardrails.global.js` (`24.6kb`) + `packages/guardrails/dist/`, `GUARDRAILS_ISOLATED=True`
