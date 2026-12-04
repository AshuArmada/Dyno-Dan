# v2 Stage 12b — SDK, UI & Deployment

- **Stage:** `v2-12b` | **Commit:** `8a5bf56`
- **Codex Threads Combined:**
  - **`v2-12b`:** `gpt-5.6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write` | **Thread:** `01a24319-c6aa-7e50-823f-14e124aefe74` | **Token Usage:** `input_tokens: 5555320`, `cached_input_tokens: 5443328`, `output_tokens: 30574`, `reasoning_output_tokens: 4134`
  - **`v2-12b-fix`:** `gpt-5.6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write` | **Thread:** `01a24328-5fc1-7ab2-91d9-00ab2737b066` | **Token Usage:** `input_tokens: 1208738`, `cached_input_tokens: 1150848`, `output_tokens: 10868`, `reasoning_output_tokens: 3112`
  - **`v2-13` (UI/SDK polish & bounce dedupe):** `gpt-6-luna` | **Reasoning Effort:** `high` | **Sandbox:** `workspace-write` | **Thread:** `01a2432e-231f-7d73-a601-874f7ed04719` | **Initial Token Usage:** `input_tokens: 574184`, `cached_input_tokens: 523904`, `output_tokens: 3748`, `reasoning_output_tokens: 680` | **Resume Token Usage:** `input_tokens: 971954`, `cached_input_tokens: 891776`, `output_tokens: 4602`, `reasoning_output_tokens: 726`

## Deliverables & Verification
1. **SDK & UI:** Added SDK telemetry and reload/bounce dedupe, plus illustrative localized regional event presets in the UI.
2. **Deployment:** Added `Dockerfile` and `.github/workflows/deploy-pages.yml` with `npm run build:sdk`.
3. **Verified Checks at commit `8a5bf56`:**
   - `node ./node_modules/typescript/bin/tsc --noEmit` — exit `0`
   - `node ./node_modules/vitest/vitest.mjs run` — **11 test files passed, 67/67 tests passed**
   - `node ./node_modules/vite/bin/vite.js build` — **51 modules**
   - `npm run build:sdk` — `dist/dyno-sdk.global.js` (`52.2kb`)
   - `npm run build:server` — `dist/server.mjs` (`41.5kb`)
