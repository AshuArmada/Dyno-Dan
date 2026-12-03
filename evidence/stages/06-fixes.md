# Stage 6 — Targeted Fixes & Polish

- **Model:** `gpt-5.6-luna`
- **Reasoning Effort:** `medium`
- **Sandbox:** `workspace-write`
- **Codex Thread ID:** `01a23ba6-bf0f-7943-9cec-b92a0a1d49fe`
- **Token Usage (from JSONL):** `input_tokens: 1527669`, `cached_input_tokens: 1467392`, `output_tokens: 17025`, `reasoning_output_tokens: 5211`

## Why This Model & Reasoning Effort
All three findings from Stage 5 were localized to specific functions/components with clear reproduction criteria, making `gpt-5.6-luna` at `medium` reasoning effort the right fit rather than re-running `high` effort.

## Fixes Applied & Verified
1. **`src/engine/rules.ts`:** Updated `isDaytime()` to parse ISO timestamps, 24-hour locale strings, and 12-hour AM/PM strings, falling back to `weather.isDay` when unparseable.
2. **`src/ui/App.tsx`:** Made `FaultInjection` strictly one-shot (no longer sticky in `signalsRef.current`) and isolated `SnapshotStore` per `App` instance via React state/ref.
3. **`src/engine/ast.ts`:** Restored clean UTF-8 / Unicode-escaped Japanese (`tokyo`) and German (`berlin`) strings in `LOCALIZATION_DICTIONARY`.
4. **Regression Tests (`tests/engine/compiler.test.ts`, `tests/integration/app.test.tsx`):** Added 4 regression tests covering 24h/12h night-time palette switching, clean localization strings, and post-rollback recovery on subsequent event changes.
5. **Verified Checks (after final edit):**
   - `node ./node_modules/typescript/bin/tsc --noEmit` — passed (exit `0`)
   - `node ./node_modules/vitest/vitest.mjs run` — **6 test files passed, 37/37 tests passed** (exit `0`)
   - `node ./node_modules/vite/bin/vite.js build` — passed (`43 modules transformed`, built in `842ms`, exit `0`)
