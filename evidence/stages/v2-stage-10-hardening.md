# v2 Stage 10 — Hardening: Privacy, Reward Integrity, Bandit Generalization & Sandbox Isolation

- **Hardening Implementation Run:**
  - **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `workspace-write`
  - **Codex Thread ID:** `01a2400f-51e6-7642-aa8a-651c9439c492`
  - **Token Usage:** `input_tokens: 2170993`, `cached_input_tokens: 2086528`, `output_tokens: 20590`, `reasoning_output_tokens: 5872`
- **Independent Review Run:**
  - **Command:** `codex exec review --uncommitted`
  - **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `read-only` (`review`)
  - **Codex Thread ID:** `01a2401a-b0d9-7f13-a682-5b1791b3fb06`
  - **Report:** [v2-stage-10-review-report.md](../logs/v2-stage-10-review-report.md) (zero actionable bugs)

## Gaps Fixed & Verified
1. **Bandit Generalization & Slow Decay (`src/engine/bandit.ts`, `src/sdk/persistence.ts`):** Updated `recordReward()` to update `globalPriors` alongside `contextPosteriors` for sparse-bucket sharing, slowed default `decayFactor` to `0.999`/hr (~28.9-day half-life), and allowed `version >= 1` in persisted policy validation.
2. **Cross-Session Returning & Opt-In Geo-IP (`src/adapters/contextSignals.ts`, `src/ui/ControlPage.tsx`):** Moved `dyno-dan-visitor-seen` to `localStorage` (with `sessionStorage` fallback), and made `https://ipwho.is/` strictly opt-in (`allowGeoIp: true` on disclosed button click; `browser-intl` by default).
3. **Auto Bounce & Reward Deduplication (`src/sdk/engagement.ts`, `src/sdk/session.ts`, `src/ui/App.tsx`):** Added `pagehide` `"bounce"` detection when no `cta-click` occurred, and added `rewarded` deduplication per sticky session.
4. **Sandbox Policy Isolation & Versioned Reset (`src/ui/App.tsx`):** Isolated `simulateVisitorCohort()` in `sandboxPolicy` (never overwriting live `localStorage`), and updated `resetPolicy()` to clear both `localStorage` and `sessionStorage` stickiness while incrementing `policy.version`.
5. **Architecture Diagram (`docs/architecture.svg`):** Updated to reflect hardened browser-local storage, consent boundary, and scope limits.
6. **Verified Checks:**
   - `node ./node_modules/typescript/bin/tsc --noEmit` — `TSC=0`
   - `node ./node_modules/vitest/vitest.mjs run` — **9 test files passed, 39/39 tests passed** (`VITEST=0`)
   - `node ./node_modules/vite/bin/vite.js build --clearScreen false` — **49 modules transformed, built in `967ms`** (`VITE=0`)
