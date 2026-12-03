# Codex Evidence Pack — PulseMorph (`Dyno-Dan`)

**Repository:** `git@github.com:AshuArmada/Dyno-Dan.git` (Apache-2.0 License preserved)  
**Product:** Autonomous Region- & Event-Driven Self-Rebuilding Live Event Portal with Verification Gate & Snapshot Auto-Rollback  
**Codex CLI Version:** `codex-cli 0.173.0`  
**Expected Live URL (GitHub Pages):** `https://ashuarmada.github.io/Dyno-Dan/` *(configured via `.github/workflows/deploy-pages.yml` with `base: "./"`; becomes active once pushed and GitHub Pages source is set to GitHub Actions)*  
**Runnable Local Release:** `npm install && npm run dev` (or `npm run build` -> static `dist/`)

---

## 1. Problem Worth Solving & Originality

Modern event, ticketing, and storefront pages go stale fast during regional weather disruptions, traffic spikes, flash ticket drops, and local holidays—while naive dynamic page mutators risk breaking accessibility contrast, dropping critical CTAs, or overloading users during traffic surges.

**PulseMorph (`Dyno-Dan`)** solves this with a deterministic, guardrail-protected page compiler:
- **Live & Simulated Signal Ingestion:** Tracks 5 regions (`Tokyo`, `Mumbai`, `London`, `New York`, `Berlin`) via Open-Meteo current weather + IANA local time with deterministic offline fallbacks, 5 operational/event modes, and a continuous **Autonomous Drift Loop**.
- **Structural Self-Rebuilding:** Recompiles the Page AST (layout slots, section priority, collapsed vs. visible density, reduced motion, localization, currency, °C/°F) rather than merely swapping theme colors.
- **Verification Gate & Auto-Rollback:** Every candidate rebuild passes an ordered gate (**AST validity -> required primary CTA -> mathematical WCAG 2.1 contrast -> surge complexity budget**). Injecting any of 4 fault classes demonstrates immediate rejection and restoration of the last healthy snapshot with a live structural diff and audit log.

---

## 2. SDLC Lifecycle Coverage & Model / Reasoning-Effort Discipline

Every stage of the software lifecycle was executed via real `codex exec` / `codex exec review` sessions with deliberate **model**, **reasoning-effort**, and **sandbox** pairing:

| Stage | Scope | Model | Effort | Sandbox | Codex Thread ID | Commit | Stage Record |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **0. Repo & Rules** | `.gitignore`, `AGENTS.md`, license sync | — | — | setup | — | `3291bb4` | — |
| **1. Discovery & Spec** | System architecture, AST contract, WCAG/surge math, test plan | `gpt-6-luna` | `high` | `read-only` | `01a23b82-cae6-7771-9f7a-12af8bf8e2fb` | `2c0e3ad` | [01-spec.md](evidence/stages/01-spec.md) |
| **2. Core Engine** | Pure TS `src/engine/` (AST, compiler, rules, WCAG, gate, diff, snapshots) | `gpt-6-luna` | `high` | `workspace-write` | `01a23b86-34ac-7b02-b69e-9a7e57b16842` | `83f33aa` | [02-engine.md](evidence/stages/02-engine.md) |
| **2b. Typecheck Fix** | Fix unclosed generic in `src/engine/ast.ts` | `gpt-6-luna` | `medium` *(after `low` missed `npx.ps1`)* | `workspace-write` | `01a23b90-1cf5-74a2-b2bc-27a42d8ee521` | `83f33aa` | [02-engine.md](evidence/stages/02-engine.md) |
| **3. Adapters & UI** | `src/adapters/` (Open-Meteo + fallback) & `src/ui/` split-screen portal | `gpt-5.6-luna` | `medium` | `workspace-write` | `01a23b91-db8a-7ff0-b8ed-3311566a1258` | `bd69599` | [03-ui.md](evidence/stages/03-ui.md) |
| **4. Test Matrix** | 6 Vitest suites (`tests/engine/`, `tests/adapters/`, `tests/integration/`) | `gpt-5.6-luna` | `medium` -> `low` | `workspace-write` | `01a23b97-8b22-77b1-bd44-f5040b918e34` | `25a0a0b` | [04-tests.md](evidence/stages/04-tests.md) |
| **5. Security & Code Review** | Independent diff review vs. initial commit | `gpt-6-luna` | `high` | `read-only` (`review`) | `01a23ba5-0fb5-7c03-8573-ac9cba580ebc` | `cadfa10` | [05-review.md](evidence/stages/05-review.md) |
| **6. Targeted Fixes** | Fix Stage 5 findings + add 4 regression tests | `gpt-5.6-luna` | `medium` | `workspace-write` | `01a23ba6-bf0f-7943-9cec-b92a0a1d49fe` | `de03029` | [06-fixes.md](evidence/stages/06-fixes.md) |
| **7. CI, Docs & Release** | `vite.config.ts` `base`, CI/Pages YAML, `README.md`, `EVIDENCE_PACK.md` | `gpt-5.6-luna` | `low` | `workspace-write` | `01a23baf-97f4-7403-990e-86070e63ad91` | *(Stage 7)* | [07-release.md](evidence/stages/07-release.md) |

