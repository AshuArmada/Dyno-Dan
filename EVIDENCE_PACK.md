# Codex Evidence Pack — Dyno-Dan v2 (`PulseMorph`)

**Repository:** `git@github.com:AshuArmada/Dyno-Dan.git` (Apache-2.0 [LICENSE](LICENSE) preserved)  
**Product:** Guardrail-Protected, Two-Brain Autonomous Website Optimization Engine & Drop-In DOM SDK  
**Codex CLI Version:** `codex-cli 0.173.0`  
**Live URL (GitHub Pages):** https://ashuarmada.github.io/Dyno-Dan/ *(verified HTTP `200`, deployed via [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml))*  
**Runnable Local Release:** `npm install && npm run dev` (or `npm run build` → portable static `dist/`)

---

## 1. Problem Worth Solving & Originality

Existing CRO/personalization tools (e.g., Intellimize, Evolv AI, Optimizely, Mutiny) are heavy, closed enterprise SaaS platforms that require manual variant authoring, risk breaking WCAG contrast or hiding CTAs, and lack a lightweight open-source runtime that protects heavy motion/parallax scenes.

**Dyno-Dan v2** solves this with a **Two-Brain Hybrid Architecture** that operates on **any target website** with near-static origin server load:
- **Brain 2 — Real-Time Contextual Thompson Sampling Bandit (`< 2 ms`, client/edge):**
  - Selects among verified layout/style/CTA/motion variants using anonymous context buckets (`region`, `device`, `timeBucket`, `visitorType`, `network`, `reducedMotionPref`).
  - Supports `sessionStorage` stickiness, Beta posteriors, safe global cold-start priors, and hourly exponential decay (`DECAY_UNIT_MS = 3,600,000`) so learning adapts smoothly without forgetting recent visits.
- **Brain 1 — Async LLM Mutation Strategist (On-Demand):**
  - Runs offline/on-demand (zero per-visitor latency or origin melt). Supports **optional BYO OpenAI-compatible/Ollama endpoints** (credentials kept strictly in memory) plus a **zero-key deterministic telemetry-aware fallback strategist** producing structured JSON mutation arms + plain-English UX insights.
- **Universal Targets, Safe Custom HTML & 3-Tier Motion/Parallax Governor:**
  - Operates across 3 distinct target archetypes (`cloud-saas`, `online-store`, `motion-studio`) **plus** safe user-pasted Custom HTML (`parseCustomHtmlToAST`—zero `innerHTML`/`dangerouslySetInnerHTML`/`eval`).
  - Selects `full-parallax`, `reduced-motion`, or `static-lite` by device/network/preference, while preserving `[data-dyno-lock]`, `<canvas>`, `<video>`, and `<form>` containers without remounting.
- **Mandatory Verification Gate & Rollback:**
  - Every candidate—local or LLM-generated—must pass AST validity, required primary CTA presence, mathematical WCAG 2.1 contrast (`>= 4.5:1` text, `>= 3:1` accent), safe-link validation (`#`, `/`, `https:` only), `prefers-reduced-motion`, and complexity/motion budgets before admission or rendering.

---

## 2. Lifecycle Coverage & Model / Reasoning-Effort Discipline

> **Pivot Note:** Initial v1 commits (`3291bb4`..`ca9d376`) prototyped a single regional festival page. After evaluating product-market fit, we pivoted cleanly (`018ec28` onward) to the true universal **Dyno-Dan v2** optimization engine, SDK, and Two-Brain ML workbench—replacing obsolete v1 modules while preserving Apache-2.0 `LICENSE` and full Codex traceability.

