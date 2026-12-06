# v2 Stage 33 Independent Review Report

- **Command:** `codex exec review --base 6857bbc -m gpt-6-luna -c model_reasoning_effort=high`
- **Codex Thread ID:** `01a24c5d-c0c1-7930-ad41-1a7de82cf3c8`
- **Reviewed Commit:** `6fb12a4`
- **Fixed In:** `fbd8941` (`v2-33b`)
- **Findings:** 1 `[P1]`, 1 `[P2]`

## Findings

1. **[P1] Apply holdout assignment when a remote arm is returned — `src/sdk/exporter.ts:134`**

   Remote `/api/policy` responses selected `remote.selectedArmId` without honoring `holdoutRate`. Fixed in `fbd8941` by adding server-side `holdoutRate` + `assignmentMode` in `server/index.ts`, forwarding `holdoutRate` from `src/sdk/exporter.ts`, applying client holdout fallback when remote responses omit `assignmentMode`, and adding HTTP/SDK tests.

2. **[P2] Make the guardrails export resolvable to package consumers — `package.json:18-19`**

   Root `package.json` was marked `private: true` with name `dyno-dan` while docs mentioned `@dyno-dan/guardrails`. Fixed in `fbd8941` by adding publishable `packages/guardrails/package.json` (`@dyno-dan/guardrails`), emitting bundles into both `dist/` and `packages/guardrails/dist/` via `npm run build:guardrails`, and aligning `README.md`.
