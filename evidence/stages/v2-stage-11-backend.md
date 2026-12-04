# v2 Stage 11 — Shared Policy Backend, Reload-Click Upgrade & Statistical Pruning

- **Backend & Hardening Run:**
  - **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `workspace-write`
  - **Codex Thread ID:** `01a24030-4b74-70f0-b186-c26a139d24a9`
  - **Token Usage:** `input_tokens: 9347806`, `cached_input_tokens: 9077888`, `output_tokens: 57432`, `reasoning_output_tokens: 27570`
- **Independent Review (`codex exec review --uncommitted`):**
  - **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `read-only` (`review`)
  - **Codex Thread ID:** `01a2404c-5d21-75e0-bb06-2ec293bb0109`
  - **Finding:** `[P2]` Unbounded `sessionRewards` ledger in `server/policyStore.ts` ([report](../logs/v2-stage-11-review-report.md)).
- **Review Fix Run:**
  - **Model:** `gpt-5.6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write`
  - **Codex Thread ID:** `01a2404e-30ec-7183-a6bd-c14985e55151`
  - **Token Usage:** `input_tokens: 305588`, `cached_input_tokens: 269440`, `output_tokens: 5846`, `reasoning_output_tokens: 2146`

## Deliverables & Verification
1. **Shared Node Policy Backend (`server/policyStore.ts`, `server/index.ts`, `src/sdk/remoteSync.ts`):** Added `/api/health`, `/api/policy`, `/api/reward`, `/api/arms/admit` (server-side `VerificationGate`), `/api/reset`, static `dist/` serving, bounded `sessionRewards` (`24h` TTL / `1000` cap per site), and fail-open `localStorage` fallback.
2. **Reload → Click Fix (`src/sdk/engagement.ts`, `src/sdk/session.ts`, `src/engine/bandit.ts`, `src/ui/App.tsx`):** Replaced boolean `rewarded` with `rewardState` (`none` / `bounced` / `converted`) + `sessionId`, set default hidden-tab `bounceAfterMs = 5000`, and implemented `upgradeFromBounce` so a post-reload CTA click upgrades `α=1, β=2` to `α=2, β=1` while deduplicating repeat clicks.
3. **Statistical Pruning & Sparse Blending (`src/engine/evolution.ts`, `src/engine/bandit.ts`):** Raised `MIN_PULLS_BEFORE_PRUNE` from `> 3` to `>= 30`, and blended sparse (`< 5`-pull) context posteriors with `globalPriors`.
4. **Verified Checks (after final code edit):**
   - `node ./node_modules/typescript/bin/tsc --noEmit` — `TSC=0`
   - `node ./node_modules/vitest/vitest.mjs run` — **10 test files passed, 49/49 tests passed** (`VITEST=0`)
   - `node ./node_modules/vite/bin/vite.js build --clearScreen false` — **50 modules transformed, built in `1.01s`** (`VITE=0`)
   - `node ./node_modules/esbuild/bin/esbuild server/index.ts --bundle --platform=node --format=esm --outfile=dist/server.mjs` — **`22.0kb`, `SERVER_BUILD=0`**
