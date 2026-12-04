# v2 Stage 13 Review Report

**Command:** `codex exec review --base fef7557 -m gpt-6-luna -c model_reasoning_effort=high`  
**Codex Thread ID:** `01a24333-e882-7802-9220-8d89b4649d69`

## Findings

- **[P2] `src/sdk/exporter.ts:10` — Configurable deployment URLs:** `generateEmbedSnippet` defaulted to `./dyno-sdk.global.js` and `/api/policy` relative to the target site's origin rather than configurable absolute deployment URLs.
- **[P2] `server/index.ts:24` — Documented token secret:** The server ignored the documented `DYNO_TOKEN_SECRET` environment variable.
