# v2 Stage 12a — Engine & Server Hardening

- **Stage:** `v2-12a` | **Commit:** `bfbed0b`
- **Model:** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a242fd-7a83-7e71-846d-ba3bf14668a6`
- **Token Usage:** `input_tokens: 9746708`, `cached_input_tokens: 9594752`, `output_tokens: 66030`, `reasoning_output_tokens: 25739`

## Deliverables & Verification
1. **Hardened Engine:** Hardened `src/engine/` modules: `siteAst.ts`, `mutator.ts`, `verification.ts`, `bandit.ts`, `evolution.ts`, and `regionalEvents.ts`.
2. **Adapters, SDK Persistence & Server:** Added `src/adapters/`, `src/sdk/persistence.ts`, and `server/` hardening covering `DYNO_ADMIN_SECRET`, HMAC tokens, CORS, `DYNO_SITES_FILE`, `DYNO_TRUSTED_HOPS`, and graceful SIGTERM/SIGINT close-and-drain behavior.
3. **Tests:** Added engine, adapter, and server test coverage.
4. **Verified Checks at commit `bfbed0b`:**
   - `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
   - `node ./node_modules/vitest/vitest.mjs run` — **11 test files passed, 62/62 tests passed**