| Stage | Scope | Model | Effort | Sandbox | Codex Thread ID | Commit | Stage Record |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **v2-0. Rules & Plan** | Update `AGENTS.md` for Two-Brain SDK & security boundaries | — | — | setup | — | `018ec28` | — |
| **v2-1. Spec & Contracts** | System spec, AST, Bandit, Verification Gate & SDK contracts | `gpt-6-luna` | `high` | `read-only` | `01a23be9-9e79-7613-bfe5-03531a3fe9e3` | `3f829b1` | [v2-stage-01-spec.md](evidence/stages/v2-stage-01-spec.md) |
| **v2-2. Core Engine & ML** | Pure TS `src/engine/` (AST/parser, mutator, Thompson Bandit, WCAG, gate, diff, snapshots) | `gpt-6-luna` | `high` | `workspace-write` | `01a23beb-d3d6-7831-a0cf-1a02e0383566` | `7fe3ac8` | [v2-stage-02-engine.md](evidence/stages/v2-stage-02-engine.md) |
| **v2-3. SDK & Adapters** | Portable DOM SDK (`src/sdk/`) & Two-Brain strategist/context adapters (`src/adapters/`) | `gpt-5.6-luna` | `medium` | `workspace-write` | `01a23bf1-c67f-79c2-8aa0-b03c41c7b826` | `c98e661` | [v2-stage-03-sdk-adapters.md](evidence/stages/v2-stage-03-sdk-adapters.md) |
| **v2-4. Workbench UI** | Multi-site & Custom-HTML workbench (`src/ui/`) + Guardrail Lab + SDK exporter | `gpt-5.6-luna` | `medium` | `workspace-write` | `01a23c67-933d-76f3-9c3a-f33865046fae` | `99e92da` | [v2-stage-04-ui.md](evidence/stages/v2-stage-04-ui.md) |
| **v2-5. Test Matrix** | 7 deterministic suites covering engine, bandit convergence, parser, strategist, SDK & UI | `gpt-5.6-luna` | `medium` → `low` | `workspace-write` | `01a23c6c-f554-7e81-ae3c-61bfebbd97bf` / `01a23c74-d83b-76f0-bb0e-8cffbed7adca` | `62f6fcf` | [v2-stage-05-tests.md](evidence/stages/v2-stage-05-tests.md) |
| **v2-6a. Independent Review** | Full diff review (`codex exec review --base 018ec28`) | `gpt-6-luna` | `high` | `read-only` (`review`) | `01a23c76-27c3-7260-8be1-26abbfcf859c` | `a0042e2` | [v2-stage-06-review.md](evidence/stages/v2-stage-06-review.md) |
| **v2-6b. Review Fixes** | Fix all 4 P1/P2 findings + add regression assertions | `gpt-5.6-luna` | `medium` | `workspace-write` | `01a23c79-2168-7b03-af09-452565d35c26` | `567fb9b` | [v2-stage-06-fixes.md](evidence/stages/v2-stage-06-fixes.md) |
| **v2-7. Docs & Release** | Update `README.md`, CI/Pages workflows (Node 24 `5c44bcd`), assemble `EVIDENCE_PACK.md` | `gpt-5.6-luna` | `low` | `workspace-write` | `01a23c7d-a7f4-74e3-af33-51821fe9c573` | `18320e7` | [v2-stage-07-release.md](evidence/stages/v2-stage-07-release.md) |
| **v2-8. Origin, SDK Diagnostics & Control Page** | Geo-IP/Intl origin detection, SDK `getDiagnostics`/`onEvent`, Control Page | `gpt-5.6-luna` | `medium` | `workspace-write` | `01a23ce0-db2a-7e13-a7f7-8b44b05ed393` / `01a23cea-0740-79f0-a918-055c7e18f105` | `9812294` | [v2-stage-08-control-origin.md](evidence/stages/v2-stage-08-control-origin.md) |
| **v2-9. Genetic Evolution & Persistence** | Algorithmic `evolveVariantGeneration`, pool pruning & per-site `localStorage` persistence | `gpt-6-luna` → `gpt-5.6-luna` | `high` → `low` | `workspace-write` | `01a23d0b-9cd2-7c02-9378-a92cf4404091` / `01a23d14-b3dc-7f40-859a-c759b455d881` | `8fd41ce` | [v2-stage-09-evolution.md](evidence/stages/v2-stage-09-evolution.md) |
| **v2-10. Hardening & Audit** | Opt-in Geo-IP, `localStorage` returning, `pagehide` bounce, reward dedupe, sandbox isolation, `0.999`/hr decay + `codex exec review` | `gpt-6-luna` | `high` | `workspace-write` + `review` | `01a2400f-51e6-7642-aa8a-651c9439c492` / `01a2401a-b0d9-7f13-a682-5b1791b3fb06` | `37cc713` | [v2-stage-10-hardening.md](evidence/stages/v2-stage-10-hardening.md) |
| **v2-11. Shared Backend & Fixes** | Shared Node policy server (`server/`), bounce→click upgrade, `>=30` pull pruning, sparse blending + `codex exec review` fix | `gpt-6-luna` → `gpt-5.6-luna` | `high` → `medium` | `workspace-write` + `review` | `01a24030-4b74-70f0-b186-c26a139d24a9` / `01a2404c-5d21-75e0-bb06-2ec293bb0109` / `01a2404e-30ec-7183-a6bd-c14985e55151` | `e204d7e` (`+ fef7557`) | [v2-stage-11-backend.md](evidence/stages/v2-stage-11-backend.md) |
| **v2-12a. Engine & Server Hardening** | Hardened engine, adapters, SDK persistence, Node server, and engine/adapter/server tests | `gpt-6-luna` | `high` | `workspace-write` | `01a242fd-7a83-7e71-846d-ba3bf14668a6` | `bfbed0b` | [v2-stage-12a-engine-server.md](evidence/stages/v2-stage-12a-engine-server.md) |
| **v2-12b. SDK, UI & Deployment** | SDK telemetry/dedupe, localized regional presets, Dockerfile, and Pages SDK deployment workflow | `gpt-5.6-luna` / `gpt-6-luna` | `medium` / `high` | `workspace-write` | `01a24319-c6aa-7e50-823f-14e124aefe74` / `01a24328-5fc1-7ab2-91d9-00ab2737b066` / `01a2432e-231f-7d73-a601-874f7ed04719` | `8a5bf56` | [v2-stage-12b-sdk-ui-deploy.md](evidence/stages/v2-stage-12b-sdk-ui-deploy.md) |
| **v2-13a. Independent Review** | Review of the post-Stage 12 implementation | `gpt-6-luna` | `high` | `read-only` (`review`) | `01a24333-e882-7802-9220-8d89b4649d69` | — | [v2-stage-13-review-fixes.md](evidence/stages/v2-stage-13-review-fixes.md) |
| **v2-13b. Review Fixes** | Fixes for exporter deployment URLs and server token-secret handling, plus regression tests | `gpt-5.6-luna` | `medium` | `workspace-write` | `01a24336-00bf-7630-94f7-0e748267494d` | `98314c5` | [v2-stage-13-review-fixes.md](evidence/stages/v2-stage-13-review-fixes.md) |
| **v2-14. Evidence Pack Sync** | Synchronized Evidence Pack and Stage 12/13 stage logs | `gpt-5.6-luna` | `low` | `workspace-write` | `01a2433c-5063-7142-a181-e4df3c0ca6ef` | `a98c90e` | — |
| **v2-15a. Audit Hardening & Review** | SDK reload stickiness, same-origin CORS, listener cleanup, bucket pruning, Docker permissions, resetSite, and `codex exec review` | `gpt-6-luna` | `high` | `workspace-write` + `review` | `01a243b7-0dc2-70a3-a3ed-d51b575354dd` / `01a243bb-c798-7d30-b9bd-f09c52e4bcc0` | — | [v2-stage-15-audit-fixes.md](evidence/stages/v2-stage-15-audit-fixes.md) |
| **v2-15b. Review P2 Fixes** | Sticky token expiry renewal, injected-clock token verification, and regression tests | `gpt-5.6-luna` | `medium` | `workspace-write` | `01a243bd-999c-7423-9ad8-33e47733db35` | `0ca44af` | [v2-stage-15-audit-fixes.md](evidence/stages/v2-stage-15-audit-fixes.md) |
| **v2-16. Stage 15 Evidence Sync** | Synchronized Evidence Pack with Stage 15 audit and review records | `gpt-5.6-luna` | `low` | `workspace-write` | `01a243c2-9526-7f40-a8d6-6c1c9623b51f` | `377691c` | — |
| **v2-17a. Multi-Provider Brain 1 & Review** | Configurable Gemini/OpenAI/Anthropic/OpenRouter/Groq/Ollama/custom Brain 1 providers, UI selector, and `codex exec review` | `gpt-6-luna` | `high` | `workspace-write` + `review` | `01a243c9-8a7d-7030-8a03-4b13639673b8` / `01a243cf-f5fb-7540-9efe-5ab275a733ce` | — | [v2-stage-17-llm-providers.md](evidence/stages/v2-stage-17-llm-providers.md) |
| **v2-17b. Provider Key Isolation Fix** | Clear in-memory `apiKey` on provider switch and verify UI isolation | `gpt-5.6-luna` | `medium` | `workspace-write` | `01a243d1-2606-7c42-adb5-8eea48ef6ead` | `21f2e48` | [v2-stage-17-llm-providers.md](evidence/stages/v2-stage-17-llm-providers.md) |
| **v2-18. Stage 17 Evidence Sync** | Synchronized Evidence Pack with Brain 1 multi-provider records | `gpt-5.6-luna` | `low` | `workspace-write` | `01a243d2-d739-7aa1-bf44-0caf7bc395eb` | `fc942ce` | — |
| **v2-19. Lazy On-Site Shadow DOM Control** | Lazy `dyno-control.global.js`, Shadow DOM drawer, Brain 1/genetic/admin runtime bridge, and SDK isolation tests | `gpt-6-luna` | `high` → `medium` | `workspace-write` | `01a24a83-fb59-7c43-a0d1-f0df40e3d4b2` | `ac5f320` | [v2-stage-19-control-panel.md](evidence/stages/v2-stage-19-control-panel.md) |
| **v2-20. Brain 1–2 Coordination Loop** | `telemetryDigest`, quadratic trait warm-start priors, unified auto-pruning (`admitVerifiedArms`), and tests | `gpt-6-luna` | `high` → `medium` | `workspace-write` | `01a24a94-2d25-7332-b14d-52e6511182c7` | `9b98177` | [v2-stage-20-brain-coordination.md](evidence/stages/v2-stage-20-brain-coordination.md) |
| **v2-21a. Independent Review** | Full `--base fc942ce` diff audit across Stage 19–20 (`codex exec review`) | `gpt-6-luna` | `high` | `read-only` (`review`) | `01a24a9e-51d3-7af1-a759-e52f6ef972c0` | — | [v2-stage-21-review-fixes.md](evidence/stages/v2-stage-21-review-fixes.md) |
| **v2-21b. Review P2 Fixes** | Fix inline vs floating `:host` mount, server `contextKey` pruning, stopped-mid-load guard, and regression tests | `gpt-6-luna` | `medium` | `workspace-write` | `01a24aa0-a946-7b51-8f44-8dadb369ef0e` | `53c704d` | [v2-stage-21-review-fixes.md](evidence/stages/v2-stage-21-review-fixes.md) |
| **v2-22. Stage 19–21 Evidence Sync** | Synchronized Evidence Pack with Stage 19–21 records | `gpt-6-luna` | `low` | `workspace-write` | `01a24aa4-a060-7833-a829-06578a5b1836` | `ec1b1eb` | — |
| **v2-23. Privacy, Retired Rewards & Power Guidance** | Public policy redaction, admin panel unlock, retired-arm reward retention, `assessContextPower`, overridable LLM presets, and committed `sites/gitify.site.json` | `gpt-6-luna` | `high` → `medium` | `workspace-write` | `01a24aba-d7de-7232-97e7-f0939af68a46` | `55b0c11` | [v2-stage-23-polish.md](evidence/stages/v2-stage-23-polish.md) |
| **v2-23a. Independent Review** | `--base ec1b1eb` audit catching public `contextKey` posterior enumeration (`codex exec review`) | `gpt-6-luna` | `high` | `read-only` (`review`) | `01a24ac6-c33c-7f01-90a1-8fecfe724047` | — | [v2-stage-23-polish.md](evidence/stages/v2-stage-23-polish.md) |
| **v2-23b. Public Policy Enumeration Fix** | Server-side `selectedArmId` sampling + neutral public priors (`alpha: 1, beta: 1`, `contextPosteriors: {}`), SDK preference, and HTTP tests | `gpt-6-luna` | `medium` | `workspace-write` | `01a24ac8-b3be-7783-a3b1-ae92882346c5` | `bb4fdbf` | [v2-stage-23-polish.md](evidence/stages/v2-stage-23-polish.md) |
| **v2-24. Stage 23 Evidence Sync** | Synchronized Evidence Pack with Stage 23 polish and review records | `gpt-6-luna` | `low` | `workspace-write` | `01a24acb-182f-77f3-8e4b-2732f9860613` | `917d3a1` | — |
| **v2-25. Control Page Configurable Runner & Light Theme** | Sandboxed location/event/context test runner, Brain 1 config preview, WCAG-AA light theme in Control Page & Shadow DOM panel, and `codex exec review` | `gpt-6-luna` | `high` -> `low` | `workspace-write` + `review` | `01a24ad1-6c83-7c90-be90-3276d8748c17` / `01a24ad9-573b-7e60-8441-89e2df9a3ebc` | `74cf070` | [v2-stage-25-control-runner.md](evidence/stages/v2-stage-25-control-runner.md) |
| **v2-26. Stage 25 Evidence Sync** | Synchronized Evidence Pack with Stage 25 control runner and review records | `gpt-6-luna` | `low` | `workspace-write` | `01a24ada-d00a-7961-be16-0abd01114749` | `fb4ef95` | � |
| **v2-27. SDK Persistence & 3-Tab Studio UX** | Fixed drawer open-state persistence across navigation, DOM switching/collapse, single-section genetic evolution, and 3-tab Control/Workbench UX | `gpt-6-luna` | `high` ? `low` | `workspace-write` | `01a24bce-9386-7253-900c-3347aff11493` | `1e1d9b0` | [v2-stage-27-sdk-ux.md](evidence/stages/v2-stage-27-sdk-ux.md) |
| **v2-27a. Independent Review** | `codex exec review --base fb4ef95` audit catching missing local-fallback initial apply and silent remote admission failures | `gpt-6-luna` | `high` | `read-only` (`review`) | `01a24be1-272a-7b11-9017-c4726b698538` | � | [v2-stage-27-sdk-ux.md](evidence/stages/v2-stage-27-sdk-ux.md) |
| **v2-27b. Review P2 Fixes** | Applied local-fallback arm selection/tracking, honest `admitArm` / status reporting on remote rejection, and regression tests | `gpt-6-luna` | `medium` | `workspace-write` | `01a24be3-2f80-7c51-b568-44b6cf5d8230` | `3551764` | [v2-stage-27-sdk-ux.md](evidence/stages/v2-stage-27-sdk-ux.md) |
| **v2-28. Stage 27 Evidence Sync** | Synchronized Evidence Pack with Stage 27 SDK UX, review and fixes | `gpt-6-luna` | `low` | `workspace-write` | `01a24be9-80c9-76e1-8ce4-fd9311cbdcb2` | `45ddaca` | � |
| **v2-29. Regional Palettes & Copy-Aware Fallback** | Region/season WCAG palettes, reversible event CSS/attribute hooks, and regional/copy-aware fallback strategist | `gpt-6-luna` | `medium` | `workspace-write` | `01a24c33-f783-7800-b932-4d51216b0ecd` | `810e42f` | [v2-stage-29-regional.md](evidence/stages/v2-stage-29-regional.md) |
| **v2-29a. Independent Review** | `codex exec review --base 45ddaca` audit across regional palettes, DOM hooks, and fallback strategist | `gpt-6-luna` | `high` | `read-only` (`review`) | `01a24c38-88c3-7ff1-a79d-559d09564517` | � | [v2-stage-29-regional.md](evidence/stages/v2-stage-29-regional.md) |
| **v2-30. Stage 29 Evidence Sync** | Synchronized Evidence Pack with Stage 29 regional themes and review records | `gpt-6-luna` | `low` | `workspace-write` | `01a24c3a-4f5c-7b03-8e6b-a74bda90daa8` | `bda52aa` | � |
| **v2-31. Drawer Card Contrast & Copy Scoping** | Fixed Shadow DOM `.card` button text contrast in `controlPanel.ts`, scoped `copyOverrides` section heading selectors in `domMutator.ts`, and added regression test | `gpt-6-luna` | `low` | `workspace-write` | `01a24c3f-d89a-7840-aabd-c3427832a3bb` | `217cf48` | � |
| **v2-32. Stage 30–31 Evidence Sync** | Synchronized Evidence Pack with Stage 30–31 records | `gpt-6-luna` | `low` | `workspace-write` | `—` | `6857bbc` | — |
| **v2-33. Standalone Guardrails & Runtime Measurement** | Extracted `src/guardrails/`, added `holdoutRate`, `computeBaselineLiftReport`, synchronous sticky pre-apply, `buildAntiFlickerSnippet`, and `trackGoal` | `gpt-6-luna` | `high` → `medium` | `workspace-write` | `01a24c51-79a9-7703-a1cd-18b7efa8e181` | `6fb12a4` | [v2-stage-33-guardrails-runtime.md](evidence/stages/v2-stage-33-guardrails-runtime.md) |
| **v2-33a. Independent Review** | `codex exec review --base 6857bbc` catching remote holdout bypass and package export identity gap | `gpt-6-luna` | `high` | `read-only` (`review`) | `01a24c5d-c0c1-7930-ad41-1a7de82cf3c8` | — | [v2-stage-33-guardrails-runtime.md](evidence/stages/v2-stage-33-guardrails-runtime.md) |
| **v2-33b. Review P1/P2 Fixes** | Enforced server/client holdout across remote policy responses and packaged `packages/guardrails/` (`@dyno-dan/guardrails`) | `gpt-6-luna` | `medium` | `workspace-write` | `01a24c51-79a9-7703-a1cd-18b7efa8e181` | `fbd8941` | [v2-stage-33-guardrails-runtime.md](evidence/stages/v2-stage-33-guardrails-runtime.md) |
| **v2-34. Stage 33 Evidence Sync** | Synchronized Evidence Pack with Stage 33 guardrails and runtime records | `gpt-6-luna` | `low` | `workspace-write` | `—` | `4aa9be6` | — |
| **v2-35. Swiss Technical Intro Page** | Added live specimen IntroPage (`src/ui/IntroPage.tsx`), `?view=intro` routing, Swiss CSS layout, and integration tests | `gpt-6-luna` | `high` → `low` | `workspace-write` | `01a24ca1-ee69-7412-b7d6-1b28fbc2e911` | `454789d` | [v2-stage-35-intro-page.md](evidence/stages/v2-stage-35-intro-page.md) |
| **v2-35a. Independent Review** | `codex exec review --base 4aa9be6` catching one-time `origin.region` initializer on IntroPage | `gpt-6-luna` | `high` | `read-only` (`review`) | `01a24cac-70d3-71d0-83d3-07da80f81436` | — | [v2-stage-35-intro-page.md](evidence/stages/v2-stage-35-intro-page.md) |
| **v2-35b. Async Region Sync Fix** | Synchronized intro playground region with detected origin until manually overridden + regression test | `gpt-6-luna` | `low` | `workspace-write` | `01a24ca1-ee69-7412-b7d6-1b28fbc2e911` | `d4d8877` | [v2-stage-35-intro-page.md](evidence/stages/v2-stage-35-intro-page.md) |
| **v2-37. Festivals, URL Simulation & Hosting Config** | `FestivalMotif`, 60 regional presets, reversible festival SVG card, simulated clock and URL overrides, Vercel / Pages deployment configs | `gpt-6-luna` | `high` | `workspace-write` | `01a24f5c-df6f-7cb0-b4e6-f33999d0e60b` / `01a24f63-fd25-7792-a797-7a3a558cf56c` | `03503b1` | [v2-stage-37-festival-sim.md](evidence/stages/v2-stage-37-festival-sim.md) |
| **v2-38a. Independent Review** | `codex exec review --base bb47424` independent review of newcomer Intro and simulator/deployment changes | `gpt-6-luna` | `high` | `read-only (review)` | `01a24f6b-5788-7a30-b668-9ef264d66bb4` | — | [v2-stage-38-intro-review.md](evidence/stages/v2-stage-38-intro-review.md) |
| **v2-38b. Review P1/P2 Fixes** | Fixed Vercel JSON regex escaping, `dyno_motion` URL override, and signed simulated session claim | `gpt-6-luna` | `high` | `workspace-write` | `01a24f6d-9878-7f40-8373-2cd968868f6d` | `4022f03` | [v2-stage-38-intro-review.md](evidence/stages/v2-stage-38-intro-review.md) |
| **v2-40. Unified Lit Stage UI & Dead-Code Cleanup** | Unified Lit Stage UI and removed dead code | — | — | — | — | `a89313e` | — |
| **v2-41. Global Events & CI/CD** | Static global events catalog, query API, Nager.Date sync, CI validation, and gated Vercel deployment | `gpt-6-luna` | `high` | `workspace-write` | `01a256b2-e3d5-7103-bb60-49328958deef` | `9307e0d` | [v2-stage-41-global-events-cicd.md](evidence/stages/v2-stage-41-global-events-cicd.md) |
| **v2-41a. Independent Review** | `codex exec review --uncommitted` of global events and CI/CD changes | `gpt-6-luna` | `high` | `read-only (review)` | `01a256bb-8a81-7832-8e5b-3d50aaac8974` | `9307e0d` | [v2-stage-41-global-events-cicd.md](evidence/stages/v2-stage-41-global-events-cicd.md) |
| **v2-41b. Review Fixes** | Corrected year scoping for ISO holiday dates and added Vercel org/project env linkage | `gpt-6-luna` | `medium` | `workspace-write` | `01a256bd-5716-7b10-b29f-da5aab0005fd` | `9307e0d` | [v2-stage-41-global-events-cicd.md](evidence/stages/v2-stage-41-global-events-cicd.md) |

