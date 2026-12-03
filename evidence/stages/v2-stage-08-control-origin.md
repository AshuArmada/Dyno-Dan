# v2 Stage 8 — Request Origin Detection, SDK Diagnostics & Control Page

- **Primary Build Run:**
  - **Model:** `gpt-5.6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write`
  - **Codex Thread ID:** `01a23ce0-db2a-7e13-a7f7-8b44b05ed393`
  - **Token Usage:** `input_tokens: 1917287`, `cached_input_tokens: 1852032`, `output_tokens: 21806`, `reasoning_output_tokens: 2882`
- **App Integration & Fault/AI Refinement Run:**
  - **Model:** `gpt-5.6-luna` | **Reasoning Effort:** `medium` | **Sandbox:** `workspace-write`
  - **Codex Thread ID:** `01a23cea-0740-79f0-a918-055c7e18f105`
  - **Token Usage:** `input_tokens: 927030`, `cached_input_tokens: 864768`, `output_tokens: 10420`, `reasoning_output_tokens: 4368`

## Deliverables & Verification
- **Visitor Origin Detection (`src/adapters/contextSignals.ts`):** Added `VisitorOrigin` & `detectVisitorOrigin()` with non-PII `geo-ip` (`ipwho.is` w/ 1800ms timeout) and instant `browser-intl` timezone/locale fallback.
- **SDK Observability (`src/sdk/index.ts`):** Added `SDKLifecycleEvent`, `SDKDiagnostics`, `getDiagnostics()`, `subscribe()`, `onEvent`, and `?dyno_debug=1` / `debug` logging.
- **Control Page (`src/ui/ControlPage.tsx`, `src/ui/App.tsx`, `src/ui/TargetSitePreview.tsx`, `src/ui/styles.css`):** Added topbar view switcher (`Live Workbench` | `Control Page`), live origin pill, incoming request metadata, live SDK activity stream, applied `--dyno-*` tokens, and learned `contextPosteriors` matrix with reset/clear controls.
- **Tests (`tests/adapters/contextSignals.test.ts`, `tests/sdk/domMutator.test.ts`, `tests/integration/workbench.test.tsx`):** Added origin detection, SDK diagnostics/event stream, and Control Page UI tests.
- **Verified Checks:**
  - `node ./node_modules/typescript/bin/tsc --noEmit` — `TSC=0`
  - `node ./node_modules/vitest/vitest.mjs run` — **8 test files passed, 26/26 tests passed** (`VITEST=0`)
  - `node ./node_modules/vite/bin/vite.js build --clearScreen false` — **47 modules transformed, built in `930ms`** (`VITE=0`)
