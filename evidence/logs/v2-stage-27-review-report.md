# v2 Stage 27 Review Report

**Command:** `codex exec review --base fb4ef95 -m gpt-6-luna -c model_reasoning_effort=high`  
**Codex Thread ID:** `01a24be1-272a-7b11-9017-c4726b698538`  
**Reviewed Commit:** `1e1d9b0`  
**Fixed In:** `3551764` (`v2-27b`)

## Findings

1. **[P2] Apply a local variant when remote policy loading fails — `src/sdk/exporter.ts:93`**: When `fetchRemotePolicy` returned empty, `start()` exposed local arms/policy but returned early without choosing or applying an arm to the DOM or attaching engagement tracking. Fixed in `3551764` by sharing the selection/apply/tracking flow cleanly across `local-fallback` and `remote-policy` modes with local sticky persistence.
2. **[P2] Report remote admission failures to the caller — `src/sdk/exporter.ts:75`**: `bridge.admitArm` ignored `admitRemoteArm(...)` returning `false` and always returned `true`. Fixed in `3551764` by returning `!adminToken` on remote rejection while recording `remote-admit-failed` / `remote-admit-local-only` activity, updating `src/sdk/controlPanel.ts` AI and Breed handlers to inspect matching `recentEvents` entries cleanly, and reporting honest publishing status while keeping local preview active.