### Why This Model & Reasoning-Effort Discipline Matters
- **`gpt-6-luna` (`high`):** Reserved for cross-cutting architecture (`v2-1`), pure mathematical/ML invariants (`v2-2`), and independent code/security review (`v2-6a`).
- **`gpt-5.6-luna` (`medium`):** Used for interface-bound SDK/UI implementation (`v2-3`, `v2-4`), initial test generation (`v2-5`), and targeted review-finding fixes (`v2-6b`).
- **`gpt-5.6-luna` (`low`):** Used strictly for bounded, deterministic tasks: test-selector alignment (`v2-5`) and documentation updates (`v2-7`).
- **Stage 26 docs sync (`gpt-6-luna`, `low`):** Synchronized Stage 23 and Stage 25 records in `EVIDENCE_PACK.md` and the Codex Evidence Pack documents.

---

## 3. Codex Capability Use & Fit

- **`AGENTS.md` Enforcement:** Strictly kept `src/engine/` free of React/DOM imports (`rg` verified), banned `dangerouslySetInnerHTML`/`innerHTML`/`eval`, and mandated post-edit `tsc`, `vitest`, and `vite build`.
- **Sandbox Discipline:** Enforced `--sandbox read-only -o docs/SPEC.md` during specification and `codex exec review --base 018ec28` during independent audit, isolating mutations to `--sandbox workspace-write`.
- **Real Review Impact (`v2-6a` → `v2-6b`):** `codex exec review` ([report](evidence/logs/v2-stage-06-review-report.md)) uncovered 4 real defects before release:
  1. **[P1] `src/engine/bandit.ts`:** Millisecond-vs-hour decay exponent (`0.995 ** elapsedMs`) erased posterior learning in ~1 second.
  2. **[P1] `src/ui/App.tsx`:** Candidate arms were not filtered/normalized through `VerificationGate` prior to bandit selection/rendering.
  3. **[P2] `src/sdk/domMutator.ts`:** CSS `order` had no effect on ordinary block-layout host pages without applying and restoring `flex` column layout.
  4. **[P2] `src/engine/mutator.ts` & `diff.ts`:** Compiled AST omitted `collapsed` state, hiding collapsed sections from structural diffs.