### Why This Discipline Matters
- **`gpt-6-luna` + `high` reasoning** was reserved for high-leverage, cross-cutting work: Stage 1 system specification (`read-only`), Stage 2 pure compiler/WCAG/rollback invariants, and Stage 5 independent `codex exec review`.
- **`gpt-5.6-luna` + `medium` reasoning** handled well-specified implementation work: Stage 3 adapters/UI, Stage 4 test authoring, and Stage 6 targeted bug fixes.
- **`gpt-5.6-luna` + `low` reasoning** handled bounded, deterministic tasks: Stage 4 test-selector alignment, Stage 7 `README.md`, and CI/Pages YAML.
- **Observed Calibration Lesson:** When a `low`-effort run in Stage 2 didn't catch the PowerShell `npx.ps1` shim issue inside the sandbox, escalating to `medium` with an explicit `node ./node_modules/typescript/bin/tsc --noEmit` target resolved it cleanly.

---

## 3. Codex Capability Use & Fit

- **`AGENTS.md` Contract:** Enforced strict architectural separation (`src/engine/` pure TS with zero React/DOM imports), XSS safety (no `dangerouslySetInnerHTML`/`eval`), verification commands, and timer cleanup rules across every Codex stage.
- **Sandbox Isolation:** Enforced `--sandbox read-only` for Stage 1 specification (`-o docs/SPEC.md`) and `codex exec review` for Stage 5 review, versus `--sandbox workspace-write` for implementation stages.
- **Machine-Readable Telemetry (`--json`):** Every Codex invocation emitted JSONL telemetry capturing thread IDs, command executions, and token/reasoning usage.
- **Real Review Catch (Stage 5 -> Stage 6):** `codex exec review --base 46b48e9...` ([full report](evidence/logs/stage-05-review-report.md)) caught 3 genuine P2 defects before release:
  1. `isDaytime()` in `src/engine/rules.ts` failed to parse locale-formatted `localTime` strings (preventing night-mode switching).
  2. `fault` persisted in `signalsRef.current` in `src/ui/App.tsx` across subsequent rebuilds until manual refresh.
  3. Tokyo and Berlin localization dictionaries in `src/engine/ast.ts` contained UTF-8 mojibake.

---

## 4. Verified Engineering Results (After Final Edits)

- **TypeScript (`strict: true`, `noUnusedLocals`, `noUnusedParameters`):** `node ./node_modules/typescript/bin/tsc --noEmit` -> **exit `0`** (zero errors).
- **Automated Tests:** `node ./node_modules/vitest/vitest.mjs run` -> **6 test files passed (6), 37 tests passed (37)** (`contrast.test.ts`: 3, `verification.test.ts`: 10, `snapshots.test.ts`: 2, `compiler.test.ts`: 12, `openMeteo.test.ts`: 6, `app.test.tsx`: 4).
- **Production Bundle:** `node ./node_modules/vite/bin/vite.js build` -> **43 modules transformed, built in `892ms`** (`dist/index.html`, `dist/assets/index-DNWL4z0G.css`, `dist/assets/index-C4rOq7Kk.js`).
- **Engine Purity Check:** Verified zero `react`, `document.`, or `window.` references in `src/engine/*.ts`.
