# v2 Stage 15 — Audit Hardening & Review Fixes

**Stage:** `v2-15`  
**Commit:** `0ca44af`

The three Codex threads below merged cleanly in `0ca44af`.

## v2-15a Implementation & Independent Review

- **Implementation:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a243b7-0dc2-70a3-a3ed-d51b575354dd`
- **Token Usage:** `input: 732783` (`cached: 675968`), `output: 8080` (`reasoning: 2391`)
- **Independent Review:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `read-only` (`review`)
- **Codex Thread ID:** `01a243bb-c798-7d30-b9bd-f09c52e4bcc0`
- **Review Report:** [v2-stage-15-review-report.md](../logs/v2-stage-15-review-report.md)

## v2-15b Review Fixes

- **Model:** `gpt-5.6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a243bd-999c-7423-9ad8-33e47733db35`
- **Token Usage:** `input: 796576` (`cached: 741632`), `output: 8899` (`reasoning: 2469`)

## Deliverables & Verification

- Preserved sticky session/bounce state across SDK reloads with token-expiry renewal (`src/sdk/exporter.ts`), same-origin `POST` support when `DYNO_ALLOWED_ORIGINS` is empty (`server/index.ts`), moved `SIGTERM`/`SIGINT`/`beforeExit` listeners to CLI startup (`server/index.ts`), periodic stale rate-limit bucket pruning plus injected-clock `verifyToken` (`server/index.ts`), `resetSite` for configured-but-unfetched sites plus an admin-gated `admitArm` trust-boundary comment (`server/policyStore.ts`), Dockerfile `/app/server/data` directory ownership before `USER node`, README Docker volume and origin flags, AGENTS.md `server/` separation-of-concerns rules, and regression tests in `tests/sdk/domMutator.test.ts` and `tests/server/policyStore.test.ts`.
- **Verified Checks at commit `0ca44af`:**
  - `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
  - `node ./node_modules/vitest/vitest.mjs run` — **11 test files passed (11), 76/76 tests passed**
  - `node ./node_modules/vite/bin/vite.js build` — **51 modules transformed, built in `1.01s`**
  - `npm run build:sdk` — `dist/dyno-sdk.global.js` (`53.1kb`)
  - `npm run build:server` — `dist/server.mjs` (`43.2kb`)
  - `probe4.ts` behavioral checks — `SIGTERM listeners added by 3 servers: 0`, `XFF spoofed ok: 10 limited: 20`, `same-origin browser POST with default (empty) DYNO_ALLOWED_ORIGINS: 200`