- **Independent Review Impact (`v2-13a` → `v2-13b`):** `codex exec review` ([report](evidence/logs/v2-stage-13-review-report.md)) caught 2 `[P2]` defects: configurable absolute deployment URLs in `src/sdk/exporter.ts`, and the ignored documented `DYNO_TOKEN_SECRET` environment variable in `server/index.ts`.
- **Independent Review Impact (`v2-15`):** `codex exec review` ([report](evidence/logs/v2-stage-15-review-report.md)) caught 2 `[P2]` defects: expired sticky token renewal in `src/sdk/exporter.ts`, and injected-clock token verification in `server/index.ts`.
- **Independent Review Impact (`v2-17`):** `codex exec review` ([report](evidence/logs/v2-stage-17-review-report.md)) caught cross-provider API key retention on preset switches in `src/ui/IntelligenceInspector.tsx`.
- **Independent Review Impact (`v2-21`):** `codex exec review` ([report](evidence/logs/v2-stage-21-review-report.md)) caught all 3 `[P2]` findings: `controlPanel.ts` `:host` positioning, `policyStore.ts` `contextKey` pruning, and `exporter.ts` async `stopped` guard.
- **Independent Review Impact (`v2-23`):** `codex exec review` ([report](evidence/logs/v2-stage-23-review-report.md)) caught public `contextKey` posterior enumeration, leading to server-side `selectedArmId` selection.
- **Independent Review (`v2-25`):** `codex exec review` ([report](evidence/logs/v2-stage-25-review-report.md)) passed cleanly with 0 actionable regressions.
- **Independent Review Impact (`v2-27a` → `v2-27b`):** `codex exec review` ([report](evidence/logs/v2-stage-27-review-report.md)) caught 2 `[P2]` defects in `src/sdk/exporter.ts`: offline `!remote` initialization returning without applying a local fallback arm, and `admitArm` swallowing remote publishing rejections.
- **Independent Review (`v2-29a`):** `codex exec review` ([report](evidence/logs/v2-stage-29-review-report.md)) passed cleanly with 0 actionable defects.
- **Independent Review Impact (`v2-33a` → `v2-33b`):** `codex exec review` ([report](evidence/logs/v2-stage-33-review-report.md)) caught 1 `[P1]` defect (remote `/api/policy` bypassing `holdoutRate`) and 1 `[P2]` packaging gap (root `private` name vs `@dyno-dan/guardrails`), fixed cleanly in `fbd8941`.
- **Independent Review Impact (`v2-35a` → `v2-35b`):** `codex exec review` ([report](evidence/logs/v2-stage-35-review-report.md)) caught one `[P2]` bug in `src/ui/IntroPage.tsx:27` where `useState(origin.region)` ignored async geo/origin updates.
- **Independent Review Impact (`v2-38a` → `v2-38b`):** Fixed invalid regex escaping in `vercel.json`, added the `dyno_motion` URL override, and bound the `simulated` flag into the HMAC-signed `sessionToken` on `POST /api/reward`.
- **Independent Review Impact (`v2-41a` → `v2-41b`):** [Review report](evidence/logs/v2-stage-41-review-report.md) records two `[P2]` findings fixed in `v2-41b`: year-specific ISO holiday dates now compare full `YYYYMMDD` values while `MM-DD` entries remain annual, and `VERCEL_ORG_ID` / `VERCEL_PROJECT_ID` are linked in all three Vercel CLI steps.

