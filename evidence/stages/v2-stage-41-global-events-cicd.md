# v2 Stage 41 — Global Events Catalog & CI/CD

**Stages:** `v2-41` / `v2-41a` / `v2-41b`  
**Commit:** `9307e0d` (`v2-41`; preceded by `a89313e`, Stage 40 unified Lit Stage UI & dead-code cleanup)

## v2-41 Implementation

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `high`
- **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a256b2-e3d5-7103-bb60-49328958deef`

## Scope

- Added static, zero-runtime-fetch `src/engine/globalEventsCatalog.json` with 402 entries, including 382 Nager.Date public holidays across 2026–2027 merged with curated global, cultural, and retail windows including `IN` and `GLOBAL`.
- Added `GLOBAL_EVENTS`, `GlobalEventEntry`, `GlobalEventQuery`, `GlobalEventCategory`, `GlobalEventRegion`, and `queryGlobalEvents` in `src/engine/regionalEvents.ts`, re-exported via `src/engine/index.ts`.
- Added dynamic `sceneLayout` and `sceneCta` updates in `src/ui/IntroPage.tsx`.
- Added `scripts/sync-global-events.mjs` for Nager.Date public-holiday synchronization and an offline `--check` catalog validator.
- Updated `.github/workflows/ci.yml` with `--check` validation, `build:guardrails`, and a `deploy-vercel` job gated on pushes to `main`; added `.github/workflows/sync-global-events.yml` with a weekly schedule and manual dispatch.
- Added WCAG contrast, filtering, ISO year scoping, and fallback coverage in `tests/engine/regionalEvents.test.ts` (9 tests total in the file).

## v2-41a Independent Review

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `high`
- **Sandbox:** `read-only (review)`
- **Codex Thread ID:** `01a256bb-8a81-7832-8e5b-3d50aaac8974`
- **Review command:** `codex exec review --uncommitted`

## v2-41b Review Fixes

- **Model:** `gpt-6-luna`
- **Reasoning Effort:** `medium`
- **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a256bd-5716-7b10-b29f-da5aab0005fd`
- Fixed both `[P2]` findings from the independent review; details are in [the review report](../logs/v2-stage-41-review-report.md).