---

## 4. Verified Engineering Results (After Final Edits)

- **TypeScript (`strict: true`, `noUnusedLocals`, `noUnusedParameters`):** `node ./node_modules/typescript/bin/tsc --noEmit` → **exit `0`** (covering `src/` and `tests/`).
- **Global events catalog (`node scripts/sync-global-events.mjs --check`):** **exit `0`** (`Global events catalog valid (402 entries).`).
- **Automated Tests (`node ./node_modules/vitest/vitest.mjs run`):** **15 test files passed (15), 135 tests passed (135)**, including `regionalEvents.test.ts`: **9 tests**.
- **Production Bundle (`node ./node_modules/vite/bin/vite.js build`):** **60 modules transformed, built in `1.64s`** (`dist/assets/index-yD6q7yDV.js`).
- **SDK Bundle (`npm run build:sdk`):** `dist/dyno-sdk.global.js` (`255.9kb`) + `dist/dyno-control.global.js` (`246.1kb`).
- **Shared Backend Bundle (`npm run build:server`):** `dist/server.mjs` (`207.3kb`).
- **Guardrails Bundle (`npm run build:guardrails`):** `dist/dyno-guardrails.mjs` (`22.7kb`) + `dist/dyno-guardrails.global.js` (`24.6kb`) + `packages/guardrails/dist/`, verified isolated (`GUARDRAILS_ISOLATED=True`).

- **Guardrails Bundle (`npm run build:guardrails`):** `dist/dyno-guardrails.mjs` (`22.7kb`) + `dist/dyno-guardrails.global.js` (`24.6kb`) + `packages/guardrails/dist/`.
